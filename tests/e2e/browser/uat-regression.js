// Regression suite for the 24 Nov 2026 UAT report on /register (pricing by days, mobile/email/NIC validation, country search,
// layout on a phone, loader, browser Back, no card form on the site). Needs a TEST environment with the mock gateway.
//
//   BASE      site URL (default http://localhost:4200)
//   OTP_CODE  the dev OTP bypass code, only valid when the API runs in Development (default 000000)
//   PRICE_1 / PRICE_2 / PRICE_3   the total the quote must show for 1 / 2 / 3 days, e.g. "LKR 3,000" (default: 3,000 / 5,000 / 5,000,
//             the business rule: 1 day 3,000, 2 days 5,000, 3 days 5,000; set the Visitor pass rate to 3,000 with a 5,000 multi-day maximum)
//   LOCAL_SQL=1  also read the saved visitor and invoice back from the local SQL Express database
//
// It registers a visitor and sends OTP codes: use a test environment only (see README).
const { chromium } = require('playwright-core');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://localhost:4200';
const OTP = process.env.OTP_CODE || '000000';
const P1 = process.env.PRICE_1 || '3,000', P2 = process.env.PRICE_2 || '5,000', P3 = process.env.PRICE_3 || '5,000';
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { (ok ? pass++ : fail++); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  [' + extra + ']' : '')); };
const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const sql = (q) => execFileSync('sqlcmd', ['-S', '.\\SQLEXPRESS', '-d', 'Facets', '-E', '-h', '-1', '-W', '-b', '-Q', 'SET NOCOUNT ON; ' + q], { encoding: 'utf8' }).trim();

async function img(browser, file, label, color) {
  const p = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent(`<body style="margin:0;background:${color};color:#fff;font:700 28px sans-serif;display:flex;align-items:center;justify-content:center;height:300px">${label}</body>`);
  await p.screenshot({ path: file, type: 'png' }); await p.close(); return file;
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const inView = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= -2 && r.top < window.innerHeight * 0.6; }, sel);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const selfie = await img(browser, path.join(OUT, 'selfie.png'), 'SELFIE', '#3b6ea5');
  const idimg = await img(browser, path.join(OUT, 'id.png'), 'ID', '#7a4a2a');

  async function session(viewport, fn, tag) {
    const ctx = await browser.newContext({ viewport, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const problems = [];
    page.on('response', async (r) => { if (r.status() >= 400 && r.url().includes('/api/')) console.log('  HTTP ' + r.status() + ' ' + r.url().split('?')[0] + ' ' + (await r.text().catch(() => '')).slice(0, 220)); });
    page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|401|404/.test(m.text())) problems.push('console: ' + m.text().slice(0, 160)); });
    try { await fn(page); } catch (e) { check(tag + ' script completed', false, e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, tag + '-FAIL.png'), fullPage: true }).catch(() => {}); }
    if (problems.length) console.log('  problems(' + tag + '):', [...new Set(problems)].join(' | '));
    await ctx.close();
  }

  // ===================== DESKTOP: full flow =====================
  await session({ width: 1280, height: 900 }, async (page) => {
    const MOBILE = '077' + rnd(7); const NIC = '1995' + rnd(8).replace(/^(.{3}).*/, '$1') + rnd(5);
    // NIC must have day-of-year 001-366: build 1995 + 123 + 5 digits
    const GOODNIC = '1995123' + rnd(5);
    await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
    // M2: something visible while loading or the cards
    await page.waitForSelector('.type-card', { timeout: 30000 });
    check('M2 step 1 shows pass types', (await page.locator('.type-card').count()) > 0);
    check('N4 type cards expose aria-pressed', (await page.locator('.type-card[aria-pressed]').count()) > 0);
    await page.locator('.type-card', { hasText: 'Visitor' }).first().click();
    await page.waitForTimeout(300); check('N4 aria-pressed true on selection', (await page.locator('.type-card[aria-pressed=true]').count()) === 1, 'n=' + await page.locator('.type-card[aria-pressed=true]').count() + ' selectedClass=' + await page.locator('.type-card--selected').count());
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForSelector('facets-registration-details-form');
    await page.waitForTimeout(800);
    check('M7 step 2 scrolled into view (stepper near top)', await inView(page, '.reg-page__stepper'));

    // FLOW-02 days + pricing
    const dayBtns = page.locator('.details-form__day');
    check('FLOW-02 three day buttons', (await dayBtns.count()) === 3, 'n=' + await dayBtns.count());
    const quote = async () => (await page.locator('.details-form__quote').innerText()).replace(/\s+/g, ' ').trim();
    await page.waitForFunction(() => /Total for 3 days/.test(document.querySelector('.details-form__quote')?.textContent || ''));
    check('FLOW-02 3 days = ' + P3, new RegExp('3 days: ' + esc('LKR ' + P3)).test(await quote()), await quote());
    await dayBtns.nth(2).click(); await page.waitForFunction(() => /Total for 2 days/.test(document.querySelector('.details-form__quote')?.textContent || ''));
    check('FLOW-02 2 days = ' + P2, new RegExp('2 days: ' + esc('LKR ' + P2)).test(await quote()), await quote());
    await dayBtns.nth(1).click(); await page.waitForFunction(() => /Total for 1 day:/.test(document.querySelector('.details-form__quote')?.textContent || ''));
    check('FLOW-02 1 day = ' + P1, new RegExp('1 day: ' + esc('LKR ' + P1)).test(await quote()), await quote());
    await dayBtns.nth(0).click(); await page.waitForTimeout(500);
    check('FLOW-02 last day cannot be unselected', (await page.locator('.details-form__day--on').count()) === 1);
    await dayBtns.nth(1).click(); await page.waitForFunction(() => /Total for 2 days/.test(document.querySelector('.details-form__quote')?.textContent || ''));

    // M3 country default + dial code, M4 search
    check('M3 Sri Lanka preselected', /Sri Lanka/.test(await page.locator('app-select[formcontrolname=country]').innerText()));
    check('M3 dial code +94 shown', (await page.locator('.details-form__dial').innerText()).trim() === '+94');
    await page.locator('app-select[formcontrolname=country] mat-select').click();
    await page.waitForSelector('.app-select__search-input');
    await page.fill('.app-select__search-input', 'ind');
    await page.waitForTimeout(300);
    const opts = await page.locator('mat-option').allInnerTexts();
    check('M4 country search filters list', opts.length > 0 && opts.length < 15 && opts.some((o) => /India/.test(o)) && opts.every((o) => /ind/i.test(o)), opts.length + ' options');
    await page.locator('mat-option', { hasText: /^\s*India\s*$/ }).first().click();
    await page.waitForTimeout(300);
    check('M3 dial code follows country (+91)', (await page.locator('.details-form__dial').innerText()).trim() === '+91');
    await page.fill('input[formcontrolname=mobile]', '+94771234567'); await page.locator('input[formcontrolname=firstName]').click();
    check('M3 SL number refused for India', /not match|valid mobile/i.test(await page.locator('app-field', { hasText: 'Mobile number' }).locator('.app-field__error').innerText().catch(() => '')), await page.locator('app-field', { hasText: 'Mobile number' }).locator('.app-field__error').innerText().catch(() => 'none'));
    // back to Sri Lanka
    await page.locator('app-select[formcontrolname=country] mat-select').click();
    await page.fill('.app-select__search-input', 'sri lanka'); await page.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();

    // M1 mobile validation
    await page.fill('input[formcontrolname=mobile]', 'abcxyz'); await page.locator('input[formcontrolname=firstName]').click();
    let merr = await page.locator('app-field', { hasText: 'Mobile number' }).locator('.app-field__error').innerText().catch(() => '');
    check('M1 "abcxyz" refused with a message', /digits only|valid/i.test(merr), merr);
    await page.fill('input[formcontrolname=mobile]', '12345'); await page.locator('input[formcontrolname=firstName]').click();
    merr = await page.locator('app-field', { hasText: 'Mobile number' }).locator('.app-field__error').innerText().catch(() => '');
    check('M1 "12345" refused', /valid|short|long/i.test(merr), merr);
    // N3 email
    await page.fill('input[formcontrolname=email]', 'a@b'); await page.locator('input[formcontrolname=firstName]').click();
    const eerr = await page.locator('app-field', { hasText: 'Email address' }).locator('.app-field__error').innerText().catch(() => '');
    check('N3 "a@b" refused', /valid email/i.test(eerr), eerr);
    check('Send code disabled while details invalid', await page.getByRole('button', { name: 'Send code' }).isDisabled());

    // N4 labels
    const names = await page.evaluate(() => [...document.querySelectorAll('facets-registration-details-form input:not([type=hidden]), facets-registration-details-form mat-select')].map((e) => { const lb = e.getAttribute('aria-labelledby'); const t = lb ? document.getElementById(lb)?.textContent?.trim() : e.getAttribute('aria-label'); return t || null; }));
    check('N4 every field has an accessible name', names.every(Boolean), JSON.stringify(names));

    // fill valid
    await page.fill('input[formcontrolname=firstName]', 'Nadeesha'); await page.fill('input[formcontrolname=lastName]', 'Perera');
    await page.fill('input[formcontrolname=mobile]', MOBILE); await page.fill('input[formcontrolname=email]', 'qa-report@example.test');
    // FLOW-05 browser Back keeps data
    await page.goBack(); await page.waitForSelector('.type-card', { timeout: 10000 });
    check('FLOW-05 browser Back returns to step 1 (stays on /register)', /\/register/.test(page.url()) && (await page.locator('.type-card').count()) > 0, page.url());
    await page.goForward().catch(() => {}); await page.waitForTimeout(500);
    if (!(await page.locator('facets-registration-details-form').count())) { await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForSelector('facets-registration-details-form'); }
    check('FLOW-05 details kept after browser Back/Forward', (await page.inputValue('input[formcontrolname=firstName]')) === 'Nadeesha' && (await page.inputValue('input[formcontrolname=mobile]')) === MOBILE);
    check('FLOW-05 chosen days kept (2 days)', /2 days/.test(await quote()), await quote());

    // OTP: hint, wrong code inline error, right code
    check('N1 hint says where the code goes', /text a 6-digit code|6-digit code by SMS/.test(await page.locator('.details-form__otp-hint').innerText()));
    await page.getByRole('button', { name: 'Send code' }).click(); await page.waitForSelector('input[formcontrolname=otp]');
    await page.fill('input[formcontrolname=otp]', '111111');
    await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForTimeout(1200);
    const oerr = await page.locator('.app-field__error').filter({ hasText: /./ }).allInnerTexts();
    check('M7 wrong code shows an inline error next to the code box', oerr.some((t) => /otp|code|invalid/i.test(t)), JSON.stringify(oerr));
    const toastBox = await page.locator('#toast-container').boundingBox().catch(() => null);
    const contBox = await page.getByRole('button', { name: 'Continue' }).boundingBox();
    check('M7 toast does not cover Continue', !toastBox || toastBox.y + toastBox.height <= contBox.y || toastBox.y >= contBox.y + contBox.height || toastBox.x + toastBox.width <= contBox.x, JSON.stringify(toastBox) + ' vs ' + JSON.stringify(contBox));
    await page.fill('input[formcontrolname=otp]', OTP);
    await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForSelector('facets-identity-upload-step');
    await page.waitForTimeout(600);
    check('M7 step 3 scrolled into view', await inView(page, '.reg-page__stepper'));

    // FLOW-04 identity
    check('FLOW-04 identity step has Back', await page.locator('facets-identity-upload-step').getByRole('button', { name: 'Back' }).count() === 1);
    check('FLOW-04 Generate not silently disabled', !(await page.getByRole('button', { name: /Generate My Pass/ }).isDisabled()));
    await page.getByRole('button', { name: /Generate My Pass/ }).click(); await page.waitForTimeout(300);
    const prob = await page.locator('.identity-step__consent-error').allInnerTexts();
    check('FLOW-04 pressing Generate with nothing filled explains what is missing', prob.some((t) => /Before you continue/.test(t)), JSON.stringify(prob));
    await page.locator('facets-identity-upload-step app-select mat-select').click(); await page.locator('mat-option', { hasText: 'National ID' }).click();
    await page.fill('facets-identity-upload-step input.reg-input', '000000000V'); await page.locator('.identity-step__eyebrow').first().click();
    const nerr = await page.locator('facets-identity-upload-step app-field', { hasText: 'ID number' }).locator('.app-field__error').innerText().catch(() => '');
    check('FLOW-04 000000000V refused on blur', /not valid/i.test(nerr), nerr);
    await page.fill('facets-identity-upload-step input.reg-input', GOODNIC); await page.locator('.identity-step__eyebrow').first().click();
    check('FLOW-04 ID number hint visible for NIC', /901234567V/.test(await page.locator('facets-identity-upload-step app-field', { hasText: 'ID number' }).innerText()));
    await page.fill('facets-identity-upload-step input.reg-input', '901234567V'); await page.locator('.identity-step__eyebrow').first().click();
    check('FLOW-04 old-format NIC 901234567V accepted', (await page.locator('facets-identity-upload-step app-field', { hasText: 'ID number' }).locator('.app-field__error').count()) === 0);
    await page.fill('facets-identity-upload-step input.reg-input', GOODNIC);
    const files = page.locator('facets-identity-upload-step input[type=file]');
    await files.nth(0).setInputFiles(selfie); await files.nth(1).setInputFiles(idimg);
    const boxes = page.locator('.identity-check__box'); await boxes.nth(0).check(); await boxes.nth(1).check();
    // browser Back from identity then forward keeps the typed values
    await page.goBack(); await page.waitForSelector('facets-registration-details-form');
    check('FLOW-05 browser Back identity -> details', true);
    await page.goForward(); await page.waitForSelector('facets-identity-upload-step');
    check('FLOW-05 identity entries kept', (await page.inputValue('facets-identity-upload-step input.reg-input')) === GOODNIC && (await page.locator('.identity-step__note').count()) === 2);
    await page.getByRole('button', { name: /Generate My Pass/ }).click();

    // N2 payment
    await page.waitForSelector('facets-payment-summary-card'); await page.waitForTimeout(600);
    const body = await page.locator('body').innerText();
    check('N2 no card inputs on the site', (await page.locator('facets-payment-method-selector input').count()) === 0);
    check('N2 no "PayHere" wording anywhere', !/payhere/i.test(body));
    check('N2 says payment goes to the gateway', /payment gateway/i.test(body));
    const payLabel = (await page.getByRole('button', { name: /^Pay/ }).innerText()).replace(/\s+/g, ' ');
    check('FLOW-02 pay button shows the 2-day total ' + P2, payLabel.includes(P2), payLabel);
    check('N2 Pay enabled without card entry', !(await page.getByRole('button', { name: /^Pay/ }).isDisabled()));
    await page.getByRole('button', { name: /^Pay/ }).click();
    await page.waitForURL('**/fake-gateway**', { timeout: 30000 });
    await page.click('#approve');
    await page.waitForURL('**/registration/payment-success**', { timeout: 30000 });
    await page.waitForTimeout(2500);
    // Data check (local SQL Express only)
    if (process.env.LOCAL_SQL) {
      const row = sql(`SELECT TOP 1 CAST(v.MobileNumber AS varchar(40)) + '|' + CAST(i.TotalAmount AS varchar(20)) FROM Visitor v JOIN Invoice i ON i.VisitorId=v.Id ORDER BY i.CreatedOn DESC`).split(/\r?\n/).pop();
      console.log('  DB latest visitor|invoice:', row);
      check('stored mobile is international (+94...)', row.startsWith('+94' + MOBILE.slice(1)), row);
      check('invoice total is the 2-day total', row.endsWith('|' + P2.replace(/,/g, '') + '.00'), row);
    }
  }, 'desktop');

  // ===================== MOBILE: layout =====================
  await session({ width: 390, height: 844 }, async (page) => {
    await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.type-card', { timeout: 30000 });
    check('M5/M6 step 1 no horizontal overflow @390', (await overflow(page)) <= 0, 'overflow=' + await overflow(page));
    await page.locator('.type-card', { hasText: 'Visitor' }).first().click();
    await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForSelector('facets-registration-details-form'); await page.waitForTimeout(800);
    check('M5/M6 step 2 no horizontal overflow @390', (await overflow(page)) <= 0, 'overflow=' + await overflow(page));
    const boxes = await page.evaluate(() => ['firstName', 'lastName'].map((n) => { const r = document.querySelector(`input[formcontrolname=${n}]`).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
    const overlap = !(boxes[0].r <= boxes[1].l || boxes[1].r <= boxes[0].l || boxes[0].b <= boxes[1].t || boxes[1].b <= boxes[0].t);
    check('M5 first/last name do not overlap @390', !overlap, JSON.stringify(boxes));
    const inputsOk = await page.evaluate(() => [...document.querySelectorAll('facets-registration-details-form .reg-input')].every((e) => e.getBoundingClientRect().right <= window.innerWidth + 0.5));
    check('M6 all inputs inside the viewport @390', inputsOk);
    await page.screenshot({ path: path.join(OUT, 'mobile-step2.png'), fullPage: true });
    // identity at 390
    await page.fill('input[formcontrolname=firstName]', 'A'); await page.fill('input[formcontrolname=lastName]', 'B');
    await page.fill('input[formcontrolname=mobile]', '077' + rnd(7)); await page.fill('input[formcontrolname=email]', 'qa-m@example.test');
    await page.getByRole('button', { name: 'Send code' }).click(); await page.waitForSelector('input[formcontrolname=otp]');
    await page.fill('input[formcontrolname=otp]', OTP); await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForSelector('facets-identity-upload-step'); await page.waitForTimeout(600);
    check('M5/M6 identity step no overflow @390', (await overflow(page)) <= 0, 'overflow=' + await overflow(page));
    const idb = await page.evaluate(() => { const a = document.querySelector('facets-identity-upload-step app-select').getBoundingClientRect(); const b = document.querySelector('facets-identity-upload-step input.reg-input').getBoundingClientRect(); return { a: [a.top, a.bottom, a.left, a.right], b: [b.top, b.bottom, b.left, b.right] }; });
    const idOverlap = !(idb.a[1] <= idb.b[0] || idb.b[1] <= idb.a[0] || idb.a[3] <= idb.b[2] || idb.b[3] <= idb.a[2]);
    check('FLOW-04 ID type / ID number do not overlap @390', !idOverlap, JSON.stringify(idb));
    await page.screenshot({ path: path.join(OUT, 'mobile-step3.png'), fullPage: true });
    // M7 toast position on phone: trigger via a wrong-code toast is on step 2; here just verify CSS applies
    const toastTop = await page.evaluate(() => { const c = document.body.classList.contains('reg-wizard'); return c; });
    check('toast re-positioning class active on wizard', toastTop);
  }, 'mobile');

  // ===================== M2: loader while data is slow =====================
  await session({ width: 1280, height: 800 }, async (page) => {
    await page.route('**/api/public/events/*/pass-categories', async (route) => { await new Promise((r) => setTimeout(r, 2500)); route.continue(); });
    await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.reg-state', { timeout: 8000 });
    check('M2 loading state shown while pass types load', /Loading/.test(await page.locator('.reg-state').innerText()));
    await page.waitForSelector('.type-card', { timeout: 20000 });
    check('M2 loading state replaced by cards', (await page.locator('.reg-state').count()) === 0);
  }, 'loader');
  await session({ width: 1280, height: 800 }, async (page) => {
    await page.route('**/api/lookups/countries/detailed', (route) => route.abort());
    await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.reg-state button', { timeout: 15000 });
    check('M2 failure shows a retry button', /try again/i.test(await page.locator('.reg-state').innerText()));
  }, 'loader-error');

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
