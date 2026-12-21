// Suite 9: counter (on-site staff) registration through to a pass, and the gate entry/exit scan.
//  A. A staff member registers a brand-new local visitor at the counter in the admin UI: counter, NIC check, profile, photo,
//     attachments, pass type and dates, cash payment, success. The result is read back from the database and the API.
//  B. The gate: a signed pass token is scanned through api/gate/scan and through the Entry/Exit Scan screen. Covers a valid pass
//     (today is temporarily set as an event day on the TEST database and put back afterwards), a duplicate entry, an exit, a
//     tampered token, an empty token, a user without the permission, and the recent-scans and counts views.
// env: BASE (test host), SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD. Writes data to the TEST database. Send no real SMS: stop the
// function app first (see the README).
const H = require('./harness');
const { check, note, BASE, rnd, goodNic } = H;
const FILES = H.makeFiles();
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';
const COUNTRY_SL = '480EDA47-363A-4D97-A90D-5992392442E9';
const VISITOR_CAT = process.env.VISITOR_CAT || '702822B5-A1D7-4064-CA2B-08DF09F521F3';
const FIRST_DATE = 'D87AB621-A77C-4AC8-D805-08DF09F521CC';   // the event's first day: moved to today for the "valid scan" checks

(async () => {
  const { browser } = await H.launch({ viewport: { width: 1440, height: 950 } });
  const ctx = browser.contexts()[0]; const p = await ctx.newPage(); const w = H.watch(p);
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const go = async (u, wait = 1800) => { await p.goto(BASE + u, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => { }); await p.waitForTimeout(wait); };
  const toastText = async () => (await p.locator('#toast-container, .toast-container').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const api = async (method, path, { token, json, form } = {}) => {
    const headers = { 'x-facets-event-id': EVENT }; if (token) headers.Authorization = 'Bearer ' + token;
    const r = await ctx.request.fetch(BASE + '/api/' + path, { method, headers, data: json, multipart: form, failOnStatusCode: false });
    let j = null; try { j = await r.json(); } catch { }
    return { status: r.status(), json: j };
  };
  let originalDate = null;
  try {
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    check('C0', 'admin login works', lg.ok, lg.url, 'QA', 'critical');
    await p.waitForTimeout(1500);

    // ================= A. counter registration in the admin UI =================
    try {
    const nic = goodNic(); const mobile = '077' + rnd(7); const email = `qa.counter.${rnd(6)}@example.test`;
    const first = 'Counter' + rnd(3); const last = 'Visitor' + rnd(3);
    await go('/admin/visitor/register', 2000);
    const box = p.locator('input[formcontrolname=counter]');
    note('C1', (await box.count()) > 0 ? 'the register screen asked for a registration counter' : 'the user already has a counter assigned, so the counter step was skipped', '', 'QA');
    if (await box.count()) {
      await box.click(); await p.waitForTimeout(600); await p.locator('mat-option').first().click(); await p.waitForTimeout(500);
      await p.getByRole('button', { name: /^next$/i }).click(); await p.waitForTimeout(2500);
    }
    await p.fill('input[name=search]', nic); await p.getByRole('button', { name: 'Verify' }).click(); await p.waitForTimeout(3000);
    const profileOpen = await p.locator('input[formcontrolname=firstName]').count();
    check('C2', 'a new NIC opens the profile form', profileOpen > 0, await toastText(), 'QA', 'high');
    if (profileOpen) {
      await p.fill('input[formcontrolname=firstName]', first); await p.fill('input[formcontrolname=lastName]', last);
      const ctry = p.locator('input[formcontrolname=countryId]'); await ctry.fill('Sri Lanka'); await p.waitForTimeout(700);
      await p.locator('mat-option', { hasText: 'Sri Lanka' }).first().click().catch(() => { }); await p.waitForTimeout(400);
      await p.fill('input[formcontrolname=mobileNumber]', mobile); await p.fill('input[formcontrolname=email]', email);
      await p.fill('input[formcontrolname=companyName]', 'QA Counter Co');
      await p.locator('input#file-input').first().setInputFiles(FILES.png).catch(() => { }); await p.waitForTimeout(1500);
      await H.shotTo(p, 'c-profile');
      await p.getByRole('button', { name: /^next$/i }).click(); await p.waitForTimeout(3000);
      note('C3', 'after Next on the profile', (await toastText()) || (await body()).slice(0, 160), 'QA');

      // Attachments step
      const onAtt = (await p.locator('input#file-input-nic').count()) > 0;
      check('C3', 'the Attachments step opens after a valid profile', onAtt, await toastText(), 'QA', 'high');
      if (onAtt) {
        await p.locator('input#file-input-nic').setInputFiles(FILES.png); await p.waitForTimeout(1200);
        check('C4', 'an uploaded ID picture is listed on the attachments step', (await p.locator('.card_item img.img').count()) > 0, '', 'QA', 'medium');
        await H.shotTo(p, 'c-attachments');
        await p.getByRole('button', { name: /^next$/i }).click(); await p.waitForTimeout(3000);
      }

      // Pass step
      const onPass = (await p.locator('mat-select[formcontrolname=passCategoryId]').count()) > 0;
      check('C5', 'the Pass step opens', onPass, await toastText(), 'QA', 'high');
      if (onPass) {
        await p.locator('mat-select[formcontrolname=passCategoryId]').click(); await p.waitForTimeout(500);
        await p.locator('mat-option', { hasText: /^\s*Visitor\s*$/ }).first().click().catch(async () => { await p.locator('mat-option').first().click(); });
        await p.waitForTimeout(1500);
        const dates = p.locator('.sw__tile').filter({ hasNotText: 'All' });
        const dn = await dates.count(); note('C5', 'event day cards offered', '' + dn, 'QA');
        if (dn) { await dates.first().click(); await p.waitForTimeout(1200); }
        const rateText = await body();
        check('C6', 'the chosen day shows a price (LKR 3,000)', /LKR\s*3,?000/.test(rateText), (rateText.match(/LKR\s*[\d,.]+/g) || []).slice(0, 4).join(' '), 'QA', 'high');
        await H.shotTo(p, 'c-pass');
        await p.getByRole('button', { name: /proceed to (payment|pavilion)|^next$/i }).click(); await p.waitForTimeout(3000);
      }

      // Payment step (cash)
      let onPay = (await p.getByText(/Total amount to pay/i).count()) > 0 || (await p.getByText(/free\. No payment/i).count()) > 0;
      if (!onPay && (await p.locator('facets-visitor-registration-pavilion').count())) { await p.getByRole('button', { name: /proceed to payment|^next$/i }).click(); await p.waitForTimeout(2500); onPay = (await p.getByText(/Total amount to pay/i).count()) > 0; }
      check('C7', 'the Payment step shows the amount to pay', onPay, (await body()).slice(0, 120), 'QA', 'high');
      if (onPay) {
        const cash = p.locator('input[type=radio][value=cash]'); if (await cash.count()) await cash.check().catch(() => { });
        await H.shotTo(p, 'c-payment');
        await p.getByRole('button', { name: /confirm payment|complete registration|^next$/i }).click(); await p.waitForTimeout(4000);
      }
      await p.getByText(/Registration complete|Congratulations|registration has been successful/i).first().waitFor({ timeout: 20000 }).catch(() => { });
      const ok = /Registration complete|Congratulations|registration has been successful/i.test(await body());
      check('C8', 'the success screen confirms the registration', ok, (await toastText()) || (await body()).slice(0, 140), 'QA', 'critical');
      await H.shotTo(p, 'c-success');
      if (ok) {
        const row = H.sql(`SELECT TOP 1 CAST(v.Id AS varchar(40)) + '|' + CAST(r.Id AS varchar(40)) FROM Visitor v JOIN VisitorRegistration r ON r.VisitorId=v.Id WHERE v.NICNumber='${nic}' ORDER BY r.CreatedOn DESC`).trim();
        check('C9', 'the visitor and the registration are stored', row.includes('|'), row, 'QA', 'high');
        const inv = H.sql(`SELECT TOP 1 CAST(i.Id AS varchar(40)) + '|' + CAST(i.TotalAmount AS varchar(20)) + '|' + CAST(i.PaymentStatus AS varchar(10)) FROM Invoice i WHERE i.VisitorRegistrationId='${(row.split('|')[1] || '').trim()}'`).trim();
        note('C9', 'invoice (id|total|status)', inv, 'QA');
        const att = H.sql(`SELECT COUNT(*) FROM VisitorDocument d JOIN Visitor v ON v.Id=d.VisitorId WHERE v.NICNumber='${nic}'`).trim();
        check('C10', 'the ID picture is stored against the visitor', Number(att) >= 1, att, 'QA', 'medium');
        // signed (private) file link for the profile picture
        const vid = row.split('|')[0];
        const tok = (await api('POST', 'security/authenticate', { json: { email: process.env.QA_ADMIN_USER, password: process.env.QA_ADMIN_PASSWORD } })).json?.data?.bearerToken;
        if (tok && vid) { const d = await api('GET', `visitors/${vid}/documents`, { token: tok }); const u = (d.json?.data ?? []).map((x) => x.uri)[0] || '';
          check('C11', 'staff document links are signed (private storage)', /[?&]sig=/.test(u), u.split('?')[0].slice(-30), 'Security', 'high'); }
      }
    }
    if (w.errors.length) check('C12', 'no script errors during the counter journey', false, w.errors.join(' | '), 'QA', 'medium');
    else check('C12', 'no script errors during the counter journey', true);

    } catch (e) { check('C-ERR', 'the counter journey ran to the end', false, e.message.slice(0, 200), 'QA', 'high'); await H.shotTo(p, 'c-error'); }

    // ================= B. the gate =================
    // A signed pass token from a paid online registration (the same token the QR on the pass carries).
    const newPass = async (lastName) => {
      const m2 = '077' + rnd(7); const mail2 = `qa.gate.${rnd(6)}@example.test`;
      await api('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: m2, email: mail2 } });
      const ver = await api('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: m2, code: H.otpFor(m2.replace(/\D/g, '').slice(-9)) } });
      const visTok = ver.json?.data?.authToken;
      const form = { VisitorIdentityType: 'NIC', NICNumber: goodNic(), CountryId: COUNTRY_SL, FirstName: 'Gate', LastName: lastName, MobileNumber: m2, Email: mail2, PassCategoryId: VISITOR_CAT,
        'Files[0].Key': 'ProfileImage', 'Files[0].Value': { name: 's.png', mimeType: 'image/png', buffer: require('fs').readFileSync(FILES.png) },
        'Files[1].Key': 'NIC', 'Files[1].Value': { name: 'i.png', mimeType: 'image/png', buffer: require('fs').readFileSync(FILES.png) } };
      const co = await api('POST', 'public/registrations/checkout', { token: visTok, form });
      await api('POST', 'public/payments/gateway-callback', { json: { invoiceId: co.json?.data?.invoiceId, gatewayReference: 'GATE-' + Date.now(), success: true } });
      const pass = await api('GET', `public/registrations/${co.json?.data?.registrationId}/pass`, { token: visTok });
      return { co, pass, token: pass.json?.data?.passToken };
    };
    const { co, pass, token: passToken } = await newPass('Tester');
    check('G1', 'set-up: the paid registration has a signed pass token', !!passToken, `${pass.status}`, 'QA', 'high');

    const adminTok = (await H.loginRetry((m, pth, o) => api(m, pth, { json: o?.json }), process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD)).json?.data?.bearerToken;
    const scan = (token, direction = 'In', gateName = 'QA Gate', tok = adminTok) => api('POST', 'gate/scan', { token: tok, json: { token, direction, gateName } });
    const res = (r) => JSON.stringify(r.json?.data ?? r.json?.errors ?? {}).slice(0, 220);

    // not an event day yet (the event is in January): a real pass is logged as not valid today
    const early = await scan(passToken);
    check('G2', 'a real pass scanned on a day that is not an event day is refused with a clear result and a 200', early.status === 200 && /NotValidToday|not valid today/i.test(res(early)), `${early.status} ${res(early)}`, 'QA', 'high');
    const tampered = await scan(passToken.slice(0, -6) + 'AAAAAA');
    check('G3', 'a tampered token is refused (invalid result, no crash)', tampered.status === 200 && !/"result":"?Valid/i.test(res(tampered)) && /Invalid|Tamper|Fail|NotFound/i.test(res(tampered)), `${tampered.status} ${res(tampered)}`, 'Security', 'high');
    const none = await scan('');
    check('G4', 'an empty token gets a clear 400', none.status === 400, `${none.status}`, 'QA', 'medium');
    const noGate = await api('POST', 'gate/scan', { token: adminTok, json: { token: passToken, direction: 'In', gateName: '' } });
    check('G5', 'a missing gate name gets a clear 400', noGate.status === 400, `${noGate.status}`, 'QA', 'medium');
    const anon = await api('POST', 'gate/scan', { json: { token: passToken, direction: 'In', gateName: 'x' } });
    check('G6', 'scanning without signing in is refused (401)', anon.status === 401, `${anon.status}`, 'Security', 'critical');
    const lim = H.createStaffUser('qa.gatelimited', ['event.view'], { eventId: EVENT });
    const limTok = (await H.loginRetry((m, pth, o) => api(m, pth, { json: o?.json }), lim.username, lim.password)).json?.data?.bearerToken;
    const forb = await scan(passToken, 'In', 'QA Gate', limTok);
    check('G7', 'a staff user without the pass-verification permission cannot scan (403)', forb.status === 403, `${forb.status}`, 'Security', 'high');

    // make today an event day on the TEST database, then put it back
    originalDate = H.sql(`SELECT CONVERT(varchar(33), [Date], 126) FROM EventDate WHERE Id='${FIRST_DATE}'`).trim();
    H.sql(`UPDATE EventDate SET [Date] = CAST(CONVERT(varchar(10), SYSUTCDATETIME(), 23) + 'T13:17:52' AS datetimeoffset) WHERE Id='${FIRST_DATE}'`);
    const gateName = 'QA Gate ' + rnd(3);
    const inc = (g) => api('GET', `gate/counts?gate=${encodeURIComponent(g)}`, { token: adminTok });
    const c0 = (await inc(gateName)).json?.data;
    const first1 = await scan(passToken, 'In', gateName);
    check('G8', 'a valid pass scanned on an event day is accepted and shows the visitor', first1.status === 200 && /"result":"?Valid/i.test(res(first1)) && /Gate/.test(first1.json?.data?.visitorName || ''), `${first1.status} ${res(first1)}`, 'QA', 'critical');
    const dup = await scan(passToken, 'In', gateName);
    check('G9', 'scanning the same pass In again warns (duplicate entry) but does not block', dup.status === 200 && /DuplicateEntry/i.test(res(dup)), `${dup.status} ${res(dup)}`, 'QA', 'high');
    const out1 = await scan(passToken, 'Out', gateName);
    check('G10', 'scanning Out after an entry is accepted', out1.status === 200 && /"result":"?Valid/i.test(res(out1)), `${out1.status} ${res(out1)}`, 'QA', 'high');
    const out2 = await scan(passToken, 'Out', gateName);
    check('G11', 'scanning Out a second time is still accepted (the gate only warns when there was no entry that day)', out2.status === 200 && out2.json?.data?.isSuccessfulScan === true, `${out2.status} ${res(out2)}`, 'QA', 'medium');
    const other = await newPass('Exiter');
    const exitFirst = await scan(other.token, 'Out', gateName);
    check('G11b', 'scanning Out for a pass with no entry today warns (exit without entry) but does not block', exitFirst.status === 200 && /ExitWithoutEntry/i.test(res(exitFirst)) && exitFirst.json?.data?.isSuccessfulScan === true, `${exitFirst.status} ${res(exitFirst)}`, 'QA', 'high');
    const c1 = (await inc(gateName)).json?.data;
    check('G12', 'the gate counts moved with the scans', c1 && (c1.inCount ?? 0) > (c0?.inCount ?? 0) && (c1.outCount ?? 0) > (c0?.outCount ?? 0), `${JSON.stringify(c0)} -> ${JSON.stringify(c1)}`, 'QA', 'medium');
    const rec = await api('GET', `gate/scans/recent?gate=${encodeURIComponent(gateName)}&take=10`, { token: adminTok });
    check('G13', 'the recent-scans list shows the scans, including the warnings', rec.status === 200 && (rec.json?.data ?? []).length >= 4, `${rec.status} ${(rec.json?.data ?? []).length} rows`, 'QA', 'medium');

    // the live "Pass Verification" screen uses PUT visitor-passes/verify-token (camera scan on the screen; checked here through the API)
    const vt = (token, tok = adminTok) => api('PUT', 'visitor-passes/verify-token', { token: tok, json: { token } });
    const vGood = await vt(passToken); const vBad = await vt(passToken.slice(0, -6) + 'AAAAAA'); const vAnon = await vt(passToken, null);
    check('G19', 'Pass Verification accepts a valid signed pass on an event day', vGood.status === 200 && /Valid/i.test(JSON.stringify(vGood.json?.data ?? {})), `${vGood.status} ${JSON.stringify(vGood.json?.data ?? vGood.json?.errors).slice(0, 160)}`, 'QA', 'high');
    check('G20', 'Pass Verification rejects a tampered pass', !/"status":"?Valid/i.test(JSON.stringify(vBad.json?.data ?? {})), `${vBad.status} ${JSON.stringify(vBad.json?.data ?? vBad.json?.errors).slice(0, 160)}`, 'Security', 'high');
    check('G21', 'Pass Verification refuses a caller who is not signed in', vAnon.status === 401, `${vAnon.status}`, 'Security', 'critical');

    // is the Entry / Exit Scan screen part of the live admin?
    await go('/admin/gate', 1500);
    check('G13b', 'the Gate Scan screen is reachable in the live admin at /admin/gate', !/page not found/i.test(await body()) && /Entry \/ Exit Scan/i.test(await body()), (await body()).slice(0, 80), 'QA', 'high');
    const menuHasGate = (await p.locator('a[href="/admin/gate"]').count()) > 0;
    check('G13c', 'the live admin menu has a Gate Scan item', menuHasGate, '', 'QA', 'high');

    // the Entry / Exit Scan screen (live admin, /admin/gate), driven like a handheld reader (types the token and presses Enter)
    const page2 = await ctx.newPage(); const w2 = H.watch(page2);
    await page2.goto(BASE + '/admin/gate', { waitUntil: 'networkidle' }); await page2.waitForTimeout(2000);
    check('G14', 'the Entry / Exit Scan screen opens for the signed-in user', /Entry \/ Exit Scan/i.test(await page2.locator('body').innerText()) && !/\/login/.test(page2.url()), page2.url(), 'QA', 'high');
    const gateInput = page2.locator('input[placeholder="Main Gate"]'); if (await gateInput.count()) await gateInput.fill(gateName);
    const wedge = page2.locator('input.gate__wedge'); await wedge.focus().catch(() => { });
    await wedge.fill(passToken).catch(() => { }); await wedge.press('Enter').catch(() => { }); await page2.waitForTimeout(2500);
    const gtext = (await page2.locator('body').innerText()).replace(/\s+/g, ' ');
    check('G15', 'the screen shows the visitor name and a result after a scan', /Gate\s+Tester/.test(gtext), gtext.slice(0, 220), 'QA', 'high');
    await H.shotTo(page2, 'g-gate-screen');
    await wedge.fill('not-a-real-token-' + rnd(6)).catch(() => { }); await wedge.press('Enter').catch(() => { }); await page2.waitForTimeout(2000);
    const bad = (await page2.locator('body').innerText()).replace(/\s+/g, ' ');
    check('G16', 'a bad token on the screen shows a failure card, not a blank page or an error dump', /invalid|not valid|failed|denied|unknown|tamper/i.test(bad) && !/exception|stack|at Facets\./i.test(bad), bad.slice(0, 200), 'QA', 'high');
    check('G16b', 'the entry / exit log lists the scans just made', /Entry \/ exit log/i.test(bad) && /Gate\s+Tester/.test(bad) && /(Entry|Exit)/.test(bad), bad.slice(0, 160), 'QA', 'high');
    check('G17', 'no script errors on the gate screen', w2.errors.length === 0, w2.errors.join(' | '), 'QA', 'medium');

    // the event day goes back to what it was
  } catch (e) { check('C-ERR', 'suite ran to the end', false, e.message.slice(0, 200), 'QA', 'high'); await H.shotTo(p, 'c-error'); }
  finally {
    if (originalDate) { try { H.sql(`UPDATE EventDate SET [Date] = CAST('${originalDate}' AS datetimeoffset) WHERE Id='${FIRST_DATE}'`); } catch (e) { console.log('FAILED TO RESTORE EventDate', e.message); } }
    const now = originalDate ? H.sql(`SELECT CONVERT(varchar(33), [Date], 126) FROM EventDate WHERE Id='${FIRST_DATE}'`).trim() : '';
    if (originalDate) check('G18', 'the event day was put back to its original date', now.startsWith(originalDate.slice(0, 19)), `${originalDate} -> ${now}`, 'QA', 'high');
    await browser.close(); H.done();
  }
})();
