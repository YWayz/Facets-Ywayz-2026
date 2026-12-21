// Pass-by-email-link flow on a real browser (mobile size, brand-new context), plus where the home page "Register" goes.
const { chromium } = require('playwright-core');
const fs = require('fs'); const path = require('path');
const { execFileSync } = require('child_process');
const BASE = process.env.BASE, EVENT = process.env.EVENT, CAT = process.env.VISITOR_CAT, COUNTRY = process.env.COUNTRY;
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
// A new-format NIC the API accepts: year + day-of-year (001-366) + 5 digits. Random digits would often fail the day-of-year check.
const nic = () => '19' + rnd(2) + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(5);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let ok = 0, bad = 0; const check = (n, c, x = '') => { c ? ok++ : bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  -> ' + x : ''}`); };
const otpFor = (m) => execFileSync('sqlcmd', ['-I', '-S', 'tcp:' + process.env.SQL_SERVER + ',1433', '-d', process.env.SQL_DB, '-U', process.env.SQL_ADMIN, '-P', process.env.SQL_PASSWORD, '-N', '-h', '-1', '-W', '-b', '-Q', `SET NOCOUNT ON; SELECT TOP 1 Code FROM OTPQueue WHERE (IdentityNumber='${m}' OR SentTo='${m}') AND Verified=0 ORDER BY CreatedOn DESC`], { encoding: 'utf8' }).trim();
async function call(method, p, { token, body, form } = {}) {
  const h = { 'x-facets-event-id': EVENT }; if (token) h.Authorization = 'Bearer ' + token; let b;
  if (form) b = form; else if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + p, { method, headers: h, body: b }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { }
  return { status: r.status, json: j };
}
(async () => {
  // create a paid registration via the API (mock payment), get the signed pass token
  const mobile = '077' + rnd(7);
  await call('POST', '/api/public/otp-manager/contact/send', { body: { mobileNumber: mobile, email: `qa${rnd(6)}@example.test` } });
  const v = await call('POST', '/api/public/otp-manager/contact/verify', { body: { mobileNumber: mobile, code: (process.env.OTP_CODE || otpFor(mobile)) } });
  const token = v.json?.data?.authToken;
  const f = new FormData(); f.append('VisitorIdentityType', 'NIC'); f.append('NICNumber', nic()); f.append('CountryId', COUNTRY); f.append('FirstName', 'Link'); f.append('LastName', 'Phone');
  f.append('MobileNumber', mobile); f.append('Email', `qa${rnd(6)}@example.test`); f.append('PassCategoryId', CAT);
  f.append('Files[0].Key', 'ProfileImage'); f.append('Files[0].Value', new Blob([PNG], { type: 'image/png' }), 's.png'); f.append('Files[1].Key', 'NIC'); f.append('Files[1].Value', new Blob([PNG], { type: 'image/png' }), 'i.png');
  const c = await call('POST', '/api/public/registrations/checkout', { token, form: f });
  await call('POST', '/api/public/payments/gateway-callback', { body: { invoiceId: c.json.data.invoiceId, gatewayReference: 'LINK-' + Date.now(), success: true } });
  const pv = await call('GET', `/api/public/registrations/${c.json.data.registrationId}/pass`, { token });
  const passToken = pv.json?.data?.passToken; check('set-up: paid registration has a signed pass token', !!passToken);
  const link = `${BASE}/registration/pass?t=${encodeURIComponent(passToken)}`;

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) errs.push(`HTTP ${r.status()} ${r.url().replace(/\?.*/, '')}`); });
  await page.goto(link, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
  check('emailed link opens the pass on a phone with no login', (await page.locator('facets-pass-card').count()) === 1, 'localStorage keys: ' + JSON.stringify(await page.evaluate(() => Object.keys(localStorage))));
  const cardText = (await page.locator('facets-pass-card').innerText().catch(() => '')).replace(/\s+/g, ' ');
  check('pass shows the visitor name and Paid status', /Link/i.test(cardText) && /Paid/i.test(cardText), cardText.slice(0, 120));
  await page.screenshot({ path: path.join(SHOTS, 'az-email-link-pass.png'), fullPage: true });
  const dl = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  const btn = page.getByRole('button', { name: /pdf/i }).first(); if (await btn.count()) await btn.click();
  const d = await dl; let size = 0; if (d) { const p = path.join(SHOTS, 'az-email-link-pass.pdf'); await d.saveAs(p); size = fs.statSync(p).size; }
  check('PDF downloads from the emailed link', !!d && size > 1000, d ? `${d.suggestedFilename()} ${size} bytes` : 'no download');
  await page.goto(link.slice(0, -8) + 'AAAAAAAA', { waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  const tamperedTitle = (await page.locator('.pay-success__title').innerText().catch(() => '')).trim();
  check('a tampered link shows a clear error, not a pass', tamperedTitle.length > 0 && (await page.locator('facets-pass-card').count()) === 0, tamperedTitle);
  await page.goto(link.split('?')[0], { waitUntil: 'networkidle' }); await page.waitForTimeout(500);
  check('link without a token shows a clear error', (await page.locator('facets-pass-card').count()) === 0, (await page.locator('.pay-success__title').innerText().catch(() => '')).trim());
  const real = errs.filter((e) => !/pass-links\/(view|pdf)/.test(e)); check('no unexpected API errors in the browser', real.length === 0, real.join(' | '));

  // Where does the home page's main Register button go?
  const home = await ctx.newPage(); await home.setViewportSize({ width: 1440, height: 900 });
  await home.goto(BASE + '/', { waitUntil: 'networkidle' }); await home.waitForTimeout(1500);
  await home.screenshot({ path: path.join(SHOTS, 'az-home.png') });
  await home.getByText('More details').first().click().catch(() => {}); await home.waitForTimeout(1500);
  const target = home.getByText('Register Today').first();
  if (await target.count()) { await target.click(); await home.waitForTimeout(2500); }
  check('the home page Register button opens the NEW registration flow (/register)', /\/register(\?|$)/.test(home.url()), home.url().replace(BASE, ''));
  check('the new registration page shows visitor types', (await home.locator('.type-card').count()) > 0);
  await browser.close();
  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message); process.exit(2); });
