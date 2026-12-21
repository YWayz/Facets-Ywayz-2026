// Suite 2: public registration (/register) with every buyer type, new and returning buyers, local and foreign, validation fuzzing,
// OTP abuse, navigation edge cases. Roles: QA engineer, UX architect, security architect (inputs), accessibility.
// env: BASE (test host), SQL_SERVER/SQL_DB/SQL_ADMIN/SQL_PASSWORD (to read OTPs). The notification function app must be stopped.
const path = require('path');
const H = require('./harness');
const { check, note, BASE, rnd, goodNic, oldNic, ukNumber, slNumber, sql, otpFor } = H;
const FILES = H.makeFiles();

const F = require('./flow');
const { pickCountry, toDetails, fillDetails, sendCode } = F;
const identity = (page, o) => F.identity(page, { selfie: FILES.png, doc: FILES.png, ...o });
/** Whole journey. Returns what happened so callers can assert. stopAt: 'otp' | 'identity' | 'summary' | 'paid'. */
async function journey(browser, o) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 1100, height: 900 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage(); const w = H.watch(page); const r = { page, ctx, w, stage: 'start', mobile: o.mobile, email: o.email };
  try {
    await toDetails(page, o.type); r.stage = 'details';
    await fillDetails(page, o);
    r.code = await sendCode(page, o.otpDigits || o.mobile.replace(/^0/, '')); r.stage = 'otp-sent';
    if (o.stopAt === 'otp') return r;
    await page.fill('input[formcontrolname=otp]', o.wrongOtp ? (r.code === '111111' ? '222222' : '111111') : r.code);
    await page.getByRole('button', { name: 'Continue' }).click();
    if (o.wrongOtp) { await page.waitForTimeout(1500); r.stage = 'otp-rejected'; r.text = await page.locator('body').innerText(); return r; }
    await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 }); r.stage = 'identity';
    if (o.stopAt === 'identity') return r;
    await identity(page, o);
    await page.getByRole('button', { name: /Generate My Pass/ }).click();
    await page.waitForTimeout(2500);
    const summary = await page.locator('facets-payment-summary-card').count();
    r.text = await page.locator('body').innerText();
    if (!summary) { r.stage = 'identity-rejected'; return r; }
    r.stage = 'summary';
    if (o.stopAt === 'summary') return r;
    await F.tickConsent(page);
    if (o.stopAt === 'pay-attempt') {
      const comp0 = page.locator('facets-complimentary-banner button').first();
      if (await comp0.count()) await comp0.click(); else await page.getByRole('button', { name: /^Pay\s+LKR/ }).click();
      await Promise.race([page.waitForURL('**/fake-gateway**', { timeout: 15000 }).catch(() => { }), page.waitForSelector('#toast-container .toast-message, #toast-container .toast-error', { timeout: 15000 }).catch(() => { })]);
      r.toast = (await page.locator('#toast-container').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      r.inlineMsg = (await page.locator('.app-field__error, .reg-state, [role=alert]').allInnerTexts().catch(() => [])).join(' | ');
      r.stage = /fake-gateway/.test(page.url()) ? 'went-to-gateway' : 'stayed';
      r.text = await page.locator('body').innerText(); return r;
    }
    const comp = page.locator('facets-complimentary-banner button').first();
    if (await comp.count()) { await comp.click(); r.kind = 'complimentary'; }
    else { await page.getByRole('button', { name: /^Pay\s+LKR/ }).click(); r.kind = 'paid'; await page.waitForURL('**/fake-gateway**', { timeout: 40000 }); if (o.decline) { await page.locator('#decline, #cancel, #fail, button:has-text("Decline"), button:has-text("Cancel"), button:has-text("Fail")').first().click(); await page.waitForURL((u) => !/fake-gateway/.test(u.toString()), { timeout: 30000 }).catch(() => { }); const t0 = Date.now(); while (Date.now() - t0 < 120000 && /Confirming your payment/i.test(await page.locator('body').innerText())) await page.waitForTimeout(2000); r.confirmSeconds = Math.round((Date.now() - t0) / 1000); r.stage = 'declined'; r.text = await page.locator('body').innerText(); return r; } await page.click('#approve'); await page.waitForURL('**/registration/payment-success**', { timeout: 40000 }); }
    await page.waitForSelector('facets-pass-card, .pass-card', { timeout: 45000 }).catch(() => { });
    await page.waitForTimeout(2500);
    r.text = await page.locator('body').innerText(); r.stage = /Download|Entry Pass|Your pass/i.test(r.text) ? 'paid' : 'after-pay-no-pass';
  } catch (e) { r.error = e.message.split('\n')[0]; }
  return r;
}

const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null; const on = (k) => !ONLY || ONLY.includes(k);
const MATRIX_IDS = process.env.MATRIX_IDS ? process.env.MATRIX_IDS.split(',') : null;
(async () => {
  const { browser } = await H.launch();
  const stamp = rnd(5);
  try {
    // ---------- 0. the buyer types on offer ----------
    const probe = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    await probe.goto(BASE + '/register', { waitUntil: 'domcontentloaded' }); await probe.waitForSelector('.type-card', { timeout: 60000 });
    const types = await probe.locator('.type-card').allInnerTexts();
    note('R0', 'buyer types offered on /register', types.map((t) => t.replace(/\s+/g, ' ').trim()).join(' || '), 'QA');
    check('R0a', 'every type card shows a name and a price/complimentary label', types.every((t) => /\w/.test(t) && /(LKR|Rs|free|complimentary|per day)/i.test(t)), types.join('|'), 'UX', 'low');
    check('R0b', 'no staff-only types (organizer/security/exhibitor/sponsor) offered to the public', !types.some((t) => /organi[sz]er|security|exhibitor|sponsor/i.test(t)), '', 'Security', 'high');
    await probe.close();
    const typeNames = types.map((t) => t.split('\n')[0].trim());
    const paidType = typeNames.find((t) => /local and foreign|visitor/i.test(t)) || typeNames[0];
    const buyerType = typeNames.find((t) => /foreign.*buyer|buyer/i.test(t)) || typeNames.find((t) => /foreigner/i.test(t));

    // ---------- 1. buyer matrix (new buyers) ----------
    const matrix = [
      { id: 'R1a', desc: 'foreign visitor, UK number, passport, paid', type: paidType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), idType: 'passport', idNumber: 'P' + rnd(8) },
      { id: 'R1b', desc: 'Sri Lankan visitor, 077 number, new NIC, paid', type: paidType, country: ['sri lan', 'Sri Lanka'], mobile: slNumber(), idType: 'nic', idNumber: goodNic() },
      { id: 'R1c', desc: 'Sri Lankan visitor, old-format NIC (9 digits + V), paid', type: paidType, country: ['sri lan', 'Sri Lanka'], mobile: slNumber(), idType: 'nic', idNumber: oldNic() },
      { id: 'R1d', desc: 'foreign visitor from India (+91), passport', type: paidType, country: ['india', 'India'], mobile: '9' + rnd(9), idType: 'passport', idNumber: 'J' + rnd(7) },
      { id: 'R1e', desc: 'foreign visitor from Australia (+61), passport', type: paidType, country: ['austra', 'Australia'], mobile: '4' + rnd(8), idType: 'passport', idNumber: 'N' + rnd(7) },
      ...(buyerType ? [{ id: 'R1f', desc: `buyer type "${buyerType}" (UK passport)`, type: buyerType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), idType: 'passport', idNumber: 'B' + rnd(8) }] : []),
    ];
    const done = [];
    for (const m of matrix) {
      if (!on('matrix') || (MATRIX_IDS && !MATRIX_IDS.includes(m.id))) continue;
      m.email = `qa-${stamp}-${m.id.toLowerCase()}@example.test`;
      const r = await journey(browser, m);
      done.push({ m, r });
      check(m.id, `${m.desc}: reaches a pass`, r.stage === 'paid', r.stage + (r.error ? ' ' + r.error : ''), 'QA', 'high');
      check(m.id + '-api', `${m.desc}: no failed API calls`, r.w.failed.length === 0, r.w.failed.join(', '), 'QA', 'medium');
      check(m.id + '-js', `${m.desc}: no script errors`, r.w.errors.length === 0, r.w.errors.join(' | '), 'QA', 'medium');
      if (r.stage === 'paid') {
        check(m.id + '-pass', `${m.desc}: pass shows the buyer's name`, /QA\s+Buyer/i.test(r.text), '', 'QA', 'medium');
        const row = sql(`SELECT TOP 1 v.MobileNumber + '|' + ISNULL(CAST(i.TotalAmount AS varchar(20)),'') + '|' + ISNULL(v.Email,'') FROM Visitor v LEFT JOIN Invoice i ON i.VisitorId=v.Id WHERE v.Email='${m.email}' ORDER BY i.CreatedOn DESC`);
        note(m.id + '-db', `${m.desc}: stored mobile | amount | email`, row);
        check(m.id + '-e164', `${m.desc}: mobile saved in international format`, /^\+\d{8,15}\|/.test(row), row, 'QA', 'medium');
      }
      await H.shotTo(r.page, 'r1-' + m.id); await r.ctx.close();
    }

    // ---------- 2. returning / duplicate buyers ----------
    let base = done.find((d) => d.m.id === 'R1a' && d.r.stage === 'paid');
    if (!base && on('returning') && process.env.BASE_EMAIL) {
      const row = sql(`SELECT TOP 1 v.PassportNumber + '|' + v.MobileNumber FROM Visitor v WHERE v.Email='${process.env.BASE_EMAIL}'`).split('|');
      if (row[0]) base = { m: { type: paidType, country: ['united k', 'United Kingdom'], mobile: row[1].replace('+44', ''), email: process.env.BASE_EMAIL, idType: 'passport', idNumber: row[0] }, r: { stage: 'paid' } };
    }
    if (base && on('returning')) {
      const b = base.m;
      // same ID + same mobile (as if they come back and register again for the same event)
      let r = await journey(browser, { ...b, email: b.email, stopAt: 'pay-attempt' });
      check('R2a', 'returning buyer (same ID and mobile) already registered: told so, not sent to the payment gateway', r.stage !== 'went-to-gateway' && /already registered/i.test(r.toast + ' ' + r.inlineMsg + ' ' + r.text), `${r.stage} | ${r.toast}`, 'QA', 'high');
      await H.shotTo(r.page, 'r2a'); await r.ctx.close();
      // same passport, DIFFERENT mobile (someone using another person's ID)
      r = await journey(browser, { ...b, mobile: ukNumber(), email: `qa-${stamp}-r2b@example.test`, stopAt: 'pay-attempt' });
      check('R2b', 'same ID with a different mobile is refused (cannot attach to someone else\'s ID)', r.stage !== 'went-to-gateway' && /different mobile|help desk/i.test(r.toast + ' ' + r.inlineMsg + ' ' + r.text), `${r.stage} | ${r.toast}`, 'Security', 'high');
      await H.shotTo(r.page, 'r2b'); await r.ctx.close();
      // same mobile, different ID: a second person on the same phone
      r = await journey(browser, { ...b, idNumber: 'Z' + rnd(8), email: `qa-${stamp}-r2c@example.test`, stopAt: 'pay-attempt' });
      note('R2c', 'same mobile, new passport number (family member sharing a phone)', `${r.stage} | ${r.toast}`, 'UX');
      await H.shotTo(r.page, 'r2c'); await r.ctx.close();
      // same email, other person
      r = await journey(browser, { ...b, mobile: ukNumber(), idNumber: 'Y' + rnd(8), stopAt: 'pay-attempt' });
      note('R2d', 'same email, different person and mobile', `${r.stage} | ${r.toast}`, 'UX');
      await r.ctx.close();
      // existing ID typed in different case / with spaces
      r = await journey(browser, { ...b, mobile: ukNumber(), idNumber: b.idNumber.toLowerCase(), email: `qa-${stamp}-r2e@example.test`, stopAt: 'pay-attempt' });
      check('R2e', 'existing passport typed in lower case is still recognised as the same person (a different mobile is refused)', r.stage !== 'went-to-gateway' && /different mobile|already registered|help desk/i.test(r.toast + ' ' + r.inlineMsg + ' ' + r.text), `${r.stage} | ${r.toast}`, 'Security', 'high');
      await r.ctx.close();
    } else if (on('returning')) note('R2', 'returning-buyer scenarios skipped: base registration did not complete', '', 'QA', 'medium');

    if (on('fuzz')) {
    // ---------- 3. details-form fuzzing (nothing is sent: all values are refused before OTP) ----------
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true })).newPage();
    const w = H.watch(page);
    await toDetails(page, paidType);
    const sendBtn = page.getByRole('button', { name: 'Send code' });
    const state = async () => ({ otp: await page.locator('input[formcontrolname=otp]').count(), errs: (await page.locator('.app-field__error').allInnerTexts()).join(' | '), toast: (await page.locator('#toast-container').innerText().catch(() => '')).trim() });
    const tryContact = async (label, d, expectBlocked) => {
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { });
      if (!(await page.locator('facets-registration-details-form').count())) await toDetails(page, paidType);
      await fillDetails(page, { country: ['united k', 'United Kingdom'], first: 'QA', last: 'Buyer', mobile: ukNumber(), email: 'x@example.test', ...d });
      await sendBtn.click().catch(() => { }); await page.waitForTimeout(1200);
      const s = await state(); const sent = s.otp > 0;
      check('R3 ' + label, expectBlocked ? 'refused (no code sent)' : 'accepted', expectBlocked ? !sent : sent, s.errs || s.toast, expectBlocked ? 'QA' : 'QA', 'medium');
      return s;
    };
    for (const [l, d] of [
      ['email missing @', { email: 'plainaddress' }], ['email no domain', { email: 'a@' }], ['email double dots', { email: 'a..b@example.test' }],
      ['email spaces', { email: 'a b@example.test' }], ['email 400 chars', { email: 'a'.repeat(400) + '@example.test' }], ['email script', { email: '<script>@example.test' }],
      ['mobile letters', { mobile: 'abcdefghij' }], ['mobile 3 digits', { mobile: '123' }], ['mobile 30 digits', { mobile: '1'.repeat(30) }], ['mobile symbols', { mobile: '+-()#*' }],
      ['first name empty', { first: '' }], ['last name empty', { last: '' }], ['first name only spaces', { first: '   ' }],
    ]) await tryContact(l, d, true);
    // these should be accepted by the form (names with unicode / apostrophes / hyphens)
    const nameCases = [['Sinhala name', { first: 'සුනිල්', last: 'පෙරේරා' }], ['Tamil name', { first: 'சுரேஷ்', last: 'குமார்' }], ['apostrophe/hyphen', { first: "D'Souza", last: 'Smith-Jones' }], ['accents', { first: 'Zoë', last: 'Müller' }]];
    for (const [l, d] of nameCases) {
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { }); if (!(await page.locator('facets-registration-details-form').count())) await toDetails(page, paidType);
      await fillDetails(page, { country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-${stamp}-n${rnd(3)}@example.test`, ...d });
      await sendBtn.click(); await page.waitForTimeout(1300);
      const s = await state(); check('R3 name ' + l, 'accepted (real names must work)', s.otp > 0 || /code sent/i.test(s.toast || ''), s.errs || s.toast, 'UX', 'medium');
    }
    // hostile text in names: must either be refused or be stored/displayed harmlessly
    for (const [l, d] of [['script tag name', { first: '<script>alert(1)</script>', last: 'X' }], ['sql name', { first: "Robert'); DROP TABLE Visitor;--", last: 'X' }], ['html img name', { first: '<img src=x onerror=alert(1)>', last: 'X' }], ['500 char name', { first: 'A'.repeat(500), last: 'X' }]]) {
      await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => { }); if (!(await page.locator('facets-registration-details-form').count())) await toDetails(page, paidType);
      await fillDetails(page, { country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-${stamp}-h${rnd(3)}@example.test`, ...d });
      let dialog = false; page.once('dialog', (dg) => { dialog = true; dg.dismiss(); });
      // a name the form refuses leaves the Send code button disabled: that counts as refused
      await sendBtn.click({ timeout: 4000 }).catch(() => { }); await page.waitForTimeout(1500);
      const s = await state();
      check('R3 hostile ' + l, 'no script executed', !dialog, '', 'Security', 'critical');
      note('R3 hostile ' + l, 'form response', s.otp > 0 ? 'ACCEPTED' : 'refused: ' + (s.errs || s.toast), 'Security');
    }

    }
    if (on('otp')) {
    // ---------- 4. OTP abuse ----------
    {
      const m = ukNumber(); const e = `qa-${stamp}-otp@example.test`;
      const r = await journey(browser, { type: paidType, country: ['united k', 'United Kingdom'], mobile: m, email: e, stopAt: 'otp' });
      check('R4a', 'a code is generated in the database (6 digits)', /^\d{6}$/.test(r.code || ''), r.code ? 'ok' : 'none', 'QA', 'high');
      const p = r.page; let locked = false, attempts = 0;
      for (let i = 0; i < 8 && !locked; i++) {
        await p.fill('input[formcontrolname=otp]', String(100000 + i * 7919).slice(0, 6) === r.code ? '123123' : String(100000 + i * 7919).slice(0, 6));
        await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(900); attempts++;
        const t = await p.locator('body').innerText(); if (/too many|locked|request a new/i.test(t)) locked = true;
      }
      check('R4b', 'wrong codes are limited (lock-out within 8 guesses)', locked, `${attempts} guesses`, 'Security', 'high');
      await p.fill('input[formcontrolname=otp]', r.code); await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForTimeout(1500);
      check('R4c', 'the right code is refused after the lock-out', !(await p.locator('facets-identity-upload-step').count()), '', 'Security', 'high');
      // empty / short / letters
      for (const bad of ['', '12345', 'abcdef', '1234567', '<b>']) { await p.fill('input[formcontrolname=otp]', bad); await p.getByRole('button', { name: 'Continue' }).click().catch(() => { }); await p.waitForTimeout(500); check('R4d', `OTP "${bad}" does not pass`, !(await p.locator('facets-identity-upload-step').count()), '', 'QA', 'high'); }
      await r.ctx.close();
      // send-code flooding
      const r2 = await journey(browser, { type: paidType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-${stamp}-flood@example.test`, stopAt: 'otp' });
      let throttled = false, sends = 1;
      for (let i = 0; i < 8 && !throttled; i++) {
        const resend = r2.page.getByRole('button', { name: /resend|send code|send again/i }).first();
        if (!(await resend.count()) || (await resend.isDisabled())) { note('R4e', 'resend control is disabled/absent after the first send (cooldown)', '', 'Security'); throttled = true; break; }
        await resend.click(); await r2.page.waitForTimeout(700); sends++;
        if (/too many|wait a few minutes/i.test(await r2.page.locator('body').innerText())) throttled = true;
      }
      check('R4e', 'repeat code requests are throttled', throttled, `${sends} sends`, 'Security', 'high');
      await r2.ctx.close();
    }

    }
    if (on('nav')) {
    // ---------- 5. navigation edge cases ----------
    {
      const m = ukNumber();
      const r = await journey(browser, { type: paidType, country: ['united k', 'United Kingdom'], mobile: m, email: `qa-${stamp}-nav@example.test`, stopAt: 'identity' });
      const p = r.page;
      await p.goBack().catch(() => { }); await p.waitForTimeout(1200);
      check('R5a', 'browser Back from identity returns to the previous step (not a blank page)', (await p.locator('body').innerText()).trim().length > 50, p.url(), 'UX', 'medium');
      await p.goForward().catch(() => { }); await p.waitForTimeout(800);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
      const body = (await p.locator('body').innerText());
      check('R5b', 'refreshing mid-journey does not break the page', body.trim().length > 50 && !/error|cannot|undefined/i.test(body.slice(0, 400)), body.slice(0, 120), 'QA', 'medium');
      note('R5b', 'where a refresh mid-journey lands', p.url() + ' | ' + body.slice(0, 100).replace(/\s+/g, ' '), 'UX');
      for (const u of ['/registration/payment-success', '/fake-gateway', '/register/pass', '/registration/pass-link']) {
        const pg = await r.ctx.newPage(); const resp = await pg.goto(BASE + u, { waitUntil: 'domcontentloaded' }).catch(() => null); await pg.waitForTimeout(1800);
        const t = (await pg.locator('body').innerText().catch(() => '')).trim();
        check('R5c', `direct URL ${u} without a purchase does not show someone's pass`, !/Entry Pass|Download/i.test(t) || /not found|invalid|expired/i.test(t), `${resp?.status()} ${t.slice(0, 80).replace(/\s+/g, ' ')}`, 'Security', 'high');
        await pg.close();
      }
      await r.ctx.close();
    }
    // double-click on Pay must not create two payments
    {
      const r = await journey(browser, { type: paidType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-${stamp}-dbl@example.test`, idType: 'passport', idNumber: 'D' + rnd(8), stopAt: 'summary' });
      if (r.stage === 'summary') {
        const pay = r.page.getByRole('button', { name: /^Pay\s+LKR/ });
        if (await pay.count()) {
          await Promise.all([pay.dblclick().catch(() => { }), r.page.waitForTimeout(100)]); await r.page.waitForTimeout(6000);
          const inv = sql(`SELECT COUNT(*) FROM Invoice i JOIN Visitor v ON v.Id=i.VisitorId WHERE v.Email='qa-${stamp}-dbl@example.test'`);
          check('R5d', 'double-clicking Pay creates one invoice', inv === '1', 'invoices=' + inv, 'QA', 'high');
        } else note('R5d', 'no Pay button (complimentary)', '', 'QA');
      }
      await r.ctx.close();
    }
    // payment declined: no pass, can retry
    {
      const r = await journey(browser, { type: paidType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-${stamp}-dec@example.test`, idType: 'passport', idNumber: 'E' + rnd(8), decline: true });
      check('R5e', 'declined payment: no pass is issued', !/Download|Entry Pass/i.test(r.text || ''), r.stage, 'QA', 'high');
      check('R5e2', 'declined payment: the buyer is told what to do next within 20 seconds', /try again|declined|failed|unsuccessful|retry|not completed/i.test(r.text || '') && r.confirmSeconds <= 20, `after ${r.confirmSeconds}s: ` + (r.text || '').replace(/\s+/g, ' ').slice(0, 140), 'UX', 'medium');
      await H.shotTo(r.page, 'r5e'); await r.ctx.close();
    }
    }
  } catch (e) { check('R-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
