// Forces the relative-time hydration mismatch instead of waiting for the clock to tick.
//
// The server renders with the real time; this shifts the CLIENT's clock forward before any
// page script runs, so every "x hours ago" string hydrates to a different value than the
// server sent. Any relative timestamp not marked as intentionally clock-dependent then
// reports a hydration mismatch, deterministically, on every run.
//
// Usage: node clockshift.mjs <role|anon> [--hours 5]
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const role = argv[0] || 'student';
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const HOURS = Number(arg('hours', 5));
const BASE = process.env.BASE || 'http://localhost:3102';

const ROUTES = {
  anon: ['/', '/signin', '/coming-soon'],
  student: [
    '/studentdashboard', '/studentdashboard/exams', '/studentdashboard/assignments',
    '/studentdashboard/materials', '/studentdashboard/results', '/studentdashboard/leaderboard',
    '/studentdashboard/subjects', '/studentdashboard/timetable', '/studentdashboard/schedule',
    '/studentdashboard/calendar', '/studentdashboard/attendance', '/studentdashboard/announcements',
    '/studentdashboard/messages', '/studentdashboard/profile', '/studentdashboard/settings',
  ],
  teacher: [
    '/tutordashboard', '/students', '/classes', '/attendance', '/assignments', '/materials',
    '/calendar', '/leave', '/exams', '/question-bank', '/results', '/reports', '/messages',
    '/profile', '/settings', '/tests',
  ],
  principal: [
    '/principledashboard', '/principal/students', '/principal/teachers', '/principal/join-requests',
    '/principal/departments', '/principal/subjects', '/principal/timetable', '/principal/leave',
    '/principal/exams', '/principal/question-bank', '/principal/ongoing-assessments',
    '/principal/results', '/principal/announcements', '/principal/settings',
    '/classes', '/attendance', '/calendar', '/materials', '/reports', '/logs',
  ],
  admin: ['/admin', '/admin/users', '/admin/workspaces', '/admin/workspace-requests', '/admin/invites', '/admin/workspace-invitations', '/admin/logs'],
};

const SHIFT = `(() => {
  const OFFSET = ${HOURS} * 60 * 60 * 1000;
  const Real = Date;
  function Shifted(...args) {
    if (!(this instanceof Shifted)) return new Real(Real.now() + OFFSET).toString();
    return args.length === 0 ? new Real(Real.now() + OFFSET) : new Real(...args);
  }
  Shifted.prototype = Real.prototype;
  Shifted.now = () => Real.now() + OFFSET;
  Shifted.parse = Real.parse;
  Shifted.UTC = Real.UTC;
  window.Date = Shifted;
})();`;

const routes = ROUTES[role] ?? [];
const browser = await chromium.launch({ channel: 'chrome' });
const rows = [];

for (const route of routes) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  if (role !== 'anon') {
    try { await ctx.addCookies(JSON.parse(fs.readFileSync(path.join(os.tmpdir(), `sweep-session-${role}.json`), 'utf8'))); } catch {}
  }
  await ctx.addInitScript(SHIFT);
  const page = await ctx.newPage();
  const hyd = [];
  page.on('console', (m) => { if (m.type() === 'error' && /hydrat/i.test(m.text())) hyd.push(m.text()); });
  page.on('pageerror', (e) => { if (/hydrat/i.test(e.message)) hyd.push(e.message); });

  try {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(900);
  } catch (e) {
    rows.push({ route, n: -1, detail: e.message.slice(0, 70) });
    await ctx.close();
    continue;
  }

  if (new URL(page.url()).pathname.startsWith('/signin') && role !== 'anon') {
    rows.push({ route, n: -2, detail: 'session expired — re-run the sweep for this role first' });
    await ctx.close();
    continue;
  }

  // Pull the element the diagnostic names, when React gives one.
  const detail = hyd
    .map((t) => {
      const m = t.match(/[+-]\s*[^\n]{0,90}/g);
      return m ? m.slice(0, 4).join(' ') : '';
    })
    .filter(Boolean)
    .join(' || ');
  rows.push({ route, n: hyd.length, detail: detail.slice(0, 220), raw: hyd[0] ?? '' });
  await ctx.close();
}

console.log(`\n=== ${role} with the client clock +${HOURS}h ===`);
let bad = 0;
for (const r of rows) {
  if (r.n > 0) bad++;
  const flag = r.n > 0 ? '!' : r.n < 0 ? '?' : ' ';
  console.log(`${flag} ${String(r.n).padStart(2)}  ${r.route}${r.detail ? `   ${r.detail}` : ''}`);
}
console.log(`\n${rows.length - bad}/${rows.length} routes free of hydration mismatch under a shifted clock`);
if (process.env.RAW === '1') {
  for (const r of rows) if (r.n > 0) console.log(`\n----- ${r.route} -----\n${r.raw.slice(0, 2000)}`);
}
await browser.close();
