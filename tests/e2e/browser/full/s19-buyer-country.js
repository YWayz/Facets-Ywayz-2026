// Suite 19: the Foreign - Buyer pass is not for Sri Lankan residents: the form does not offer Sri Lanka for it, and the server refuses it.
// env as for s2. The notification function app must be stopped (the OTP goes to the fake mobile number).
const fs = require('fs');
const H = require('./harness'); const F = require('./flow');
const { check, note, BASE, rnd, goodNic, slNumber } = H;
const FILES = H.makeFiles();
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193', COUNTRY_SL = '480EDA47-363A-4D97-A90D-5992392442E9', BUYER_CAT = '33018F2B-5CC0-496D-CA2A-08DF09F521F3', VISITOR_CAT = '702822B5-A1D7-4064-CA2B-08DF09F521F3';

(async () => {
  const { browser } = await H.launch({ viewport: { width: 1100, height: 1000 } }); const ctx = browser.contexts()[0];
  try {
    // ---- the form ----
    const p = await ctx.newPage();
    await F.toDetails(p, /Complimentary/i);
    const initial = await p.evaluate(() => document.querySelector('app-select[formcontrolname=country]')?.innerText || '');
    check('B1', 'for the Foreign - Buyer pass no country is chosen to begin with', !/Sri Lanka/i.test(initial), initial.replace(/\s+/g, ' ').slice(0, 80), 'UX', 'high');
    await p.locator('app-select[formcontrolname=country] mat-select').click(); await p.waitForSelector('.app-select__search-input');
    await p.fill('.app-select__search-input', 'sri lan'); await p.waitForTimeout(500);
    const offered = await p.locator('mat-option').allInnerTexts();
    check('B2', 'Sri Lanka is not in the country list for the Foreign - Buyer pass', !offered.some((t) => /sri lanka/i.test(t)), `options for "sri lan": ${offered.map((t) => t.trim()).join('|') || 'none'}`, 'QA', 'critical');
    await p.fill('.app-select__search-input', 'india'); await p.waitForTimeout(500);
    check('B3', 'other countries are still offered (India)', (await p.locator('mat-option', { hasText: /India/ }).count()) >= 1, '', 'QA', 'high');
    await p.close();

    const q = await ctx.newPage();
    await F.toDetails(q, /LKR/i);
    const initialV = await q.evaluate(() => document.querySelector('app-select[formcontrolname=country]')?.innerText || '');
    check('B4', 'for the Visitor pass Sri Lanka is still chosen to begin with', /Sri Lanka/i.test(initialV), initialV.replace(/\s+/g, ' ').slice(0, 60), 'QA', 'high');
    await q.locator('app-select[formcontrolname=country] mat-select').click(); await q.waitForSelector('.app-select__search-input'); await q.fill('.app-select__search-input', 'sri lan'); await q.waitForTimeout(500);
    check('B5', 'and Sri Lanka is in the list for the Visitor pass', (await q.locator('mat-option', { hasText: /Sri Lanka/ }).count()) >= 1, '', 'QA', 'high');
    await q.close();

    // ---- the server: a crafted request for the buyer pass with Sri Lanka is refused ----
    const api = async (method, path, o = {}) => { const headers = { 'x-facets-event-id': EVENT }; if (o.token) headers.Authorization = 'Bearer ' + o.token; const r = await ctx.request.fetch(BASE + '/api/' + path, { method, headers, data: o.json, multipart: o.form, failOnStatusCode: false }); let j = null; try { j = await r.json(); } catch { } return { status: r.status(), json: j }; };
    const mobile = '077' + rnd(7); const mail = `qa.country.${rnd(6)}@example.test`;
    await api('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: mobile, email: mail } });
    const ver = await api('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: mobile, code: H.otpFor(mobile.replace(/\D/g, '').slice(-9)) } });
    const tok = ver.json?.data?.authToken;
    const form = (cat, country) => ({ VisitorIdentityType: 'NIC', NICNumber: goodNic(), CountryId: country, FirstName: 'Country', LastName: 'Check', MobileNumber: mobile, Email: mail, PassCategoryId: cat,
      'Files[0].Key': 'ProfileImage', 'Files[0].Value': { name: 's.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) }, 'Files[1].Key': 'NIC', 'Files[1].Value': { name: 'i.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) } });
    const bad = await api('POST', 'public/registrations/checkout', { token: tok, form: form(BUYER_CAT, COUNTRY_SL) });
    const msg = JSON.stringify(bad.json?.errors || bad.json).slice(0, 200);
    check('B6', 'the server refuses the Foreign - Buyer pass with Sri Lanka as the country', bad.status === 400 && /outside Sri Lanka/i.test(msg), `${bad.status} ${msg}`, 'Security', 'critical');
    const regs = H.sql(`SELECT COUNT(*) FROM Visitor WHERE Email='${mail}'`).trim();
    check('B7', 'and nothing is created for the refused request', regs === '0', 'visitors with that email: ' + regs, 'QA', 'high');
  } catch (e) { check('B-ABORT', 'ran to the end', false, e.message.split(String.fromCharCode(10)).slice(0, 2).join(' '), 'QA', 'high'); }
  await browser.close(); H.done();
})();
