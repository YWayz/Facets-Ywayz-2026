// Suite 12: pavilion sessions on the public registration form (the old online form had a pavilion step when the event had pavilions).
// Creates a test pavilion with two sessions on the v2 test database, then registers a visitor with a session, Pay at Event, and pays at the counter.
// env as for s2 (BASE, SQL_*, QA_ADMIN_*). The notification function app must be stopped.
const H = require('./harness');
const F = require('./flow');
const { check, note, BASE, rnd, goodNic, slNumber, sql } = H;
const FILES = H.makeFiles();
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';
const VISITOR_CAT = '702822B5-A1D7-4064-CA2B-08DF09F521F3';
const RATE = 1000;

(async () => {
  const { browser } = await H.launch(); const ctx = browser.contexts()[0]; const p = await ctx.newPage();
  let token = null; p.on('response', async (r) => { if (r.url().includes('security/authenticate') && r.ok()) { try { token = (await r.json())?.data?.bearerToken; } catch { } } });
  const api = async (method, path, json, auth = true) => {
    const headers = { 'x-facets-event-id': EVENT }; if (auth) headers.Authorization = 'Bearer ' + token;
    const r = await ctx.request.fetch(BASE + '/api/' + path, { method, headers, data: json, failOnStatusCode: false }); let j = null; try { j = await r.json(); } catch { } return { status: r.status(), json: j };
  };
  try {
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    await p.waitForTimeout(1500);
    check('V0', 'admin login works', lg.ok && !!token, JSON.stringify({ ok: lg.ok, url: lg.url, token: !!token }), 'QA', 'critical');

    // ---- set up a test pavilion: 2 sessions (days 1 and 2), rate 1,000 for the visitor pass ----
    const days = sql(`SELECT CAST(Id AS varchar(40)) FROM EventDate WHERE EventId='${EVENT}' ORDER BY [Date]`).split(/\s+/).filter(Boolean);
    sql(`UPDATE Pavilion SET Status='Inactive' WHERE Name LIKE 'QA Pavilion%'`);   // earlier runs' test pavilions are switched off
    const name = 'QA Pavilion ' + rnd(4);
    const cp = await api('POST', `events/${EVENT}/pavilions`, { name });
    const pid = cp.json?.data?.id; check('V1a', 'a test pavilion is created', !!pid, `${cp.status} ${JSON.stringify(cp.json).slice(0, 160)}`, 'QA', 'high');
    const gp = await api('GET', `events/${EVENT}/pavilions/${pid}`);
    const settings = gp.json?.data?.passCategoryPavilionSettings ?? [];
    const mine = settings.find((s) => String(s.passCategoryId).toUpperCase() === VISITOR_CAT);
    check('V1b', 'the pavilion has a rate row for the visitor pass', !!mine, `rows=${settings.length}`, 'QA', 'high');
    const rate = await api('PUT', `events/${EVENT}/pavilions/${pid}/pass-categories-pavilion-settings/rates`, { pavilionRates: [{ passCategoryPavilionSettingsId: mine?.id, pavilionRate: RATE, passCategoryId: VISITOR_CAT }] });
    check('V1c', 'the visitor-pass rate is set', rate.status < 300, `${rate.status} ${JSON.stringify(rate.json).slice(0, 120)}`, 'QA', 'high');
    const sessIds = [];
    for (let i = 0; i < 2; i++) {
      const dayRow = sql(`SELECT CONVERT(varchar(10),[Date],23) FROM EventDate WHERE Id='${days[i]}'`);
      const s = await api('POST', `events/${EVENT}/pavilions/${pid}/pavilion-sessions`, { eventDateId: days[i], startTime: `${dayRow}T04:30:00Z`, endTime: `${dayRow}T06:30:00Z`, allowedVisitorCount: 5 });
      sessIds.push(s.json?.data?.id); if (!s.json?.data?.id) note('V1d', `session ${i} not created`, `${s.status} ${JSON.stringify(s.json).slice(0, 200)}`, 'QA');
    }
    check('V1d', 'two sessions are created', sessIds.filter(Boolean).length === 2, sessIds.join(','), 'QA', 'high');

    // ---- the public API ----
    const opts = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/pavilions`, undefined, false);
    const mineOpt = (opts.json?.data ?? []).find((o) => o.name === name);
    check('V2a', 'the public pavilion list offers the pavilion with its sessions and the visitor rate', mineOpt && mineOpt.sessions.length === 2 && mineOpt.rate === RATE, JSON.stringify(opts.json).slice(0, 200), 'QA', 'high');
    const q0 = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote`, undefined, false);
    const base = q0.json?.data?.amount;
    const q1 = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote?pavilionSessions=${sessIds[0]}`, undefined, false);
    check('V2b', 'the quote adds the pavilion session rate to the pass price', q1.json?.data?.amount === base + RATE && q1.json?.data?.pavilionAmount === RATE, `base=${base} with=${q1.json?.data?.amount} pav=${q1.json?.data?.pavilionAmount}`, 'QA', 'high');
    const q2 = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote?pavilionSessions=00000000-0000-0000-0000-000000000001`, undefined, false);
    check('V2c', 'an unknown pavilion session is refused', q2.status === 400 || q2.json?.success === false, `${q2.status}`, 'Security', 'high');
    const q3 = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote?days=${days[2]}&pavilionSessions=${sessIds[0]}`, undefined, false);
    check('V2d', 'a session on a day that is not being registered is refused', q3.status === 400 || q3.json?.success === false, `${q3.status} ${JSON.stringify(q3.json).slice(0, 140)}`, 'Security', 'high');
    const q4 = await api('GET', `public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote?pavilionSessions=${sessIds[0]}&pavilionSessions=${sessIds[0]}`, undefined, false);
    check('V2e', 'the same session twice is refused', q4.status === 400 || q4.json?.success === false, `${q4.status}`, 'Security', 'medium');

    // ---- the form ----
    const nic = goodNic(); const mobile = slNumber(); const email = `qa.pavilion.${rnd(6)}@example.com`;
    const page = await ctx.newPage();
    await F.toDetails(page, /LKR/i);
    await F.fillDetails(page, { country: ['sri lan', 'Sri Lanka'], mobile, email });
    const code = await F.sendCode(page, mobile.replace(/^0/, ''));
    await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
    await F.identity(page, { selfie: FILES.png, doc: FILES.png, idType: 'nic', idNumber: nic });
    await page.getByRole('button', { name: /Generate My Pass/ }).click(); await page.waitForSelector('facets-payment-summary-card', { timeout: 30000 });
    await page.waitForTimeout(1500);
    const picker = page.locator('facets-pavilion-picker .pav');
    check('V3a', 'the pavilion section is shown on the payment step', (await picker.count()) === 1, '', 'QA', 'high');
    const txt = (await picker.innerText().catch(() => '')).replace(/\s+/g, ' ');
    check('V3b', 'it lists the pavilion, its rate and the sessions with seats left', txt.includes(name) && /1,000\.00 per session/.test(txt) && /5 seats left/.test(txt), txt.slice(0, 220), 'QA', 'high');
    await H.shotTo(page, 'v3-pavilion-picker');
    const boxes = page.locator('facets-pavilion-picker .pav__group', { hasText: name }).locator('input[type=checkbox]');
    check('V3c', 'one tick box per session (2 days registered)', (await boxes.count()) === 2, `count=${await boxes.count()}`, 'QA', 'medium');
    const before = (await page.locator('facets-payment-summary-card').innerText()).replace(/\s+/g, ' ');
    await boxes.nth(0).check(); await page.waitForTimeout(2000);
    const after = (await page.locator('facets-payment-summary-card').innerText()).replace(/\s+/g, ' ');
    const num = (t) => Number((t.match(/LKR\s*([\d,]+)/g) || []).map((x) => x.replace(/[^\d]/g, '')).pop());
    check('V3d', 'ticking a session raises the total by the pavilion rate', num(after) === num(before) + RATE, `before=${before.slice(-40)} after=${after.slice(-40)}`, 'QA', 'high');
    await F.tickConsent(page);
    await page.getByRole('button', { name: /Pay at event/i }).click();
    await page.waitForSelector('.reg-page__pay-later', { timeout: 40000 }).catch(() => { });
    const t = await page.locator('body').innerText();
    check('V4a', 'Pay at event with a pavilion session: registered, amount includes the pavilion', /You are registered/i.test(t) && new RegExp(String(num(after)).replace(/(\d)(?=(\d{3})+$)/g, '$1,')).test(t), t.replace(/\s+/g, ' ').slice(-240), 'QA', 'high');
    const reg = sql(`SELECT TOP 1 CAST(r.Id AS varchar(40)), CAST(r.VisitorId AS varchar(40)) FROM VisitorRegistration r JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic}'`).split('|');
    const sess = sql(`SELECT COUNT(*) FROM VisitorPavilionSessionAttendanceSchedule WHERE VisitorRegistrationId='${reg[0]}' AND PavilionSessionId='${sessIds[0]}' AND Cancelled=0`);
    check('V4b', 'the visitor is booked into the chosen session', sess === '1', `rows=${sess}`, 'QA', 'high');

    // ---- the counter takes the payment (pass + pavilion) ----
    let pay = null;
    for (const amount of [base + RATE, 4000, 6000, 7000, 10000]) {
      pay = await api('POST', 'payments', { registrationId: reg[0], visitorId: reg[1], amount, paymentMethod: 'Cash', rateType: 'PerDay' });
      note('V5', `counter payment with amount ${amount}`, `${pay.status} ${JSON.stringify(pay.json).slice(0, 120)}`, 'QA');
      if (pay.status < 300 || !/tally/i.test(JSON.stringify(pay.json))) break;
    }
    const inv = sql(`SELECT TOP 1 CAST(TotalAmount AS varchar(20)), CAST(PaymentStatus AS varchar(20)) FROM Invoice WHERE VisitorRegistrationId='${reg[0]}'`).split('|');
    check('V5a', 'the counter payment was accepted and the invoice includes the pavilion', pay.status < 300 && /paid/i.test(inv[1] || '') && Number(inv[0]) >= base + RATE, inv.join('|'), 'QA', 'high');
    await page.close();

    // ---- Pay now (online, fake gateway) with a pavilion session: the gateway amount, the pass and the booking ----
    const nic2 = goodNic(); const mobile2 = slNumber();
    const pg = await ctx.newPage();
    await F.toDetails(pg, /LKR/i);
    await F.fillDetails(pg, { country: ['sri lan', 'Sri Lanka'], mobile: mobile2, email: `qa.pavilion2.${rnd(6)}@example.com` });
    const code2 = await F.sendCode(pg, mobile2.replace(/^0/, ''));
    await pg.fill('input[formcontrolname=otp]', code2); await pg.getByRole('button', { name: 'Continue' }).click();
    await pg.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
    await F.identity(pg, { selfie: FILES.png, doc: FILES.png, idType: 'nic', idNumber: nic2 });
    await pg.getByRole('button', { name: /Generate My Pass/ }).click(); await pg.waitForSelector('facets-payment-summary-card', { timeout: 30000 });
    await pg.waitForTimeout(1500);
    await pg.locator('facets-pavilion-picker .pav__group', { hasText: name }).locator('input[type=checkbox]').nth(1).check(); await pg.waitForTimeout(2000);
    await F.tickConsent(pg);
    const payBtn = pg.getByRole('button', { name: /^Pay\s+LKR/ });
    check('V6a', 'the Pay button shows the total including the pavilion', /6,000/.test(await payBtn.innerText()), (await payBtn.innerText()).trim(), 'QA', 'high');
    // v2 now uses the REAL payment gateway (go-live settings), so no payment is made here: the checkout creates the invoice, and that is what is checked.
    await payBtn.click(); await pg.waitForTimeout(12000);
    const r2 = sql(`SELECT TOP 1 CAST(r.Id AS varchar(40)) FROM VisitorRegistration r JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic2}'`);
    const b2 = sql(`SELECT (SELECT COUNT(*) FROM VisitorPavilionSessionAttendanceSchedule WHERE VisitorRegistrationId='${r2}' AND PavilionSessionId='${sessIds[1]}' AND Cancelled=0), (SELECT TOP 1 CAST(TotalAmount AS varchar(20)) FROM Invoice WHERE VisitorRegistrationId='${r2}'), (SELECT TOP 1 CAST(PaymentStatus AS varchar(20)) FROM Invoice WHERE VisitorRegistrationId='${r2}')`).split('|');
    check('V6b', 'Pay now: the checkout books the session and creates an unpaid invoice for pass + pavilion (6,000)', b2[0] === '1' && Number(b2[1]) === 6000, b2.join('|'), 'QA', 'high');
    await pg.close();
  } catch (e) { check('V-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
