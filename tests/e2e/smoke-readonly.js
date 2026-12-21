// Read-only smoke test, safe for a REAL environment (UAT/production): sends NO SMS/OTP and creates NO records.
// Checks that staff passes are hidden, quotes work, the fake gateway is off, protected endpoints refuse anonymous callers,
// and the new /register flow loads in a browser.
// env: BASE, FUNC_URL (optional), EVENT, VISITOR_CAT, ORGANIZER_CAT, CORS_ORIGIN (default http://localhost:4200)
const { chromium } = require('playwright-core');
const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE, FUNC_URL = process.env.FUNC_URL, EVENT = process.env.EVENT, VCAT = process.env.VISITOR_CAT, OCAT = process.env.ORGANIZER_CAT;
const ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4200';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
let ok = 0, bad = 0; const check = (n, c, x = '') => { c ? ok++ : bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  -> ' + String(x).slice(0, 170) : ''}`); };
const GUID = '11111111-2222-4333-8444-555555555555';
async function call(method, p, { body, headers = {}, base = BASE } = {}) {
  const h = { 'x-facets-event-id': EVENT, ...headers }; let b; if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(base + p, { method, headers: h, body: b }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { }
  return { status: r.status, json: j, text: t, headers: r.headers };
}
(async () => {
  console.log('Target:', BASE);
  console.log('== API (no login, no SMS)');
  let r = await call('GET', '/api/public/events?pageSize=5&pageNumber=1');
  check('public events list answers', r.status === 200 && (r.json?.data?.length ?? 0) > 0, `HTTP ${r.status}`);
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories`);
  const names = (r.json?.data ?? []).map((c) => c.name);
  check('FINDING 1: public pass list has only visitor types (no Organizer/Security/Exhibitor/Sponsor/Vendor/...)', r.status === 200 && names.length > 0 && !names.some((n) => /Organizer|Security|Exhibitor|Sponsor|Vendor|Liaison|Special|NGJA|EDC/i.test(n)), names.join(', '));
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${OCAT}`);
  check('FINDING 1: a staff pass category cannot be fetched publicly', r.status === 404, `HTTP ${r.status}`);
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${OCAT}/quote`);
  check('FINDING 1: no price quote for a staff pass', r.status === 404, `HTTP ${r.status}`);
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${VCAT}/quote`);
  check('FINDING 3: real total quoted for the visitor pass', r.status === 200 && r.json?.data?.amount > 0, r.json?.data ? `LKR ${r.json.data.amount} for ${r.json.data.days} day(s)` : `HTTP ${r.status}`);
  r = await call('POST', '/api/public/payments/gateway-callback', { body: { invoiceId: GUID, gatewayReference: 'SMOKE', success: true } });
  check('FINDING 2: the unsigned fake-gateway callback is OFF on this environment', r.status === 404, `HTTP ${r.status}`);
  r = await call('GET', `/api/public/payments/fake-gateway?invoiceId=${GUID}&returnUrl=x`);
  check('FINDING 2: the fake gateway page is OFF on this environment', r.status === 404, `HTTP ${r.status}`);
  if (FUNC_URL) {
    const w = await fetch(`${FUNC_URL}/api/onepay/notify-payment-update`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    check('FINDING 2: OnePay webhook requires its function key', w.status === 401, `HTTP ${w.status}`);
  }
  for (const [label, p] of [['staff event list', '/api/events'], ['gate counts', '/api/gate/counts?gate=Main%20Gate'], ['visitor registrations list', '/api/public/registrations'],
    ['someone\'s pass', `/api/public/registrations/${GUID}/pass`], ['someone\'s pass PDF', `/api/public/registrations/${GUID}/pass.pdf`], ['visitor record', `/api/public/visitors/${GUID}`], ['visitor documents', `/api/public/visitors/${GUID}/documents`]]) {
    r = await call('GET', p, { headers: { Origin: ORIGIN } });
    check(`FINDING 4/5: ${label} refuses an anonymous caller`, r.status === 401, `HTTP ${r.status}`);
  }
  r = await call('GET', '/api/events', { headers: { Origin: ORIGIN } });
  check('FINDING (CORS): the 401 carries the CORS header', r.headers.get('access-control-allow-origin') === ORIGIN, `ACAO=${r.headers.get('access-control-allow-origin')}`);
  r = await call('GET', '/api/events', { headers: { Authorization: 'Bearer not.a.token' } });
  check('a garbage token is refused on a staff endpoint', r.status === 401, `HTTP ${r.status}`);
  r = await call('POST', '/api/public/registrations/checkout', { body: {} });
  check('FINDING 1/5: checkout requires a verified visitor token', r.status === 401, `HTTP ${r.status}`);
  r = await call('POST', `/api/kiosk/registrations/${GUID}/staff-assist-payment`, { body: { referenceNumber: 'X' } });
  check('FINDING 6: kiosk staff-assist payment cannot be called anonymously', [400, 401, 403, 404].includes(r.status), `HTTP ${r.status}`);
  r = await call('GET', '/api/kiosk/config');
  check('kiosk config answers', r.status === 200, r.json?.data?.problem ? 'problem: ' + r.json.data.problem.slice(0, 80) : 'ok');

  console.log('== Browser');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const apiErr = []; const consoleErr = [];
  page.on('response', (res) => { if (res.status() >= 500 && res.url().includes('/api/')) apiErr.push(`HTTP ${res.status()} ${res.url().replace(/\?.*/, '')}`); });
  page.on('pageerror', (e) => consoleErr.push(e.message.slice(0, 160)));

  await page.goto(BASE + '/register', { waitUntil: 'networkidle' });
  await page.waitForSelector('.type-card', { timeout: 30000 });
  const cards = await page.locator('.type-card').allInnerTexts();
  check('FINDING 1: /register offers only visitor types', cards.length > 0 && !cards.some((t) => /Organizer|Security|Exhibitor|Sponsor|Vendor/i.test(t)), cards.map((t) => t.split('\n')[0]).join(', '));
  const visitorCard = (await page.locator('.type-card', { hasText: 'Visitor' }).first().innerText()).replace(/\s+/g, ' ');
  check('FINDING 3: the card shows the price as a per-day rate', /per day/i.test(visitorCard), visitorCard);
  await page.screenshot({ path: path.join(SHOTS, 'live-register-step1.png') });
  await page.locator('.type-card', { hasText: 'Visitor' }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.fill('input[formcontrolname=firstName]', 'Smoke'); await page.fill('input[formcontrolname=lastName]', 'Test');
  await page.fill('input[formcontrolname=mobile]', '0770000000'); await page.fill('input[formcontrolname=email]', 'smoke@example.test');
  await page.getByRole('button', { name: 'Back' }).click(); await page.getByRole('button', { name: 'Continue' }).click();
  check('FINDING (form data lost on Back): details are kept after Back', (await page.inputValue('input[formcontrolname=firstName]')) === 'Smoke' && (await page.inputValue('input[formcontrolname=mobile]')) === '0770000000');
  check('mobile verification step is shown (not clicked: would send a real SMS)', (await page.getByRole('button', { name: 'Send code' }).count()) === 1);
  await page.screenshot({ path: path.join(SHOTS, 'live-register-step2.png') });

  await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  await page.getByText('More details').first().click().catch(() => {}); await page.waitForTimeout(1500);
  const t = page.getByText('Register Today').first();
  if (await t.count()) { await t.scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(SHOTS, 'live-home-register.png') }); await t.click(); await page.waitForTimeout(2500); check('the home page Register button opens the NEW registration flow (/register)', /\/register(\?|$)/.test(page.url()), page.url().replace(BASE, '')); }
  else console.log('INFO  no Register button/link found on the home page');

  await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  const kioskText = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 120);
  console.log('INFO  /kiosk shows:', kioskText);
  await page.goto(BASE + '/registration/pass', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  check('pass link without a token shows a clear message', (await page.locator('facets-pass-card').count()) === 0 && (await page.locator('.pay-success__title').count()) === 1, (await page.locator('.pay-success__title').innerText().catch(() => '')).trim());
  check('no server errors (5xx) or script errors during the browser run', apiErr.length === 0 && consoleErr.length === 0, [...apiErr, ...consoleErr].join(' | '));
  await browser.close();
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message); process.exit(2); });
