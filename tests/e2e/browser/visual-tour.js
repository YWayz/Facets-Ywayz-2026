// Visual tour of the admin, public booking, kiosk and forbidden screens (read-only: it logs in, opens screens, never submits or sends anything).
// For each screen it records: screenshot, horizontal overflow, failed API calls, script errors and text/background contrast below WCAG AA
// (4.5:1, or 3:1 for large text). Gradient backgrounds are checked against their lightest stop.
// Usage: STAFF_USER=... STAFF_PASSWORD=... node browser/visual-tour.js [outdir] [base]   (base defaults to http://localhost:4200)
// EVENT_ID is only used to open the registration-settings screen. Exit code 1 if any screen overflows, errors or has low contrast.
const { chromium } = require('playwright-core');
const fs = require('fs'); const path = require('path');
const OUT = path.resolve(process.argv[2] || 'visual-tour-out'); const BASE = process.argv[3] || 'http://localhost:4200';
fs.mkdirSync(OUT, { recursive: true });
const EV = process.env.EVENT_ID || '00000000-0000-0000-0000-000000000000';
if (!process.env.STAFF_USER || !process.env.STAFF_PASSWORD) { console.error('Set STAFF_USER and STAFF_PASSWORD'); process.exit(2); }
let PROBLEMS = 0;
const ADMIN = [
  ['admin-dashboard', '/admin/dashboard'], ['admin-event-list', '/admin/event'], ['admin-visitor-management', '/admin/visitor/visitor-management'],
  ['admin-pass-generation', '/admin/visitor/pass-generation'], ['admin-register', '/admin/visitor/register'], ['admin-pass-verification', '/admin/visitor/pass-verification/event'],
  ['admin-reg-settings', `/admin/event/${EV}/configuration/reg-settings`], ['admin-reports', '/admin/report'], ['admin-team', '/admin/team-member'], ['admin-users', '/admin/user-management'],
];
// WCAG contrast over visible text nodes: reports the worst offenders (ratio < 4.5, or < 3 for large text)
const CONTRAST = () => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { let layers = []; for (let e = el; e; e = e.parentElement) { const cs0 = getComputedStyle(e); let c = parse(cs0.backgroundColor); if ((!c || c.a === 0) && /gradient/.test(cs0.backgroundImage)) { const cols = (cs0.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean); if (cols.length) c = cols.sort((a, b) => lum(b) - lum(a))[0]; } if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255 }; for (const c of layers.reverse()) base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; return base; };
  const bad = []; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode; const txt = t.textContent.trim(); if (!txt) continue; const el = t.parentElement; if (!el) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); if (cs.visibility === 'hidden' || cs.display === 'none' || r.width < 2 || r.height < 2 || +cs.opacity === 0) continue;
    const fg = parse(cs.color); if (!fg) continue; const bg = bgOf(el);
    const fgC = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const L1 = lum(fgC), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700; const large = size >= 24 || (size >= 18.66 && bold);
    if (ratio < (large ? 3 : 4.5)) { const key = el.tagName + '.' + el.className + '|' + txt.slice(0, 20); if (!seen.has(key)) { seen.add(key); bad.push(`${ratio.toFixed(2)} "${txt.slice(0, 28)}" <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 40)}"> fg=${cs.color} bg=rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`); } }
  }
  return bad.sort().slice(0, 12);
};
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await b.newContext({ viewport: (() => { const [w, h] = (process.env.VP || '1440x900').split('x').map(Number); return { width: w, height: h }; })(), ignoreHTTPSErrors: true });
  const p = await ctx.newPage(); let failed = [], errs = [];
  p.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400 && r.status() !== 403) failed.push(r.status() + ' ' + r.url().split('/api/')[1].split('?')[0]); });
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 100)));
  const shot = async (name, url, wait = 2500, vp) => {
    failed = []; errs = [];
    if (vp) await p.setViewportSize(vp);
    await p.goto(BASE + url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {}); await p.waitForTimeout(wait);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const bad = await p.evaluate(CONTRAST);
    await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: false });
    if (ov > 0 || failed.length || errs.length || bad.length) PROBLEMS++;
    console.log(`[${name}] ${p.url().replace(BASE, '')} overflow=${ov} failed=${failed.join(',') || '-'} errors=${errs.join('|') || '-'} lowContrast=${bad.length}`);
    bad.forEach((x) => console.log('     ' + x));
  };
  await shot('login', '/login');
  await p.locator('input').first().fill(process.env.STAFF_USER); await p.locator('input[type=password]').fill(process.env.STAFF_PASSWORD);
  await p.getByRole('button', { name: /^login$/i }).click(); await p.waitForURL((u) => u.pathname.startsWith('/admin'), { timeout: 45000 }).catch(() => console.log('  (login did not reach /admin)')); await p.waitForTimeout(2500);
  for (const [n, u] of ADMIN) await shot(n, u);
  // public booking + kiosk + forbidden (public pages do not need login but the same context is fine)
  await shot('public-register-1', '/register', 4000, process.env.VP ? undefined : { width: 1280, height: 900 });
  await p.locator('.type-card').first().click().catch(() => {}); await p.getByRole('button', { name: 'Continue' }).click().catch(() => {}); await p.waitForTimeout(2500);
  await p.screenshot({ path: path.join(OUT, 'public-register-2.png') });
  console.log('[public-register-2] contrast:', (await p.evaluate(CONTRAST)).join(' || ') || 'ok');
  await shot('kiosk', '/kiosk', 3500, process.env.VP ? undefined : { width: 1280, height: 800 });
  await shot('forbidden', '/forbidden');
  await b.close();
  console.log(PROBLEMS ? `\n${PROBLEMS} screen(s) with problems` : '\nAll screens clean');
  process.exitCode = PROBLEMS ? 1 : 0;
})().catch((e) => { console.log('ERR', e.message.split('\n')[0]); process.exitCode = 1; });
