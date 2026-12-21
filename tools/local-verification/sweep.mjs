// Walks every route for a role and reports what actually rendered.
// Usage: node sweep.mjs <role|anon> [--shots <dir>] [--width 1440] [--theme dark]
// Prints one line per route: status, final path, console errors, and whether an
// error boundary, an empty state or a loading skeleton was left on screen.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2);
const role = argv[0] || 'anon';
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? dflt : argv[i + 1];
};
const BASE = process.env.BASE || 'http://localhost:3102';
const WIDTH = Number(arg('width', 1440));
const THEME = arg('theme', 'dark');
const SHOTS = arg('shots', '');

// EMAIL overrides the account for this run, which matters when the usual one is
// temporarily throttled after failed-password testing.
const ACCOUNTS = {
  admin: process.env.EMAIL || 'admin@demo.local',
  principal: process.env.EMAIL || 'principal@demo.local',
  teacher: process.env.EMAIL || 'teacher@demo.local',
  student: process.env.EMAIL || 'student@demo.local',
};

const ROUTES = {
  anon: ['/', '/signin', '/signup', '/forgot-password', '/coming-soon'],
  student: [
    '/studentdashboard',
    '/studentdashboard/exams',
    '/studentdashboard/assignments',
    '/studentdashboard/materials',
    '/studentdashboard/results',
    '/studentdashboard/leaderboard',
    '/studentdashboard/subjects',
    '/studentdashboard/timetable',
    '/studentdashboard/schedule',
    '/studentdashboard/calendar',
    '/studentdashboard/attendance',
    '/studentdashboard/announcements',
    '/studentdashboard/messages',
    '/studentdashboard/profile',
    '/studentdashboard/settings',
    '/studentdashboard/search?q=physics',
  ],
  teacher: [
    '/tutordashboard',
    '/students',
    '/classes',
    '/attendance',
    '/assignments',
    '/materials',
    '/calendar',
    '/leave',
    '/exams',
    '/question-bank',
    '/results',
    '/reports',
    '/messages',
    '/profile',
    '/settings',
    '/tests',
  ],
  principal: [
    '/principledashboard',
    '/principal/students',
    '/principal/teachers',
    '/principal/join-requests',
    '/principal/departments',
    '/principal/subjects',
    '/principal/timetable',
    '/principal/leave',
    '/principal/exams',
    '/principal/question-bank',
    '/principal/ongoing-assessments',
    '/principal/results',
    '/principal/announcements',
    '/principal/settings',
    '/classes',
    '/attendance',
    '/calendar',
    '/materials',
    '/reports',
    '/logs',
  ],
  admin: [
    '/admin',
    '/admin/users',
    '/admin/workspaces',
    '/admin/workspace-requests',
    '/admin/invites',
    '/admin/workspace-invitations',
    '/admin/logs',
  ],
};

const routes = ROUTES[role] ?? [];
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({
  viewport: { width: WIDTH, height: 900 },
  colorScheme: THEME,
});
await ctx.addInitScript((t) => {
  try {
    localStorage.setItem('edusphere-theme', t);
  } catch {}
}, THEME);
const page = await ctx.newPage();

let errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200));
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
page.on('response', (r) => {
  const u = r.url();
  if (u.includes('/api/') && r.status() >= 400) errors.push(`HTTP ${r.status()} ${new URL(u).pathname}`);
});

if (role !== 'anon') {
  // Reuse a saved session when one is still valid. The backend rate-limits
  // sign-in to 20 requests per 15 minutes per IP and counts failures, so
  // signing in on every sweep locks the whole environment out.
  const jarFile = path.join(os.tmpdir(), `sweep-session-${role}.json`);
  let restored = false;
  try {
    const saved = JSON.parse(fs.readFileSync(jarFile, 'utf8'));
    await ctx.addCookies(saved);
    await page.goto(`${BASE}${routes[0].split('?')[0]}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    restored = !new URL(page.url()).pathname.startsWith('/signin');
  } catch {
    restored = false;
  }

  if (!restored) {
    await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForSelector('button[type=submit]:not([disabled])', { timeout: 30000 });
    await page.fill('#email', ACCOUNTS[role]);
    await page.fill('#password', process.env.PASSWORD || 'Demo1234');
    await Promise.all([
      page.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 45000 }).catch(() => {}),
      page.click('button[type=submit]'),
    ]);
    if (new URL(page.url()).pathname.startsWith('/signin')) {
      console.log(`FATAL: could not sign in as ${role}`);
      console.log([...new Set(errors)].slice(0, 5).join('\n'));
      await browser.close();
      process.exit(1);
    }
    try {
      fs.writeFileSync(jarFile, JSON.stringify(await ctx.cookies()));
    } catch {}
  }
  errors = [];
}

const rows = [];
for (const route of routes) {
  errors = [];
  let status = '?';
  try {
    const resp = await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 60000 });
    status = resp ? resp.status() : '?';
  } catch (e) {
    rows.push({ route, status: 'NAV FAIL', note: e.message.slice(0, 90), errors: [] });
    continue;
  }
  await page.waitForTimeout(700);

  const signals = await page.evaluate(() => {
    const text = document.body.innerText || '';
    const out = [];
    if (/Application error|Unhandled Runtime Error|client-side exception/i.test(text)) out.push('ERROR BOUNDARY');
    if (document.querySelector('[aria-busy="true"]')) out.push('still loading');
    if (/Something went wrong|didn.t load|Failed to|Request failed/i.test(text)) out.push('error state');
    if (document.documentElement.scrollWidth > window.innerWidth + 2) out.push('h-scroll');
    const h1 = document.querySelector('h1');
    return { signals: out, h1: h1 ? h1.innerText.trim().slice(0, 48) : '(no h1)', chars: text.length };
  });

  const finalPath = new URL(page.url()).pathname;
  rows.push({
    route,
    status,
    finalPath: finalPath === route.split('?')[0] ? '' : `→ ${finalPath}`,
    h1: signals.h1,
    chars: signals.chars,
    note: signals.signals.join(', '),
    errors: [...new Set(errors)].slice(0, 3),
  });

  if (SHOTS) {
    const name = `${role}${route.replace(/[^a-z0-9]+/gi, '_')}_${WIDTH}_${THEME}.png`.replace(/_+/g, '_');
    await page.screenshot({ path: path.join(SHOTS, name), fullPage: process.env.FULL === '1' });
  }
}

console.log(`\n=== ${role} @ ${WIDTH}px ${THEME} ===`);
for (const r of rows) {
  const flag = r.note || r.errors.length ? '!' : ' ';
  console.log(
    `${flag} ${String(r.status).padEnd(8)} ${r.route.padEnd(38)} ${String(r.h1 ?? '').padEnd(30)} ${r.finalPath ?? ''} ${r.note ?? ''}`
  );
  for (const e of r.errors) console.log(`             ${e}`);
}
const bad = rows.filter((r) => r.note || r.errors.length || r.status !== 200);
console.log(`\n${rows.length - bad.length}/${rows.length} clean`);
await browser.close();
