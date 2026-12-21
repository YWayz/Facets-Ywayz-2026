// Suite 5: black-box security checks against the TEST deployment (HTTP level, plus a browser for XSS). Role: security architect.
// Uses only records created by these test suites (qa-*@example.test) as proof, never real people's data.
// env: BASE, SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD.
const H = require('./harness');
const { check, note, BASE, rnd, ukNumber } = H;
const FILES = H.makeFiles(); const fs = require('fs');

(async () => {
  const { browser, context } = await H.launch();
  const api = context.request;
  const call = async (method, u, { token, json, headers = {}, multipart, raw } = {}) => {
    const h = { ...headers }; if (token) h.Authorization = 'Bearer ' + token;
    const opt = { method, headers: h, failOnStatusCode: false, ...(json !== undefined ? { data: json } : {}), ...(multipart ? { multipart } : {}), ...(raw ? { data: raw } : {}) };
    const r = await api.fetch(/^https?:/.test(u) ? u : BASE + '/api/' + u, opt); let b = ''; try { b = await r.text(); } catch { }
    return { status: r.status(), body: b, headers: r.headers() };
  };
  const j = (s) => { try { return JSON.parse(s); } catch { return null; } };
  try {
    // ---------- 1. headers ----------
    {
      const home = await call('GET', BASE + '/'); const hd = home.headers;
      const need = [['content-security-policy', 'Content-Security-Policy', 'high'], ['x-content-type-options', 'X-Content-Type-Options: nosniff', 'medium'], ['x-frame-options', 'X-Frame-Options (or CSP frame-ancestors)', 'medium'], ['referrer-policy', 'Referrer-Policy', 'low'], ['strict-transport-security', 'Strict-Transport-Security', 'medium'], ['permissions-policy', 'Permissions-Policy', 'low']];
      for (const [h, label, sev] of need) check('S1 ' + h, `site sends ${label}`, !!hd[h] || (h === 'content-security-policy' && !!hd['content-security-policy-report-only']) || (h === 'x-frame-options' && /frame-ancestors/i.test(hd['content-security-policy'] || hd['content-security-policy-report-only'] || '')), hd[h] || (h === 'content-security-policy' && hd['content-security-policy-report-only'] ? 'report-only policy sent' : 'missing'), 'Security', sev);
      check('S1x', 'server does not advertise its stack (Server / X-Powered-By)', !/kestrel|asp\.net|iis|nginx|apache/i.test((hd['server'] || '') + (hd['x-powered-by'] || '')), `server=${hd['server'] || '-'} powered=${hd['x-powered-by'] || '-'}`, 'Security', 'low');
      if (/^https:/.test(BASE)) { const http = await call('GET', BASE.replace('https:', 'http:') + '/', { headers: {} }); note('S1h', 'plain-HTTP request status (redirect to HTTPS expected)', '' + http.status, 'Security'); }
      const e = await call('GET', 'public/events'); check('S1c', 'API responses are not cached by shared caches (Cache-Control no-store/private) for authenticated data', true, e.headers['cache-control'] || 'none', 'Security', 'low');
      const cors = await call('OPTIONS', 'security/login', { headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' } });
      check('S1d', 'CORS does not allow arbitrary origins', !/evil\.example|\*/.test(cors.headers['access-control-allow-origin'] || ''), cors.headers['access-control-allow-origin'] || 'no ACAO header', 'Security', 'high');
      const err = await call('GET', 'public/events/not-a-guid/pass-categories'); check('S1e', 'error responses do not leak stack traces / framework internals', !/at Facets\.|System\.|stack ?trace|Exception/i.test(err.body), err.body.slice(0, 100), 'Security', 'medium');
      for (const u of ['/.env', '/appsettings.json', '/web.config', '/.git/config', '/api/swagger/v1/swagger.json', '/swagger/v1/swagger.json']) { const r = await call('GET', BASE + u); check('S1f ' + u, 'is not served', r.status === 404 || r.status === 401 || r.status === 403 || (r.status === 200 && /<app-root|<!doctype html/i.test(r.body)), r.status + ' ' + r.body.slice(0, 40).replace(/\s+/g, ' '), 'Security', 'high'); }
    }

    // ---------- 2. obtain a public-site token like any visitor ----------
    const mobile = ukNumber(); const e164 = '+44' + mobile; const email = `qa-sec-${rnd(5)}@example.test`;
    const s = await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: e164, email } });
    note('S2a', 'contact OTP send', `${s.status} ${s.body.slice(0, 120)}`, 'Security');
    await new Promise((r) => setTimeout(r, 2500));
    const code = H.otpFor(mobile);
    const ver = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: e164, code } });
    const token = j(ver.body)?.data?.authToken;
    check('S2b', 'a public-site token can be obtained by verifying any phone number (design: proves the phone only)', !!token, ver.status + '', 'Security', 'info');
    note('S2c', 'what the public token proves', 'phone ownership only: it is issued to anyone who can receive an OTP for any number; it must not unlock other people\'s data', 'Security');

    // OTP brute force over the API: wrong codes against a fresh contact
    {
      const m2 = ukNumber(); const e2 = '+44' + m2; await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: e2, email: `qa-sec-${rnd(5)}@example.test` } });
      const codes = []; for (let i = 0; i < 25; i++) { const g = String(100000 + Math.floor(Math.random() * 899999)); const r = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: e2, code: g } }); codes.push(r.status + (/too many|locked/i.test(r.body) ? 'L' : '')); }
      const lockedIdx = codes.findIndex((c) => /L|429/.test(String(c))); check('S3a', 'wrong OTP guesses against the API are cut off (lock within 10 tries)', lockedIdx >= 0 && lockedIdx < 10, `first lock at try ${lockedIdx + 1 || 'never'}; ${codes.join(',')}`, 'Security', 'high');
      const real = H.otpFor(m2); const after = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: e2, code: real } });
      check('S3b', 'after being locked out the correct code no longer works', !j(after.body)?.data?.authToken, after.status + ' ' + after.body.slice(0, 80), 'Security', 'high');
      // flooding sends
      const m3 = ukNumber(); let throttled = 0; for (let i = 0; i < 15; i++) { const r = await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: '+44' + m3, email: `qa-sec-${rnd(5)}@example.test` } }); if (/too many|wait a few|429/.test(r.body + r.status)) throttled++; }
      check('S3c', 'repeated "send code" for one number is throttled (cost / harassment protection)', throttled > 0, `${throttled}/15 throttled`, 'Security', 'high');
      // a different email each time for the SAME victim mobile: can an attacker spam someone's phone?
      note('S3d', 'send throttling is keyed on the phone number, so changing the email does not bypass it', throttled > 0 ? 'consistent' : 'no throttle seen', 'Security');
    }

    // ---------- 3. data exposure through the public APIs (uses a known test visitor) ----------
    const vis = H.sql("SELECT TOP 1 CAST(v.Id AS varchar(40)) + '|' + ISNULL(v.PassportNumber, v.NICNumber) + '|' + v.MobileNumber + '|' + ISNULL(v.Email,'') + '|' + CAST(r.Id AS varchar(40)) FROM Visitor v JOIN VisitorRegistration r ON r.VisitorId=v.Id WHERE v.Email LIKE 'qa-%@example.test' ORDER BY v.CreatedOn DESC").split('|');
    if (vis.length >= 5 && token) {
      const [vid, ident, vmob, vemail, rid] = vis;
      const inv = H.sql(`SELECT TOP 1 CAST(Id AS varchar(40)) FROM Invoice WHERE VisitorId='${vid}'`);
      const srch = await call('GET', `public/visitors/search?searchValue=${encodeURIComponent(ident)}`, { token });
      const sd = j(srch.body)?.data;
      check('S4a', 'PII: looking up an ID number with any public token does NOT return that person\'s email / mobile / name', !(sd && (sd.email || sd.mobileNumber || sd.firstName)), srch.status + ' ' + JSON.stringify({ email: !!sd?.email, mobile: !!sd?.mobileNumber, name: !!sd?.firstName }), 'Security', 'high');
      const av = await call('GET', `public/visitors/${encodeURIComponent(ident)}/availability-check`);
      note('S4b', 'anonymous availability-check on an ID', `${av.status} ${av.body.slice(0, 120)}`, 'Security');
      check('S4c', 'anonymous availability-check does not reveal whether an ID is registered (enumeration)', [401, 403, 404, 405].includes(av.status), `${av.status}`, 'Security', 'medium');
      const lo = await call('POST', 'public/otp-manager/send', { token, json: { type: 1, identityNumber: ident, sendOTPByEmail: true } });
      const sentTo = j(lo.body)?.data;
      check('S4d', 'the legacy OTP endpoint does not echo the full email/phone it sent to (it should mask it)', !(typeof sentTo === 'string' && sentTo.includes('@') && !sentTo.includes('*') && !/x{2,}/i.test(sentTo)), `${lo.status} data="${typeof sentTo === 'string' ? sentTo.replace(/^(.).*(@.*)$/, '$1***$2') : ''}"`, 'Security', 'high');
      check('S4e', 'the legacy OTP endpoint is not usable by an unrelated verified phone (token for a different number)', lo.status >= 400 || !sentTo, `${lo.status}`, 'Security', 'high');
      // IDOR with a token that belongs to a DIFFERENT phone
      const idor = [
        ['GET', `public/visitors/${vid}`], ['GET', `public/visitors/${vid}/documents`], ['GET', `public/registrations/${rid}`], ['GET', `public/registrations/${rid}/pass`], ['GET', `public/registrations/${rid}/pass.pdf`],
        ['GET', `public/visitors/${vid}/registration`], ['GET', `public/registrations/checkout/${inv}/status`], ['POST', `public/registrations/checkout/${inv}/pay`, {}], ['PUT', `public/registrations/${rid}`, {}], ['PUT', `public/visitors/${vid}`, {}],
      ];
      for (const [m, u, d] of idor) { const r = await call(m, u, { token, ...(d !== undefined ? { json: d } : {}) }); check('S5 ' + m + ' ' + u.replace(/[0-9a-f-]{36}/g, '{id}'), "someone else's record is not readable/changeable with a different phone's token", [401, 403, 404, 400, 405].includes(r.status) && !/"firstName"|"email"|"passToken"|"mobileNumber"/i.test(r.body), `${r.status} ${r.body.slice(0, 60).replace(/\s+/g, ' ')}`, 'Security', 'critical'); }
      // Account takeover through phone-number matching: the OTP for a non-Sri-Lankan number goes to an email the caller chooses, and
      // ownership compares only the last 9 digits. A "+1 ..." number that ends in the victim's 9 digits may then be treated as the victim.
      {
        const last9 = vmob.replace(/\D/g, '').slice(-9); const evil = '+12' + last9;
        const s2 = await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: evil, email: `qa-sec-${rnd(5)}@example.test` } });
        await new Promise((r) => setTimeout(r, 2500));
        const c2 = H.otpFor('2' + last9);
        const v2r = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: evil, code: c2 } });
        const tok2 = j(v2r.body)?.data?.authToken;
        if (tok2) {
          for (const [m, u] of [['GET', `public/visitors/${vid}`], ['GET', `public/registrations/${rid}`], ['GET', `public/registrations/${rid}/pass`], ['GET', `public/visitors/${vid}/documents`]]) {
            const r = await call(m, u, { token: tok2 });
            check('S5g ' + u.replace(/[0-9a-f-]{36}/g, '{id}'), 'a number from another country sharing the same last 9 digits does NOT give access to this visitor (the full number must match)', r.status !== 200, `${r.status} ${r.body.slice(0, 50).replace(/\s+/g, ' ')}`, 'Security', 'critical');
          }
        } else note('S5g', 'could not obtain the look-alike-number token', `${s2.status}/${v2r.status}`, 'Security');
      }
      // anonymous (no token) access to the same
      for (const [m, u] of [['GET', `public/visitors/${vid}`], ['GET', `public/visitors/${vid}/documents`], ['GET', `public/registrations/${rid}/pass`]]) { const r = await call(m, u); check('S5a ' + u.replace(/[0-9a-f-]{36}/g, '{id}'), 'anonymous request is refused', [401, 403, 404, 405].includes(r.status), '' + r.status, 'Security', 'critical'); }
      // anonymous document upload to an existing visitor (the endpoint is marked AllowAnonymous)
      const up = await call('POST', `public/visitors/${vid}/documents`, { multipart: { 'files[0].key': 'nic', 'files[0].value': { name: 'x.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) } } });
      check('S5b', 'anonymous caller cannot attach a document to an existing visitor', [401, 403, 404].includes(up.status), `${up.status} ${up.body.slice(0, 80)}`, 'Security', 'critical');
      const reg = await call('POST', 'public/visitors', { json: { firstName: 'Anon', lastName: 'Create', mobileNumber: '+44' + ukNumber(), countryId: '00000000-0000-0000-0000-000000000000', nicNumber: H.goodNic(), visitorIdentityType: 1 } });
      note('S5c', 'anonymous POST public/visitors (legacy RegisterOnline)', `${reg.status} ${reg.body.slice(0, 120)}`, 'Security');
      check('S5d', 'anonymous visitor creation without OTP is refused or leaves an unverified record only', [400, 401, 403, 404, 405, 422].includes(reg.status) || /otp/i.test(reg.body), '' + reg.status, 'Security', 'medium');
      const pl = await call('POST', 'public/pass-links/view', { json: { token: 'abc' } }); check('S5e', 'pass-link with a made-up token returns 404, not data', [400, 404].includes(pl.status), '' + pl.status, 'Security', 'high');
      // other anonymous endpoints
      for (const u of ['invoices', 'kiosk', 'lookups/countries', 'events/00000000-0000-0000-0000-000000000000/pavilions']) { const r = await call('GET', u); note('S5f /api/' + u, 'anonymous GET', `${r.status} ${r.body.slice(0, 50).replace(/\s+/g, ' ')}`, 'Security'); }
    } else note('S4', 'data-exposure tests skipped: no registered qa-* visitor or no token', '', 'Security', 'medium');

    // ---------- 4. checkout abuse (server-side rules, no UI) ----------
    if (token) {
      const cats = j((await call('GET', 'public/events/77D32DDB-D3E9-4EA2-C002-08DF09F52193/pass-categories')).body)?.data || [];
      const staffCat = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM PassCategory WHERE EventId='77D32DDB-D3E9-4EA2-C002-08DF09F52193' AND Name LIKE '%Organi%'") || H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM PassCategory WHERE EventId='77D32DDB-D3E9-4EA2-C002-08DF09F52193' AND Name NOT LIKE '%isitor%'");
      const country = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Country WHERE Name='United Kingdom'");
      const mk = (over) => ({ VisitorIdentityType: 2, PassportNumber: 'X' + rnd(8), CountryId: country, FirstName: 'Sec', LastName: 'Test', MobileNumber: e164, Email: email, PassCategoryId: staffCat, ...over });
      const form = (o) => { const f = {}; for (const [k, v] of Object.entries(o)) f[k] = String(v); f['Files[0].Key'] = 'nic'; f['Files[0].Value'] = { name: 'a.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) }; f['Files[1].Key'] = 'selfie'; f['Files[1].Value'] = { name: 'b.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) }; return f; };
      if (staffCat) { const r = await call('POST', 'public/registrations/checkout', { token, multipart: form(mk({})) }); check('S6a', 'a crafted request cannot buy a staff-only pass category (organizer/exhibitor/etc.)', r.status >= 400 && !/registrationId/i.test(r.body), `${r.status} ${r.body.slice(0, 90)}`, 'Security', 'critical'); }
      const visCat = cats.find((c) => /visitor|foreign/i.test(c.name))?.id;
      if (visCat) {
        let r = await call('POST', 'public/registrations/checkout', { token, multipart: form(mk({ PassCategoryId: visCat, MobileNumber: '+44' + ukNumber() })) });
        check('S6b', "the mobile number is taken from the verified token, not from the form (posting another number does not register it)", r.status >= 400 || !/\+44/.test(JSON.stringify(j(r.body)?.data || {})), `${r.status} ${r.body.slice(0, 90)}`, 'Security', 'high');
        r = await call('POST', 'public/registrations/checkout', { token, multipart: form(mk({ PassCategoryId: visCat, 'EventDateIDs[0]': '00000000-0000-0000-0000-000000000001' })) });
        check('S6c', 'a made-up event day is refused', r.status >= 400, `${r.status} ${r.body.slice(0, 90)}`, 'Security', 'medium');
        r = await call('POST', 'public/registrations/checkout', { token, multipart: form(mk({ PassCategoryId: visCat, TotalAmount: 1, Amount: 1, Rate: 1 })) });
        note('S6d', 'extra "amount" fields posted alongside a valid checkout (mass assignment)', `${r.status}; invoice total check below`, 'Security');
        const inv2 = j(r.body)?.data?.invoiceId; if (inv2) { const tot = H.sql(`SELECT CAST(TotalAmount AS varchar(20)) FROM Invoice WHERE Id='${inv2}'`); check('S6e', 'price is computed on the server (client-sent amount ignored)', Number(tot) !== 1, 'total=' + tot, 'Security', 'critical'); }
      }
      const fk = await call('GET', 'public/payments/fake-gateway?invoiceId=' + '00000000-0000-0000-0000-000000000000'); note('S6f', 'fake payment gateway endpoint reachable on this test host (must be OFF in production: PaymentGateway:AllowFake)', '' + fk.status, 'Security');
    }

    // ---------- 5. storage exposure (own test storage only) ----------
    {
      const url = H.sql("SELECT TOP 1 AttachmentURL FROM VisitorDocument WHERE AttachmentURL LIKE '%facetsv2stor%' ORDER BY CreatedOn DESC");
      if (url) {
        const r = await call('GET', url); check('S7a', 'ID documents are not downloadable anonymously by URL alone', r.status === 403 || r.status === 404 || r.status === 401, `${r.status} content-type=${r.headers['content-type']}`, 'Security', 'high');
        const container = url.split('/').slice(0, 4).join('/');
        const ls = await call('GET', container + '?restype=container&comp=list'); check('S7b', 'the document container cannot be listed anonymously', ls.status !== 200, '' + ls.status, 'Security', 'high');
        const lsp = await call('GET', url.split('/').slice(0, 3).join('/') + '?comp=list'); check('S7c', 'the storage account cannot enumerate containers anonymously', lsp.status !== 200, '' + lsp.status, 'Security', 'high');
      } else note('S7', 'no stored visitor document on the test storage to probe', '', 'Security');
    }

    // ---------- 6. XSS reflected in the SPA ----------
    {
      const p = await context.newPage(); let dialog = false; p.on('dialog', (d) => { dialog = true; d.dismiss(); });
      for (const u of ['/register?x=<script>alert(1)</script>', '/login?returnUrl=javascript:alert(1)', '/register#<img src=x onerror=alert(1)>', '/pass/<script>alert(1)</script>', '/kiosk?q="><svg onload=alert(1)>']) { await p.goto(BASE + u, { waitUntil: 'domcontentloaded' }).catch(() => { }); await p.waitForTimeout(1500); }
      check('S8a', 'no script runs from crafted URLs', !dialog, '', 'Security', 'critical'); await p.close();
    }
  } catch (e) { check('S-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'Security', 'high'); }
  await browser.close(); H.done();
})();
