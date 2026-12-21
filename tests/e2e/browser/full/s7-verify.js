// Suite 7: follow-up checks that settle the questions the first passes left open (throttling on the real endpoints, NUL byte logins,
// token lifetime, route guards, whitespace-only names, admin-side upload hardening, server-side price calculation).
// env: BASE, SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD.
const fs = require('fs');
const H = require('./harness');
const F = require('./flow');
const { check, note, BASE, rnd, ukNumber } = H;
const FILES = H.makeFiles();
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';

(async () => {
  const { browser, context } = await H.launch();
  const api = context.request;
  const call = async (method, u, { token, json, multipart, headers = {} } = {}) => {
    const h = { 'x-facets-event-id': EVENT, ...headers }; if (token) h.Authorization = 'Bearer ' + token;
    const r = await api.fetch(/^https?:/.test(u) ? u : BASE + '/api/' + u, { method, headers: h, failOnStatusCode: false, ...(json !== undefined ? { data: json } : {}), ...(multipart ? { multipart } : {}) });
    let b = ''; try { b = await r.text(); } catch { } return { status: r.status(), body: b, headers: r.headers() };
  };
  const j = (s) => { try { return JSON.parse(s); } catch { return null; } };
  try {
    const admin = { u: process.env.QA_ADMIN_USER, p: process.env.QA_ADMIN_PASSWORD };
    // ---------- login endpoint ----------
    const au = (email, password) => call('POST', 'security/authenticate', { json: { email, password } });
    const good = await H.loginRetry(call, admin.u, admin.p); const tok = j(good.body)?.data?.bearerToken;
    check('V1a', 'API login with the right credentials returns a token', good.status === 200 && typeof tok === 'string' && tok.split('.').length === 3, '' + good.status, 'QA', 'high');
    if (tok) {
      const pl = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); const hr = Math.round((pl.exp - Date.now() / 1000) / 3600 * 10) / 10;
      note('V1b', 'staff token: hours until expiry right after login', `${hr} h`, 'Security');
      check('V1c', 'staff token lifetime is 12 hours or less', hr <= 12, `${hr} h`, 'Security', 'medium');
      const hd = JSON.parse(Buffer.from(tok.split('.')[0], 'base64url').toString()); note('V1d', 'JWT header alg', hd.alg + ' (standard name is HS256; .NET writes the XML URI form, harmless but non-standard)', 'Security', 'low');
    }
    const codes = []; for (let i = 0; i < 40; i++) { const r = await au('ghost' + i + '@example.test', 'x'); codes.push(r.status); }
    const tally = codes.reduce((a, c) => (a[c] = (a[c] || 0) + 1, a), {}); note('V2a', '40 rapid wrong logins to /api/security/authenticate', JSON.stringify(tally), 'Security');
    check('V2b', 'rapid wrong logins from one client are throttled (429) or at least slowed', !!tally[429], JSON.stringify(tally), 'Security', 'medium');
    await new Promise((r) => setTimeout(r, 65000));   // let the per-address limit reset before the next sign-ins
    const nul = await au(admin.u + '\u0000', admin.p); check('V2c', 'a username with a trailing NUL byte is not accepted as the real user', nul.status !== 200, '' + nul.status, 'Security', 'high');
    const sp = await au('  ' + admin.u + '  ', admin.p); note('V2d', 'username padded with spaces', '' + sp.status, 'Security');
    const wrongPw = await au(admin.u, 'Wrong-Password-1!'); const noUser = await au('nobody.' + rnd(5), 'Wrong-Password-1!');
    note('V2e', 'messages: wrong password vs unknown user', `"${(j(wrongPw.body)?.errors?.[0]?.value || [wrongPw.body]).join(' ')}" vs "${(j(noUser.body)?.errors?.[0]?.value || [noUser.body]).join(' ')}"`, 'Security');
    check('V2f', 'wrong password and unknown user give identical error text (no account enumeration)', JSON.stringify(j(wrongPw.body)?.errors) === JSON.stringify(j(noUser.body)?.errors), `${wrongPw.status}/${noUser.status}`, 'Security', 'medium');
    const fp = await call('POST', 'security/forgot-password', { json: { email: 'nobody.' + rnd(5) + '@example.test' } }); const fp2 = await call('POST', 'security/forgot-password', { json: { email: admin.u } });
    note('V2g', 'forgot-password for unknown vs real address', `${fp.status} ${fp.body.slice(0, 60)} || ${fp2.status} ${fp2.body.slice(0, 60)}`, 'Security');
    check('V2h', 'forgot-password answers the same for known and unknown addresses', fp.status === fp2.status, `${fp.status} vs ${fp2.status}`, 'Security', 'low');

    // ---------- UI: external returnUrl, limited user and the route guards ----------
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const w = H.watch(p);
      await p.goto(BASE + '/login?returnUrl=https://evil.example/landing', { waitUntil: 'networkidle' });
      await p.locator('input').first().fill(admin.u); await p.locator('input[type=password]').fill(admin.p); await p.getByRole('button', { name: /^login$/i }).click(); await p.waitForTimeout(4500);
      check('V3a', 'after login the browser does not follow an external returnUrl', new URL(p.url()).host === new URL(BASE).host, p.url(), 'Security', 'medium');
      check('V3b', 'the dashboard loads without a failed API call for the QA admin', !w.failed.length, w.failed.join(','), 'QA', 'low');
      await ctx.close();
    }
    {
      const lim = H.createStaffUser('qa.limited', ['visitor.view'], { eventId: EVENT });
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const w = H.watch(p);
      await H.adminLogin(p, lim.username, lim.password);
      for (const [u, name] of [['/admin/report/visitor', 'reports'], ['/admin/team-member/create', 'team member create'], ['/admin/user-management', 'user management'], ['/admin/event', 'events'], ['/admin/team-member', 'team members']]) {
        w.failed.length = 0; await p.goto(BASE + u, { waitUntil: 'networkidle' }).catch(() => { }); await p.waitForTimeout(2000);
        const t = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
        const shown = new URL(p.url()).pathname === u && !/forbidden|not authori[sz]ed|access denied/i.test(t);
        check('V4 ' + name, 'a user without the permission is turned away at the URL (not shown the screen)', !shown, `${p.url().replace(BASE, '')}; calls refused: ${w.failed.join(',') || 'none'}`, 'Security', 'medium');
        await H.shotTo(p, 'v4-' + name.replace(/\W+/g, '-'));
      }
      await ctx.close();
    }

    // ---------- contact OTP flooding on the public site ----------
    {
      const m = '+44' + ukNumber(); const out = [];
      for (let i = 0; i < 12; i++) { const r = await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: m, email: `qa-v7-${rnd(5)}@example.test` } }); out.push(r.status + ':' + (j(r.body)?.errors?.[0]?.value?.[0] || (j(r.body)?.success ? 'ok' : r.body.slice(0, 30)))); }
      const stopped = out.findIndex((x) => !/:ok$/.test(x));
      note('V5a', 'responses to 12 contact-code requests for one number', out.join(' | '), 'Security');
      check('V5b', 'requesting codes for one number is capped (cost and harassment protection)', stopped > 0 && stopped <= 6, stopped < 0 ? 'never capped' : `capped at request ${stopped + 1}`, 'Security', 'high');
      const cnt = H.sql(`SELECT COUNT(*) FROM OTPQueue WHERE SentTo LIKE '%${m.slice(3)}%' OR IdentityNumber LIKE '%${m.slice(3)}'`); note('V5c', 'codes stored (and therefore messages queued) for that number', cnt, 'Security');
      const legacy = await call('POST', 'public/otp-manager/send', { json: { type: 1, identityNumber: 'NOSUCH' + rnd(6), sendOTPByEmail: true } });
      note('V5d', 'legacy OTP send for an unknown ID (anonymous)', `${legacy.status} ${legacy.body.slice(0, 80)}`, 'Security');
    }

    // ---------- whitespace-only and empty names (fresh page each) ----------
    for (const [label, d] of [['first name only spaces', { first: '   ', last: 'Buyer' }], ['last name empty', { first: 'QA', last: '' }], ['last name only spaces', { first: 'QA', last: '   ' }], ['first name 1 character', { first: 'Q', last: 'Buyer' }], ['name with digits only', { first: '12345', last: '67890' }]]) {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage();
      await F.toDetails(p, 'Local and Foreign'); await F.fillDetails(p, { country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa-v7-${rnd(5)}@example.test`, ...d });
      await p.getByRole('button', { name: 'Send code' }).click({ timeout: 4000 }).catch(() => { }); await p.waitForTimeout(2000);   // a refused name leaves the button disabled
      const sent = (await p.locator('input[formcontrolname=otp]').count()) > 0; const msg = (await p.locator('.app-field__error').allInnerTexts()).join(' | ');
      const strict = /spaces|empty|1 character/.test(label);
      check('V6 ' + label, 'refused before a code is sent', !sent, `${sent ? 'CODE SENT' : 'blocked'} ${msg}`, 'QA', label === 'name with digits only' ? 'low' : 'medium');
      await ctx.close();
    }

    // ---------- admin-side upload hardening (API, with a real staff token) ----------
    if (tok) {
      const tm = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM TeamMember WHERE IsDeleted=0 AND Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC") || H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM TeamMember WHERE IsDeleted=0 ORDER BY CreatedOn DESC");
      const vtm = [['exe renamed .png', 'program.png', 'image/png', FILES.exeAsPng, false], ['text renamed .png', 'notes.png', 'image/png', FILES.txtAsPng, false], ['SVG with script (honest)', 'evil.svg', 'image/svg+xml', FILES.svgScript, false], ['HTML as .jpg', 'page.jpg', 'image/jpeg', FILES.htmlAsJpg, false], ['9 MB', 'big.png', 'image/png', FILES.pngBig, false], ['polyglot png+script', 'poly.png', 'image/png', FILES.polyglot, 'clean'], ['valid png', 'ok.png', 'image/png', FILES.png, true]];
      const before = H.sql(`SELECT ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tm}'`);
      for (const [l, name, mime, file, expect] of vtm) {
        const r = await call('POST', `team-members/${tm}/profile-image`, { token: tok, multipart: { file: { name, mimeType: mime, buffer: fs.readFileSync(file) } } });
        const accepted = r.status >= 200 && r.status < 300;
        if (expect === true) check('V7 team photo ' + l, 'accepted (control)', accepted, `${r.status} ${r.body.slice(0, 80)}`, 'QA', 'medium');
        else check('V7 team photo ' + l, 'server refuses it', !accepted, `${r.status} ${r.body.slice(0, 90)}`, 'Security', /exe|svg|html/i.test(l) ? 'high' : 'medium');
        if (accepted) {
          const url = H.sql(`SELECT ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tm}'`); const g = await call('GET', url);
          note('V7s ' + l, 'stored photo as served', `${g.status} ${g.headers['content-type']} ${g.body.length} chars; ends ${url.slice(-14)}`, 'Security');
          if (expect === 'clean') check('V7c ' + l, 'the stored copy no longer contains the script', !/<script/i.test(g.body), '', 'Security', 'high');
        }
      }
      H.sql(`UPDATE TeamMember SET ImageURL=${before ? `'${before}'` : 'NULL'} WHERE Id='${tm}'`);
      // visitor documents (staff endpoint)
      const vid = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Visitor WHERE Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC");
      for (const [l, name, mime, file, expect] of [['exe renamed .png', 'program.png', 'image/png', FILES.exeAsPng, false], ['SVG with script', 'evil.svg', 'image/svg+xml', FILES.svgScript, false], ['valid png', 'ok.png', 'image/png', FILES.png, true]]) {
        const r = await call('POST', `visitors/${vid}/documents`, { token: tok, multipart: { 'files[0].key': 'nic', 'files[0].value': { name, mimeType: mime, buffer: fs.readFileSync(file) } } });
        const accepted = r.status >= 200 && r.status < 300; if (expect) check('V8 visitor doc ' + l, 'accepted (control)', accepted, `${r.status}`, 'QA', 'medium'); else check('V8 visitor doc ' + l, 'server refuses it', !accepted, `${r.status} ${r.body.slice(0, 80)}`, 'Security', 'high');
      }
    }

    // ---------- the server prices the pass itself ----------
    {
      const m = ukNumber(); const e164 = '+44' + m; await call('POST', 'public/otp-manager/contact/send', { json: { mobileNumber: e164, email: `qa-v7-${rnd(5)}@example.test` } }); await new Promise((r) => setTimeout(r, 2500));
      const ver = await call('POST', 'public/otp-manager/contact/verify', { json: { mobileNumber: e164, code: H.otpFor(m) } }); const pt = j(ver.body)?.data?.authToken;
      const cats = j((await call('GET', `public/events/${EVENT}/pass-categories`)).body)?.data || []; const visCat = cats.find((c) => /local and foreign|visitor/i.test(c.name))?.id;
      const country = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Country WHERE Name='United Kingdom'");
      if (pt && visCat) {
        const email = `qa-v7-${rnd(5)}@example.test`;
        const form = { VisitorIdentityType: '2', PassportNumber: 'PR' + rnd(7), CountryId: country, FirstName: 'Price', LastName: 'Check', MobileNumber: e164, Email: email, PassCategoryId: visCat, TotalAmount: '1', Amount: '1', Rate: '1', 'Files[0].Key': 'nic', 'Files[0].Value': { name: 'a.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) }, 'Files[1].Key': 'selfie', 'Files[1].Value': { name: 'b.png', mimeType: 'image/png', buffer: fs.readFileSync(FILES.png) } };
        const r = await call('POST', 'public/registrations/checkout', { token: pt, multipart: form });
        note('V9a', 'checkout with extra amount fields', `${r.status} ${r.body.slice(0, 200)}`, 'Security');
        const inv = j(r.body)?.data?.invoiceId;
        if (inv) { const tot = Number(H.sql(`SELECT CAST(TotalAmount AS varchar(20)) FROM Invoice WHERE Id='${inv}'`)); check('V9b', 'invoice total is calculated on the server (a client-sent amount of 1 is ignored)', tot > 1, 'total=' + tot, 'Security', 'critical'); }
        else check('V9b', 'checkout reached an invoice so the price check could run', false, `${r.status} ${r.body.slice(0, 120)}`, 'QA', 'low');
      }
    }
  } catch (e) { check('V-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
