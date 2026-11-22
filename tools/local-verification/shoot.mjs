// Usage: node shoot.mjs <outDir> <role|anon> <path> [path...]
// Env: WIDTH (default 1440), HEIGHT (900), THEME (dark|light), FULL (1 for full page)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [outDir, role, ...paths] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://localhost:3100';
const W = Number(process.env.WIDTH || 1440), H = Number(process.env.HEIGHT || 900);
const THEME = process.env.THEME || 'dark';
const ACCOUNTS = {
  admin: 'admin@demo.local', principal: 'principal@demo.local',
  teacher: 'teacher@demo.local', student: 'student@demo.local',
};
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: THEME });
await ctx.addInitScript((t) => { try { localStorage.setItem('edusphere-theme', t); } catch {} }, THEME);
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(`[console] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));

if (role !== 'anon') {
  await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle' });
  await page.fill('#email', ACCOUNTS[role]);
  await page.fill('#password', process.env.PASSWORD || 'Demo1234');
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 30000 }).catch(() => logs.push('[signin] did not leave /signin'));
}
for (const p of paths) {
  const name = `${role}${p.replace(/[^a-z0-9]+/gi, '_')}_${W}_${THEME}.png`.replace(/_+/g, '_');
  try {
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(Number(process.env.SETTLE || 600));
    await page.screenshot({ path: path.join(outDir, name), fullPage: process.env.FULL === '1' });
    console.log(`shot ${name} (url: ${new URL(page.url()).pathname})`);
  } catch (e) { console.log(`FAIL ${p}: ${e.message}`); }
}
if (logs.length) console.log(logs.slice(0, 30).join('\n'));
await browser.close();
