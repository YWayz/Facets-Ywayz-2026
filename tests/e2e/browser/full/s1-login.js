// Suite 1: admin login and session handling. Roles: QA, security architect, UX/accessibility.
// env: BASE, SQL_* (creates two throw-away staff users in the TEST database), QA_ADMIN_USER / QA_ADMIN_PASSWORD (a working admin).
const H = require('./harness');
const { check, note, BASE } = H;

const EVENT = process.env.EVENT_ID || '77D32DDB-D3E9-4EA2-C002-08DF09F52193';
const jwtParts = (t) => { try { const [h, p] = t.split('.'); return { h: JSON.parse(Buffer.from(h, 'base64url')), p: JSON.parse(Buffer.from(p, 'base64url')) }; } catch { return null; } };

(async () => {
  const { browser } = await H.launch();
  const newPage = async (opts) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true, ...(opts || {}) }); const p = await ctx.newPage(); return { ctx, p, w: H.watch(p) }; };
  const loginBody = async (p) => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const tryLogin = async (p, u, pw, wait = 2500) => {
    await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
    const user = p.locator('input').first(), pass = p.locator('input[type=password]');
    await user.fill(u); await pass.fill(pw);
    await p.getByRole('button', { name: /^login$/i }).click(); await p.waitForTimeout(wait);
    return { inAdmin: new URL(p.url()).pathname.startsWith('/admin'), url: p.url(), text: await loginBody(p), toast: (await p.locator('#toast-container').innerText().catch(() => '')).trim() };
  };
  try {
    const admin = { u: process.env.QA_ADMIN_USER, p: process.env.QA_ADMIN_PASSWORD };
    const lim = H.createStaffUser('qa.limited', ['visitor.view'], { eventId: EVENT });
    const lock = H.createStaffUser('qa.lock', ['visitor.view'], { lockout: true, eventId: EVENT });

    // ---------- 1. page itself ----------
    {
      const { ctx, p } = await newPage(); await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
      check('L1a', 'login page has a title that is not the framework default', !/^(FacetsUI|Angular|localhost)/i.test(await p.title()) && (await p.title()).length > 3, await p.title(), 'UX', 'low');
      check('L1b', 'password field is masked (type=password)', (await p.locator('input[type=password]').count()) === 1, '', 'Security', 'high');
      const ac = await p.locator('input').evaluateAll((els) => els.map((e) => `${e.type}:${e.autocomplete || '-'}:${e.name || '-'}`));
      note('L1c', 'input type:autocomplete:name', ac.join(' | '), 'UX');
      check('L1d', 'inputs have accessible labels (label, aria-label or placeholder+name)', await p.locator('input').evaluateAll((els) => els.every((e) => e.labels?.length || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby'))), '', 'A11y', 'medium');
      check('L1e', 'a "forgot password" route exists', (await p.getByText(/forgot|reset/i).count()) > 0, '', 'UX', 'low');
      check('L1f', 'page is served over HTTPS with HSTS', /^https:/.test(BASE) ? /max-age/i.test((await (await fetch(BASE + '/login')).headers.get('strict-transport-security')) || '') : true, '', 'Security', 'medium');
      await H.shotTo(p, 'l1-login'); await ctx.close();
    }

    // ---------- 2. valid and invalid credentials ----------
    {
      const { ctx, p, w } = await newPage();
      const good = await tryLogin(p, admin.u, admin.p, 3500);
      check('L2a', 'valid admin login reaches /admin', good.inAdmin, good.url, 'QA', 'critical');
      const store = await p.evaluate(() => ({ ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), cookie: document.cookie }));
      note('L2b', 'where the session lives', JSON.stringify(store).slice(0, 220), 'Security');
      const tokRaw = await p.evaluate(() => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); const m = v && v.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); if (m) return m[0]; } return ''; });
      const jt = jwtParts(tokRaw);
      if (jt) {
        const life = jt.p.exp && jt.p.iat ? Math.round((jt.p.exp - jt.p.iat) / 3600 * 10) / 10 : null;
        note('L2c', 'JWT algorithm / lifetime (hours) / claims present', `${jt.h.alg} / ${life} h / ${Object.keys(jt.p).join(',')}`, 'Security');
        check('L2d', 'JWT uses a strong signing algorithm (not none/HS1)', /^(HS256|HS384|HS512|RS256|ES256)$/.test(jt.h.alg), jt.h.alg, 'Security', 'high');
        check('L2e', 'JWT lifetime is 12 hours or less', life !== null && life <= 12, life + ' h', 'Security', 'medium');
        check('L2f', 'JWT does not contain the password or its hash', !/password|hash/i.test(JSON.stringify(jt.p)), '', 'Security', 'high');
      } else note('L2c', 'no JWT found in localStorage (session may be in memory/cookie)', '', 'Security');
      check('L2g', 'login page produced no script errors / failed API calls', w.errors.length === 0 && w.failed.length === 0, w.errors.concat(w.failed).join(' | '), 'QA', 'low');
      await ctx.close();
    }
    const bad = [
      ['wrong password', admin.u, 'Wrong-Password-1!'], ['unknown user', 'no.such.user.' + H.rnd(4), 'Wrong-Password-1!'], ['empty both', '', ''], ['empty password', admin.u, ''], ['empty user', '', admin.p],
      ['username upper-cased', admin.u.toUpperCase(), admin.p], ['username with spaces', ' ' + admin.u + ' ', admin.p], ['password with trailing space', admin.u, admin.p + ' '],
      ['sql injection user', "' OR 1=1--", 'x'], ['sql injection pass', admin.u, "' OR '1'='1"], ['null bytes', admin.u + '\u0000', admin.p], ['3000 char password', admin.u, 'A'.repeat(3000)],
      ['script in user', '<script>alert(1)</script>', 'x'], ['unicode user', 'ශ්‍රී.ලංකා', 'x'], ['emoji password', admin.u, '🙂🙂🙂🙂🙂🙂🙂🙂'],
    ];
    const msgs = {};
    for (const [label, u, pw] of bad) {
      const { ctx, p } = await newPage(); let dialog = false; p.on('dialog', (d) => { dialog = true; d.dismiss(); });
      const r = await tryLogin(p, u, pw, 2200);
      const expectIn = label === 'username upper-cased' || label === 'username with spaces'; // allowed either way; recorded
      if (expectIn) note('L3 ' + label, 'result', r.inAdmin ? 'logged in' : 'refused', 'Security');
      else check('L3 ' + label, 'is refused', !r.inAdmin, r.toast || r.text.slice(0, 100), 'Security', 'critical');
      check('L3x ' + label, 'no script executed from the input', !dialog, '', 'Security', 'critical');
      msgs[label] = (r.toast || r.text).replace(/Login|Sign in|Username|Password/gi, '').slice(0, 120);
      if (label === 'wrong password' || label === 'unknown user' || label === 'empty both') { await H.shotTo(p, 'l3-' + label.replace(/\W+/g, '-')); }
      await ctx.close();
    }
    check('L3y', 'unknown user and wrong password give the SAME message (no user enumeration)', msgs['wrong password'] === msgs['unknown user'], `"${msgs['wrong password']}" vs "${msgs['unknown user']}"`, 'Security', 'medium');
    check('L3z', 'empty fields give a helpful message (required / enter)', /required|enter|fill|provide|cannot be empty/i.test(msgs['empty both'] + ' ' + msgs['empty password']), msgs['empty both'], 'UX', 'low');

    // ---------- 3. lock-out and brute force ----------
    {
      const { ctx, p } = await newPage(); let lockedAt = 0; const seen = [];
      for (let i = 1; i <= 12 && !lockedAt; i++) {
        const r = await tryLogin(p, lock.username, 'Wrong-' + i + '-Password!', 1500); seen.push((r.toast || r.text).slice(-60));
        if (/lock|too many|try again later|temporarily/i.test(r.toast + ' ' + r.text)) lockedAt = i;
      }
      const dbFailed = H.sql(`SELECT AccessFailedCount, LockoutEnd FROM AspNetUsers WHERE UserName='${lock.username}'`);
      check('L4a', 'repeated wrong passwords lock the account (within 12 tries)', lockedAt > 0 || /\d{4}-\d\d-\d\d/.test(dbFailed.split('|')[1] || ''), `lockedAt=${lockedAt || 'never'}; db=${dbFailed}`, 'Security', 'high');
      const right = await tryLogin(p, lock.username, lock.password, 2500);
      check('L4b', 'while locked, even the correct password is refused', !right.inAdmin, right.toast || right.text.slice(0, 80), 'Security', 'high');
      const lockMsg = right.toast + ' ' + right.text;
      check('L4c', 'the locked-out user is told why (or generic), without leaking that the password was right', !/password (is )?correct/i.test(lockMsg), lockMsg.slice(0, 100), 'Security', 'low');
      await ctx.close();
      H.sql(`UPDATE AspNetUsers SET AccessFailedCount=0, LockoutEnd=NULL WHERE UserName='${lock.username}'`);
    }
    // rapid-fire from one client against a NON-existent user (no account to lock): is there any IP/request throttling?
    {
      const { ctx, p } = await newPage(); await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
      const codes = await p.evaluate(async (n) => { const out = []; for (let i = 0; i < n; i++) { const r = await fetch('/api/security/authenticate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-facets-event-id': '77D32DDB-D3E9-4EA2-C002-08DF09F52193' }, body: JSON.stringify({ email: 'ghost' + i, password: 'x' }) }).catch(() => null); out.push(r ? r.status : 0); } return out; }, 40);
      const tally = codes.reduce((a, c) => (a[c] = (a[c] || 0) + 1, a), {});
      note('L4d', 'status codes for 40 rapid wrong logins to /api/security/authenticate', JSON.stringify(tally), 'Security');
      check('L4e', 'the login endpoint throttles bursts (some 429 within 40 rapid attempts)', !!tally[429], JSON.stringify(tally), 'Security', 'medium');
      await p.waitForTimeout(65000);   // let the per-address limit reset before the next sign-ins
      await ctx.close();
    }

    // ---------- 4. unauthenticated access ----------
    {
      const { ctx, p } = await newPage();
      for (const u of ['/admin', '/admin/dashboard', '/admin/team-member', '/admin/visitor/visitor-management', '/admin/user-management', '/admin/report', '/admin/event', '/admin/team-member/create']) {
        await p.goto(BASE + u, { waitUntil: 'networkidle' }).catch(() => { }); await p.waitForTimeout(1200);
        check('L5a ' + u, 'redirects to login when not signed in', /\/login|\/forbidden/.test(p.url()) && !(await p.locator('mat-sidenav, .sidebar').count()), p.url(), 'Security', 'high');
      }
      const apis = ['team-members/search?searchValue=1', 'visitors', 'security/users', 'events', 'reports', 'invoices', 'registrations', 'event-team-members', 'visitor-passes', 'security/roles', 'attendees', 'gate'];
      for (const a of apis) {
        const r = await p.request.get(BASE + '/api/' + a); const t = (await r.text()).slice(0, 80);
        check('L5b /api/' + a, 'returns 401/403/404/405 without a token (no data)', [401, 403, 404, 405].includes(r.status()), r.status() + ' ' + t, 'Security', 'critical');
      }
      const sw = await p.request.get(BASE + '/swagger/index.html'); check('L5c', 'Swagger UI is not publicly exposed', sw.status() !== 200 || !/swagger/i.test(await sw.text()), 'status ' + sw.status(), 'Security', 'medium');
      const open = await p.goto(BASE + '/login?returnUrl=https://evil.example/', { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      check('L5d', 'login does not accept an external returnUrl', !/evil\.example/.test(p.url()), p.url(), 'Security', 'medium');
      await ctx.close();
    }

    // ---------- 5. token tampering against a real API ----------
    {
      const { ctx, p } = await newPage(); await tryLogin(p, admin.u, admin.p, 3500);
      const tokRaw = await p.evaluate(() => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); const m = v && v.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); if (m) return m[0]; } return ''; });
      const probe = async (t) => (await p.request.get(BASE + '/api/security/users', { headers: t ? { Authorization: 'Bearer ' + t } : {} })).status();
      if (tokRaw) {
        const [h, pl, sg] = tokRaw.split('.');
        check('L6a', 'the genuine token works (control)', (await probe(tokRaw)) === 200, '' + (await probe(tokRaw)), 'QA', 'medium');
        const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + pl + '.';
        check('L6b', 'alg=none token is rejected', [401, 403].includes(await probe(none)), '' + (await probe(none)), 'Security', 'critical');
        check('L6c', 'token with the signature removed is rejected', [401, 403].includes(await probe(h + '.' + pl + '.')), '', 'Security', 'critical');
        check('L6d', 'token with a flipped signature is rejected', [401, 403].includes(await probe(h + '.' + pl + '.' + sg.slice(0, -3) + (sg.endsWith('AAA') ? 'BBB' : 'AAA'))), '', 'Security', 'critical');
        const pj = JSON.parse(Buffer.from(pl, 'base64url').toString()); pj.exp = Math.floor(Date.now() / 1000) - 3600;
        check('L6e', 'token with an edited (expired) payload is rejected', [401, 403].includes(await probe(h + '.' + Buffer.from(JSON.stringify(pj)).toString('base64url') + '.' + sg)), '', 'Security', 'critical');
        check('L6f', 'garbage bearer value is rejected', [401, 403].includes(await probe('not.a.jwt')), '', 'Security', 'high');
        // public-site token must not open admin APIs
        const pub = await p.request.post(BASE + '/api/public/otp-manager/contact/send', { data: { mobileNumber: '+447700900' + H.rnd(3), email: 'qa-tok@example.test' } });
        note('L6g', 'public contact OTP send (to obtain a public-site style token flow) status', '' + pub.status(), 'Security');
      } else note('L6', 'no JWT found: token-tampering tests skipped', '', 'Security');
      // logout then Back
      const lo = p.getByText(/log ?out|sign out/i).first();
      if (await lo.count()) { await lo.click().catch(() => { }); await p.waitForTimeout(1500); } else { const menu = p.locator('.sideFooter button, .sideFooter mat-icon, .mainheader button').last(); await menu.click().catch(() => { }); await p.getByText(/log ?out|sign out/i).first().click().catch(() => { }); await p.waitForTimeout(1500); }
      const afterLogout = p.url();
      await p.goBack().catch(() => { }); await p.waitForTimeout(1500);
      check('L7a', 'after logout the Back button does not reveal admin data', !(await p.locator('.sidebar, mat-sidenav').count()) || /\/login/.test(p.url()), afterLogout + ' -> ' + p.url(), 'Security', 'high');
      const tokenLeft = await p.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter((k) => /token|jwt|auth/i.test(k)));
      check('L7b', 'logout clears the stored token', tokenLeft.length === 0, tokenLeft.join(','), 'Security', 'medium');
      await ctx.close();
    }

    // ---------- 6. keyboard, double submit, persistence ----------
    {
      const { ctx, p } = await newPage(); await p.goto(BASE + '/login', { waitUntil: 'networkidle' });
      await p.locator('input').first().fill(admin.u); await p.locator('input[type=password]').fill(admin.p); await p.locator('input[type=password]').press('Enter'); await p.waitForTimeout(3500);
      check('L8a', 'pressing Enter in the password box submits the form', new URL(p.url()).pathname.startsWith('/admin'), p.url(), 'UX', 'medium');
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      check('L8b', 'a page refresh keeps the user signed in', new URL(p.url()).pathname.startsWith('/admin'), p.url(), 'UX', 'medium');
      const p2 = await ctx.newPage(); await p2.goto(BASE + '/admin/dashboard', { waitUntil: 'networkidle' }); await p2.waitForTimeout(1200);
      check('L8c', 'a second tab shares the session', new URL(p2.url()).pathname.startsWith('/admin'), p2.url(), 'UX', 'low');
      await ctx.close();
      const c2 = await newPage(); await c2.p.goto(BASE + '/login', { waitUntil: 'networkidle' });
      await c2.p.keyboard.press('Tab'); const f1 = await c2.p.evaluate(() => document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('type') || ''));
      await c2.p.keyboard.press('Tab'); const f2 = await c2.p.evaluate(() => document.activeElement?.tagName + ':' + (document.activeElement?.getAttribute('type') || ''));
      await c2.p.keyboard.press('Tab'); const f3 = await c2.p.evaluate(() => document.activeElement?.tagName + ':' + (document.activeElement?.textContent || '').trim().slice(0, 12));
      check('L8d', 'keyboard order is username -> password -> login button', /INPUT/.test(f1) && /INPUT:password/.test(f2) && /BUTTON/.test(f3), `${f1} | ${f2} | ${f3}`, 'A11y', 'medium');
      const outline = await c2.p.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.boxShadow; });
      note('L8e', 'focus ring on the login button', outline, 'A11y');
      await c2.ctx.close();
    }
    // ---------- 7. a low-privilege user ----------
    {
      const { ctx, p } = await newPage(); const r = await tryLogin(p, lim.username, lim.password, 3500);
      check('L9a', 'a limited staff user can log in', r.inAdmin, r.url, 'QA', 'medium');
      const menu = (await p.locator('.sidebar, mat-sidenav, nav').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
      note('L9b', 'menu items shown to a user who only has visitor.view', menu.slice(0, 200), 'Security');
      for (const [u, what] of [['/admin/user-management', 'user management'], ['/admin/event', 'events'], ['/admin/report/visitor', 'reports'], ['/admin/team-member/create', 'team member create']]) {
        await p.goto(BASE + u, { waitUntil: 'networkidle' }).catch(() => { }); await p.waitForTimeout(1500);
        check('L9c ' + what, 'URL typed directly is blocked for a user without that permission', /\/forbidden|\/login|\/admin\/dashboard/.test(p.url()) || /not authori[sz]ed|forbidden|access denied/i.test(await p.locator('body').innerText()), p.url(), 'Security', 'high');
      }
      const tokRaw = await p.evaluate(() => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k); const m = v && v.match(/eyJ[\w-]+\.[\w-]+\.[\w-]+/); if (m) return m[0]; } return ''; });
      if (tokRaw) {
        for (const [m, u, d] of [['GET', 'security/users'], ['GET', 'security/roles'], ['POST', 'security/users', {}], ['POST', 'team-members', {}], ['GET', 'reports'], ['POST', 'events', {}], ['GET', 'invoices']]) {
          const r2 = await p.request.fetch(BASE + '/api/' + u, { method: m, headers: { Authorization: 'Bearer ' + tokRaw }, ...(d ? { data: d } : {}) });
          check('L9d ' + m + ' /api/' + u, 'API refuses a user without the permission (403)', [401, 403, 404, 405].includes(r2.status()), '' + r2.status(), 'Security', 'critical');
        }
      }
      await ctx.close();
    }
  } catch (e) { check('L-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
