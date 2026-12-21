// Suite 8: crafted requests against the real API contract (same field names and headers the SPA uses), to see which rules the SERVER enforces.
// Roles: security architect, QA. env: BASE, SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD, EVENT_ID (optional).
const fs = require('fs');
const H = require('./harness');
const { check, note, BASE, rnd, ukNumber } = H;
const FILES = H.makeFiles();
const EVENT = process.env.EVENT_ID || '77D32DDB-D3E9-4EA2-C002-08DF09F52193';

(async () => {
  const { browser, context } = await H.launch();
  const api = context.request;
  const call = async (method, u, { token, json, multipart, headers = {} } = {}) => {
    const h = { 'x-facets-event-id': EVENT, ...headers }; if (token) h.Authorization = 'Bearer ' + token;
    const r = await api.fetch(/^https?:/.test(u) ? u : BASE + '/api/' + u, { method, headers: h, failOnStatusCode: false, timeout: 120000, ...(json !== undefined ? { data: json } : {}), ...(multipart ? { multipart } : {}) });
    let b = ''; try { b = await r.text(); } catch { } return { status: r.status(), body: b, headers: r.headers() };
  };
  const j = (s) => { try { return JSON.parse(s); } catch { return null; } };
  const err = (r) => (j(r.body)?.errors || []).map((e) => `${e.key}: ${(e.value || []).join(' ')}`).join(' ; ') || r.body.slice(0, 100);
  const publicToken = async (mobile10) => {
    const e164 = '+44' + mobile10; await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: e164, email: `qa-s8-${rnd(5)}@example.test` } });
    await new Promise((r) => setTimeout(r, 2500));
    const v = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: e164, code: H.otpFor(mobile10) } });
    return { token: j(v.body)?.data?.authToken, e164 };
  };
  const filesPart = (selfie = FILES.png, doc = FILES.png, idKey = 'OtherAttachment') => ({
    'Files[0].Key': 'ProfileImage', 'Files[0].Value': { name: 's.png', mimeType: 'image/png', buffer: fs.readFileSync(selfie) },
    'Files[1].Key': idKey, 'Files[1].Value': { name: 'd.png', mimeType: 'image/png', buffer: fs.readFileSync(doc) },
  });
  try {
    const cats = j((await call('GET', `public/events/${EVENT}/pass-categories`)).body)?.data || [];
    const visCat = cats.find((c) => /^visitor$/i.test(c.name.trim()))?.id || cats.find((c) => /visitor/i.test(c.name) && !/member|buyer/i.test(c.name))?.id; const memberCat = H.sql(`SELECT TOP 1 CAST(Id AS varchar(40)) FROM PassCategory WHERE EventId='${EVENT}' AND Name LIKE '%ember%' AND IsDeleted=0`).trim() || null;
    const staffCat = H.sql(`SELECT TOP 1 CAST(Id AS varchar(40)) FROM PassCategory WHERE EventId='${EVENT}' AND Name NOT LIKE '%isitor%' AND Name NOT LIKE '%oreign%' AND Name NOT LIKE '%ember%' AND IsDeleted=0`);
    const country = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Country WHERE Name='United Kingdom'");
    const days = H.sql(`SELECT CAST(Id AS varchar(40)) FROM EventDate WHERE EventId='${EVENT}' ORDER BY Date`).split('\n').filter(Boolean);
    note('P0', 'categories seen by the public / staff category used for abuse tests / event days', `${cats.map((c) => c.name).join(', ')} | staff=${staffCat ? 'found' : 'none'} | days=${days.length}`, 'QA');
    const form = (o, extra = {}) => ({ VisitorIdentityType: 'Passport', PassportNumber: 'S8' + rnd(7), CountryId: country, FirstName: 'Api', LastName: 'Check', MobileNumber: o.mobile, Email: `qa-s8-${rnd(5)}@example.test`, PassCategoryId: visCat, ...extra, ...filesPart() });

    // ---------- control: a legitimate checkout ----------
    const A = await publicToken(ukNumber());
    const ok = await call('POST', 'public/registrations/checkout', { token: A.token, multipart: form({ mobile: A.e164 }, { TotalAmount: '1', Amount: '1', Rate: '1', DiscountedRate: '1', PaidAmount: '1' }) });
    check('P1a', 'a legitimate checkout works through the API (control)', ok.status === 201, `${ok.status} ${ok.status === 201 ? '' : err(ok)}`, 'QA', 'high');
    const inv = j(ok.body)?.data?.invoiceId;
    if (inv) { const tot = Number(H.sql(`SELECT CAST(TotalAmount AS varchar(20)) FROM Invoice WHERE Id='${inv}'`)); check('P1b', 'the price is computed on the server (client-sent Amount=1 is ignored)', tot > 1, 'invoice total=' + tot, 'Security', 'critical'); }
    const dup = await call('POST', 'public/registrations/checkout', { token: A.token, multipart: form({ mobile: A.e164 }, { PassportNumber: j(ok.body) ? H.sql(`SELECT TOP 1 PassportNumber FROM Visitor WHERE MobileNumber='${A.e164}' ORDER BY CreatedOn DESC`) : 'X' }) });
    note('P1c', 'second checkout by the same phone for the same ID while the first is unpaid', `${dup.status} ${dup.status < 300 ? 'accepted (reuses the pending registration)' : err(dup)}`, 'QA');

    // ---------- crafted rules ----------
    if (staffCat) { const r = await call('POST', 'public/registrations/checkout', { token: (await publicToken(ukNumber())).token, multipart: form({ mobile: A.e164 }, { PassCategoryId: staffCat }) }); check('P2a', 'a staff-only pass category cannot be bought through the public API', r.status >= 400, `${r.status} ${err(r)}`, 'Security', 'critical'); }
    if (memberCat) { const T = await publicToken(ukNumber()); const r = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: form({ mobile: T.e164 }, { PassCategoryId: memberCat }) }); check('P2b', 'the Association Member pass is refused on the public checkout (it is not offered publicly)', r.status >= 400, `${r.status} ${err(r)}`, 'Security', 'high'); }
    { const T = await publicToken(ukNumber()); const r = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: form({ mobile: A.e164 }) });   // posting ANOTHER phone's number
      const stored = H.sql(`SELECT TOP 1 MobileNumber FROM Visitor WHERE Email='${'x'}' OR MobileNumber IN ('${A.e164}','${T.e164}') ORDER BY CreatedOn DESC`);
      check('P2c', 'a mobile number posted in the form that differs from the verified phone is refused or ignored', r.status >= 400 || stored === T.e164, `${r.status} stored=${stored} ${r.status < 300 ? '' : err(r)}`, 'Security', 'high'); }
    { const T = await publicToken(ukNumber()); const r = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: form({ mobile: T.e164 }, { 'EventDateIDs[0]': '00000000-0000-0000-0000-000000000001' }) }); check('P2d', 'a made-up event day is refused', r.status >= 400, `${r.status} ${err(r)}`, 'Security', 'medium'); }
    for (const [label, over, sev] of [['name of 5,000 characters', { FirstName: 'A'.repeat(5000) }, 'medium'], ['HTML in the first name', { FirstName: '<img src=x onerror=alert(1)>' }, 'medium'], ['NIC format with a passport type', { VisitorIdentityType: 'NIC', NICNumber: '123', PassportNumber: undefined }, 'medium'], ['email of 400 characters', { Email: 'a'.repeat(390) + '@example.test' }, 'low'], ['no email at all', { Email: undefined }, 'info']]) {
      const T = await publicToken(ukNumber()); const f = form({ mobile: T.e164 }, over); Object.keys(f).forEach((k) => f[k] === undefined && delete f[k]);
      const r = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: f });
      if (label === 'no email at all') note('P3 ' + label, 'server result', `${r.status} ${err(r)}`, 'QA'); else check('P3 ' + label, 'refused with a clear message (not accepted, not a 500)', r.status >= 400 && r.status < 500, `${r.status} ${err(r)}`, /name|NIC/.test(label) ? 'QA' : 'QA', sev);
    }
    // identity squatting: someone else's passport number with my own verified phone
    {
      const victim = H.sql("SELECT TOP 1 v.PassportNumber + '|' + v.MobileNumber FROM Visitor v WHERE v.Email LIKE 'qa-%@example.test' AND v.PassportNumber IS NOT NULL AND EXISTS (SELECT 1 FROM VisitorRegistration r WHERE r.VisitorId=v.Id) ORDER BY v.CreatedOn DESC").split('|');
      if (victim[0]) {
        const T = await publicToken(ukNumber());
        const r = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: form({ mobile: T.e164 }, { PassportNumber: victim[0] }) });
        check('P4a', "someone else's passport number cannot be registered with a different verified phone", r.status >= 400 && /different mobile|help desk|already/i.test(err(r)), `${r.status} ${err(r)}`, 'Security', 'high');
        const r2 = await call('POST', 'public/registrations/checkout', { token: T.token, multipart: form({ mobile: T.e164 }, { PassportNumber: victim[0].toLowerCase() }) });
        check('P4b', 'the same passport in lower case is treated as the same person', r2.status >= 400 && /different mobile|help desk|already/i.test(err(r2)), `${r2.status} ${err(r2)}`, 'Security', 'high');
      }
    }

    // ---------- admin-side upload hardening ----------
    const login = await H.loginRetry(call, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); const tok = j(login.body)?.data?.bearerToken;
    if (tok) {
      const tm = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM TeamMember WHERE IsDeleted=0 AND Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC") || H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM TeamMember WHERE IsDeleted=0 ORDER BY CreatedOn DESC");
      const before = H.sql(`SELECT ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tm}'`);
      for (const [l, name, mime, file, expect] of [['valid png (control)', 'ok.png', 'image/png', FILES.png, true], ['exe renamed .png', 'program.png', 'image/png', FILES.exeAsPng, false], ['text renamed .png', 'notes.png', 'image/png', FILES.txtAsPng, false], ['SVG with script', 'evil.svg', 'image/svg+xml', FILES.svgScript, false], ['HTML as .jpg', 'page.jpg', 'image/jpeg', FILES.htmlAsJpg, false], ['9 MB file', 'big.png', 'image/png', FILES.pngBig, false], ['png + script (polyglot)', 'poly.png', 'image/png', FILES.polyglot, 'clean']]) {
        const r = await call('POST', `team-members/${tm}/profile-image`, { token: tok, multipart: { file: { name, mimeType: mime, buffer: fs.readFileSync(file) } } });
        const accepted = r.status >= 200 && r.status < 300;
        if (expect === true) check('P5 team photo ' + l, 'accepted', accepted, `${r.status} ${accepted ? '' : err(r)}`, 'QA', 'medium');
        else if (expect === 'clean') { const url = H.sql(`SELECT ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tm}'`); const g = await call('GET', url, { headers: { 'x-facets-event-id': '' } }); check('P5 team photo ' + l, 'accepted but the stored copy has no script left', accepted && !/<script/i.test(g.body), `${r.status} stored ${g.body.length} chars`, 'Security', 'high'); }
        else check('P5 team photo ' + l, r.status === 500 ? 'refused cleanly (400), not a crash (500)' : 'refused', !accepted && r.status !== 500, `${r.status} ${err(r)}`, 'Security', /9 MB/.test(l) ? 'medium' : 'medium');
      }
      H.sql(`UPDATE TeamMember SET ImageURL=${before ? `'${before}'` : 'NULL'} WHERE Id='${tm}'`);
      const vid = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Visitor WHERE Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC");
      for (const [l, name, mime, file, expect] of [['valid png (control)', 'ok.png', 'image/png', FILES.png, true], ['exe renamed .png', 'program.png', 'image/png', FILES.exeAsPng, false], ['SVG with script', 'evil.svg', 'image/svg+xml', FILES.svgScript, false], ['PDF (advertised by the public form)', 'ok.pdf', 'application/pdf', FILES.pdf, 'pdf']]) {
        const r = await call('POST', `visitors/${vid}/documents`, { token: tok, multipart: { 'files[0].key': 'nic', 'files[0].value': { name, mimeType: mime, buffer: fs.readFileSync(file) } } });
        const accepted = r.status >= 200 && r.status < 300;
        if (expect === true) check('P6 visitor doc ' + l, 'accepted', accepted, `${r.status} ${accepted ? '' : err(r)}`, 'QA', 'medium');
        else if (expect === 'pdf') check('P6 visitor doc ' + l, 'a PDF is refused with a clear 400 message (the form no longer offers PDF)', !accepted && r.status === 400 && /JPG or PNG/i.test(r.body), `${r.status} ${err(r)}`, 'QA', 'medium');
        else check('P6 visitor doc ' + l, r.status === 500 ? 'refused cleanly, not a crash (500)' : 'refused', !accepted && r.status !== 500, `${r.status} ${err(r)}`, 'Security', 'high');
      }
      // a low-privilege staff user versus the same endpoints
      const lim = H.createStaffUser('qa.limited', ['visitor.view'], { eventId: EVENT });
      const none = H.createStaffUser('qa.novisitor', ['event.view'], { eventId: EVENT });
      const nt = j((await H.loginRetry(call, none.username, none.password)).body)?.data?.bearerToken;
      if (nt) for (const [u, what] of [[`visitors/${vid}/documents`, 'read visitor ID documents'], ['visitors/search?searchValue=1', 'search visitors'], [`visitors/${vid}`, 'read a visitor record'], ['attendancereport/visitor', 'read the attendance report']]) { const r = await call('GET', u, { token: nt }); check('P7n ' + what, 'a staff user with no visitor or report permission is refused', [401, 403].includes(r.status), '' + r.status, 'Security', 'high'); }
      const lt = j((await H.loginRetry(call, lim.username, lim.password)).body)?.data?.bearerToken;
      if (lt) for (const [m, u, d, what] of [['GET', 'security/users', undefined, 'list all staff users'], ['POST', 'team-members', {}, 'create a team member'], ['GET', `visitors/${vid}/documents`, undefined, "read a visitor's ID documents"], ['DELETE', `visitors/${vid}/documents/${'00000000-0000-0000-0000-000000000000'}`, undefined, "delete a visitor's ID document"], ['GET', 'attendancereport/visitor', undefined, 'download the attendance report'], ['GET', 'security/users/' + (j(login.body)?.data?.userId) + '/profile', undefined, "read another user's profile"]]) {
        const r = await call(m, u, { token: lt, ...(d !== undefined ? { json: d } : {}) });
        check('P7 ' + what, 'a staff user with only visitor.view is refused (403), except reading visitor documents which that permission allows', [401, 403, 404, 405].includes(r.status) || (/read a visitor's ID documents/.test(what) && r.status === 200), `${r.status} ${r.body.slice(0, 60).replace(/\s+/g, ' ')}`, 'Security', /ID documents|profile|users/.test(what) ? 'high' : 'medium');
      }
      // cross-event: a header for another event
      const other = H.sql(`SELECT TOP 1 CAST(Id AS varchar(40)) FROM Event WHERE Id<>'${EVENT}' ORDER BY CreatedOn DESC`);
      const lt2 = lt; if (other && lt2) { const r = await call('GET', `events/${other}/pass-categories`, { token: lt2, headers: { 'x-facets-event-id': other } }); check('P8', 'a user assigned only to one event cannot read another event by changing the header/route', [401, 403, 404].includes(r.status), `${r.status}`, 'Security', 'medium'); }
    }

    // ---------- decompression bomb on the anonymous document endpoint (last: it may stress the small test server) ----------
    {
      const vid = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Visitor WHERE Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC");
      const big = H.pngBytes(9000, 9000, [10, 20, 30]); note('P9a', 'size of the 9000x9000 test image on the wire', `${Math.round(big.length / 1024)} KB`, 'Security');
      const t0 = Date.now(); const r = await call('POST', `public/visitors/${vid}/documents`, { multipart: { 'files[0].key': 'nic', 'files[0].value': { name: 'bomb.png', mimeType: 'image/png', buffer: big } } });
      const secs = Math.round((Date.now() - t0) / 1000);
      check('P9b', 'a tiny file that decodes to 9000x9000 pixels is refused quickly (no memory / CPU exhaustion)', r.status >= 400 && r.status < 500 && secs < 20, `${r.status} after ${secs}s ${err(r)}`, 'Security', 'high');
      await new Promise((rr) => setTimeout(rr, 4000)); const health = await call('GET', BASE + '/', { headers: {} }); check('P9c', 'the site is still healthy after the oversized image', health.status === 200, '' + health.status, 'Security', 'high');
    }
  } catch (e) { check('P-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
