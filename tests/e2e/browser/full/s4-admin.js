// Suite 4: admin portal. Walks every menu screen, exercises list search/filter, the staff registration wizard (new and existing
// visitors, local and foreign), the team-member screens (including the "existing member prefill / edit / photo" defect), file uploads
// from the admin side, stored-XSS display, reports, user and role management. Roles: QA, UX architect, security architect.
// env: BASE (test host), SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD. Writes data to the TEST database (test visitors / members).
const path = require('path');
const H = require('./harness');
const { check, note, BASE, rnd, goodNic, oldNic } = H;
const FILES = H.makeFiles();

const SEC = process.env.SECTIONS ? process.env.SECTIONS.split(',') : null; const on = (k) => !SEC || SEC.includes(k);
(async () => {
  const { browser } = await H.launch({ viewport: { width: 1440, height: 950 } });
  const ctx = browser.contexts()[0]; const p = await ctx.newPage(); const w = H.watch(p);
  const body = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  const go = async (u, wait = 1800) => { await p.goto(BASE + u, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => { }); await p.waitForTimeout(wait); };
  const toastText = async () => (await p.locator('#toast-container, .toast-container').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  try {
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    check('A0', 'admin login works', lg.ok, lg.url, 'QA', 'critical');
    await p.waitForTimeout(1500);

    if (on('1')) {
    // ---------- 1. every menu screen ----------
    const links = await p.evaluate(() => [...document.querySelectorAll('a[href*="/admin"]')].map((a) => a.getAttribute('href')).filter((v, i, a) => v && a.indexOf(v) === i));
    const routes = [...new Set(['/admin/dashboard', '/admin/event', '/admin/visitor/visitor-management', '/admin/visitor/pass-generation', '/admin/visitor/register', '/admin/visitor/pass-verification/event', '/admin/team-member', '/admin/team-member/create', '/admin/report', '/admin/user-management', ...links])].filter((u) => !/:id|\{/.test(u));
    note('A1', `screens reached from the menu (${routes.length})`, routes.join(' '), 'QA');
    for (const u of routes) {
      w.failed.length = 0; w.errors.length = 0; await go(u, 1500);
      const t = await body(); const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const blank = t.length < 60; const stuck = await p.locator('.spinner-border, mat-spinner, .block-ui, facets-block-ui .active').count();
      check('A1 ' + u, 'loads (not blank, no failed API calls, no script errors, no sideways scroll)', !blank && !w.failed.length && !w.errors.length && ov <= 0 && !/\/login/.test(p.url()), `${blank ? 'BLANK ' : ''}${w.failed.join(',')} ${w.errors.join('|')} overflow=${ov} url=${p.url().replace(BASE, '')}`, 'QA', 'medium');
      if (stuck > 0) note('A1 ' + u, 'a loading spinner is still visible 1.5 s after load', '', 'UX', 'low');
    }

    }
    if (on('2')) {
    // ---------- 2. list search / filter ----------
    await go('/admin/visitor/visitor-management', 2500);
    const search = p.locator('input[type=search], input[placeholder*="earch" i], input[placeholder*="ilter" i]').first();
    if (await search.count()) {
      const rows = async () => await p.locator('table tbody tr, mat-row, .mat-mdc-row').count();
      const base = await rows(); note('A2a', 'rows in the visitor list before searching', '' + base, 'QA');
      for (const [l, term, expect] of [['nonsense term', 'zzzzzzqq' + rnd(4), 'empty'], ['sql quote', "' OR 1=1 --", 'empty'], ['script', '<script>alert(1)</script>', 'empty'], ['very long', 'a'.repeat(600), 'empty'], ['unicode', 'සුනිල්', 'any']]) {
        let dialog = false; p.once('dialog', (d) => { dialog = true; d.dismiss(); });
        w.failed.length = 0; await search.fill(term); await search.press('Enter').catch(() => { }); await p.waitForTimeout(1800);
        check('A2 ' + l, 'search handles it (no server error, no script, sensible result)', !dialog && !w.failed.some((f) => /^5/.test(f)), `${await rows()} rows; ${w.failed.join(',')}`, 'Security', 'high');
        if (expect === 'empty') check('A2e ' + l, 'a search with no matches shows an empty-state message (not a blank table)', (await rows()) === 0 ? /no (records|results|data)|nothing|not found|empty/i.test(await body()) : true, '', 'UX', 'low');
      }
      await search.fill(''); await search.press('Enter').catch(() => { }); await p.waitForTimeout(1200);
    } else note('A2', 'no search box found on the visitor list', '', 'UX', 'low');
    await H.shotTo(p, 'a2-visitors');

    }
    if (on('3')) {
    // ---------- 3. team member: the existing-member prefill / edit / photo defect ----------
    const tm = H.sql("SELECT TOP 1 CAST(Id AS varchar(40)) + '|' + ISNULL(PassportNumber,'') + '|' + ISNULL(NICNumber,'') + '|' + LastName + '|' + ISNULL(ImageURL,'') FROM TeamMember WHERE IsDeleted=0 AND PassportNumber IS NOT NULL AND ImageURL IS NOT NULL AND Id NOT IN (SELECT TeamMemberId FROM TeamMemberEvent WHERE EventId='77D32DDB-D3E9-4EA2-C002-08DF09F52193') ORDER BY CreatedOn DESC").split('|');
    if (tm.length >= 5) {
      const [tmId, passport, , lastName, oldImg] = tm;
      await go('/admin/team-member/create', 2000);
      await p.locator('facets-verify-nic-passport input[type=radio]').nth(1).click();
      await p.fill('facets-verify-nic-passport input[name=search]', passport); await p.locator('#verify').click(); await p.waitForTimeout(3500);
      const pre = await p.evaluate(() => [...document.querySelectorAll('input[formcontrolname=firstName],input[formcontrolname=lastName]')].map((i) => i.value));
      check('A3a', 'searching a previous-year member by passport fills in their details', pre.length === 2 && pre[1] === lastName, pre.join(' '), 'QA', 'medium');
      note('A3b', 'the old photo is shown on the form (prefill from a previous event)', await p.locator('facets-image-attachment-capture img').first().getAttribute('src').catch(() => 'n/a'), 'UX');
      check('A3c', 'the screen tells the user this person is already registered from an earlier event', /already|previous|existing|registered earlier/i.test(await body()), '', 'UX', 'medium');
      // edit last name + choose a new photo + pass category + save
      await p.fill('input[formcontrolname=lastName]', lastName + 'EDIT');
      const fileInput = p.locator('facets-image-attachment-capture input[type=file], input[type=file]').first();
      await fileInput.setInputFiles(FILES.jpg).catch(() => { });
      await p.waitForTimeout(1200);
      const catSel = p.locator('mat-select[formcontrolname=passCategoryId]'); await catSel.click(); await p.locator('mat-option').nth(1).click().catch(() => { }); await p.waitForTimeout(500);
      await p.locator('.action-footer button:has-text("Save")').last().click(); await p.waitForTimeout(4000);
      const saved = H.sql(`SELECT LastName + '|' + ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tmId}'`).split('|');
      check('A3d', 'DEFECT: edits made to a previous-year member on the create screen are saved (last name)', saved[0] === lastName + 'EDIT', `db last name = ${saved[0]}`, 'QA', 'high');
      check('A3e', 'DEFECT: a new photo chosen on the create screen replaces the old photo', saved[1] !== oldImg, saved[1] === oldImg ? 'photo unchanged' : 'photo changed', 'QA', 'high');
      note('A3f', 'message shown after Save', await toastText(), 'UX');
      // the profile Edit path for comparison
      await go('/admin/team-member/' + tmId, 2500);
      const editBtn = p.getByRole('button', { name: /^edit/i }).first();
      if (await editBtn.count()) {
        await editBtn.click(); await p.waitForTimeout(800);
        await p.fill('input[formcontrolname=lastName]', lastName + 'VIAPROFILE');
        await p.locator('input[type=file]').first().setInputFiles(FILES.png).catch(() => { }); await p.waitForTimeout(1000);
        await p.getByRole('button', { name: /^(save|update)/i }).last().click(); await p.waitForTimeout(4500);
        const s2 = H.sql(`SELECT LastName + '|' + ISNULL(ImageURL,'') FROM TeamMember WHERE Id='${tmId}'`).split('|');
        check('A3g', 'the profile Edit path saves last name', s2[0] === lastName + 'VIAPROFILE', s2[0], 'QA', 'medium');
        check('A3h', 'the profile Edit path replaces the photo', s2[1] !== saved[1] && !!s2[1], s2[1] === saved[1] ? 'photo unchanged' : 'photo changed', 'QA', 'medium');
      } else note('A3g', 'no Edit button on the profile screen', '', 'UX');
      H.sql(`UPDATE TeamMember SET LastName='${lastName}' WHERE Id='${tmId}'`);   // put the test copy back
    } else note('A3', 'no previous-year member with passport + photo found: defect scenario skipped', '', 'QA');

    }
    if (on('3b')) {
    // team member: new member, photo validation, duplicate, XSS name
    {
      const passport = 'TM' + rnd(7);
      await go('/admin/team-member/create', 2000);
      await p.locator('facets-verify-nic-passport input[type=radio]').nth(1).click();
      await p.fill('facets-verify-nic-passport input[name=search]', passport); await p.locator('#verify').click(); await p.waitForTimeout(2500);
      check('A4a', 'an unknown passport opens an empty registration form', (await p.locator('input[formcontrolname=firstName]').count()) > 0, '', 'QA', 'high');
      await p.locator('button:has-text("Save")').last().click(); await p.waitForTimeout(1200);
      check('A4b', 'saving an empty form is refused with field messages', (await p.locator('.danger').count()) > 0 || /required/i.test(await body()), (await p.locator('.danger').allInnerTexts()).join('|').slice(0, 120), 'UX', 'medium');
      await p.fill('input[formcontrolname=firstName]', '<img src=x onerror=alert(1)>'); await p.fill('input[formcontrolname=lastName]', 'XSSCheck');
      await p.fill('input[formcontrolname=mobileNumber]', '+447700900' + rnd(3)); await p.fill('input[formcontrolname=email]', `qa-tm-${rnd(5)}@example.test`);
      await p.locator('input[formcontrolname=countryId]').fill('Sri Lanka').catch(() => { }); await p.locator('mat-option', { hasText: 'Sri Lanka' }).first().click().catch(() => { });
      await p.locator('mat-select[formcontrolname=passCategoryId]').click().catch(() => { }); await p.locator('mat-option').nth(1).click().catch(() => { });
      for (const [l, f, expectOk] of [['exe renamed .png', FILES.exeAsPng, false], ['text renamed .png', FILES.txtAsPng, false], ['svg with script', FILES.svgScript, false], ['9 MB image', FILES.pngBig, false]]) {
        const before = await p.locator('facets-image-attachment-capture img').first().getAttribute('src').catch(() => '');
        await p.locator('input[type=file]').first().setInputFiles(f).catch(() => { }); await p.waitForTimeout(900);
        const after = await p.locator('facets-image-attachment-capture img').first().getAttribute('src').catch(() => '');
        const t = await toastText();
        check('A4c ' + l, 'photo box refuses it in the browser (message shown or preview not replaced)', after === before || /invalid|not allowed|too large|only (jpg|png|image)|please choose/i.test(t), (t || (after === before ? 'preview unchanged' : 'PREVIEW REPLACED')).slice(0, 100), 'UX', 'medium');
      }
      await p.locator('input[type=file]').first().setInputFiles(FILES.png).catch(() => { }); await p.waitForTimeout(1000);
      let dialog = false; p.on('dialog', (d) => { dialog = true; d.dismiss(); });
      await p.locator('button:has-text("Save")').last().click(); await p.waitForTimeout(5000);
      note('A4d', 'result of saving a new team member with an HTML name', `${p.url().replace(BASE, '')} | ${await toastText()}`, 'Security');
      await go('/admin/team-member', 3000);
      check('A4e', 'stored XSS: an HTML/script first name is displayed as text and does not run in the team list', !dialog && !(await p.locator('img[src="x"]').count()), '', 'Security', 'critical');
      const sh = p.locator('input[type=search], input[placeholder*="earch" i]').first(); if (await sh.count()) { await sh.fill('XSSCheck'); await sh.press('Enter').catch(() => { }); await p.waitForTimeout(1500); check('A4f', 'stored XSS: not executed after searching it', !dialog && !(await p.locator('img[src="x"]').count()), '', 'Security', 'critical'); }
      await H.shotTo(p, 'a4-team-list');
    }

    }
    if (on('4')) {
    // ---------- 4. staff visitor registration: new local, new foreign, existing ----------
    const pickCounter = async () => {
      // a fresh browser must first pick the registration counter (QA Counter), then press Next
      const box = p.locator('input[formcontrolname=counter]');
      if (await box.count() && !(await p.locator('input[name=search]').count())) {
        await box.click().catch(() => { }); await p.waitForTimeout(600);
        await p.locator('mat-option').first().click().catch(() => { }); await p.waitForTimeout(500);
        await p.getByRole('button', { name: /^next$/i }).click().catch(() => { }); await p.waitForTimeout(2500);
      }
    };
    const staffReg = async (kind, id, mobile, { stopAfterProfile = false } = {}) => {
      await go('/admin/visitor/register', 2000);
      await pickCounter();
      if (kind === 'passport') await p.locator('input[type=radio]').nth(1).click().catch(() => { });
      await p.fill('input[name=search]', id); await p.getByRole('button', { name: 'Verify' }).click(); await p.waitForTimeout(3000);
      return { text: await body(), toast: await toastText() };
    };
    {
      const nic = goodNic();
      let r = await staffReg('nic', nic);
      check('A5a', 'staff: a new NIC opens the profile form', /Personal Information|First Name/i.test(r.text), r.toast, 'QA', 'high');
      for (const bad of ['12345', '000000000V', 'ABCDEFGHIJKL', '<script>', '123456789012345678901234567890']) { await go('/admin/visitor/register', 1500); await pickCounter(); await p.fill('input[name=search]', bad); await p.getByRole('button', { name: 'Verify' }).click(); await p.waitForTimeout(1300); check('A5b "' + bad + '"', 'staff: invalid NIC is refused with a message', !/Personal Information/i.test(await body()) && (await toastText()).length > 0, await toastText(), 'QA', 'medium'); }
      r = await staffReg('passport', 'P' + rnd(8));
      check('A5c', 'staff: a new passport number opens the profile form', /Personal Information|First Name/i.test(r.text), r.toast, 'QA', 'high');
      // existing visitor (registered earlier by the public wizard in suite 2 / earlier runs)
      const ex = H.sql("SELECT TOP 1 ISNULL(PassportNumber, NICNumber) + '|' + FirstName FROM Visitor WHERE IsDeleted=0 AND Email LIKE 'qa-%@example.test' ORDER BY CreatedOn DESC").split('|');
      if (ex[0]) {
        const isPassport = !/^\d{9}[vV]$|^\d{12}$/.test(ex[0]);
        r = await staffReg(isPassport ? 'passport' : 'nic', ex[0]);
        check('A5d', 'staff: an existing visitor is recognised and their details are filled in', /QA/i.test(await p.locator('input[placeholder="Ex. James Fin"]').first().inputValue().catch(() => '')) || /already|existing|registered/i.test(r.text + r.toast), r.toast + ' ' + (await p.locator('input[placeholder="Ex. James Fin"]').first().inputValue().catch(() => '')), 'QA', 'medium');
      }
    }

    }
    if (on('5')) {
    // ---------- 5. admin-side uploads on the visitor profile ----------
    {
      await go('/admin/visitor/visitor-management', 2500);
      const first = p.locator('table tbody tr a, table tbody tr td:first-child, mat-row a').first();
      if (await first.count()) {
        await first.click().catch(() => { }); await p.waitForTimeout(3000);
        const inputs = await p.locator('input[type=file]').count();
        note('A6a', 'file inputs on the visitor profile', '' + inputs, 'QA');
        if (inputs) for (const [l, f] of [['exe as png', FILES.exeAsPng], ['svg script', FILES.svgScript], ['empty file', FILES.empty], ['pdf with javascript', FILES.pdfJs]]) {
          w.failed.length = 0; await p.locator('input[type=file]').first().setInputFiles(f).catch(() => { }); await p.waitForTimeout(1500);
          note('A6b ' + l, 'visitor profile upload result', `${await toastText()} | failed calls: ${w.failed.join(',') || 'none'}`, 'Security');
        }
      }
    }

    }
    if (on('6')) {
    // ---------- 6. reports ----------
    {
      await go('/admin/report', 2500);
      const btns = await p.locator('button:visible').allInnerTexts();
      note('A7a', 'report screen buttons', btns.map((b) => b.trim()).filter(Boolean).join(' | ').slice(0, 200), 'QA');
      const gen = p.getByRole('button', { name: /generate|download|export|run/i }).first();
      if (await gen.count()) {
        const dl = p.waitForEvent('download', { timeout: 25000 }).catch(() => null); w.failed.length = 0; await gen.click(); const d = await dl;
        check('A7b', 'a report downloads a non-empty file', !!d && (await d.createReadStream().then((s) => new Promise((r) => { let n = 0; s.on('data', (c) => n += c.length); s.on('end', () => r(n)); }), () => 0)) > 100, d ? d.suggestedFilename() : 'no download; ' + (await toastText()) + ' ' + w.failed.join(','), 'QA', 'medium');
      }
    }

    }
    if (on('7')) {
    // ---------- 7. user + role management ----------
    {
      await go('/admin/user-management', 2500);
      const add = p.getByRole('button', { name: /\+ ?user|add|create|new/i }).first();
      check('A8a', 'user management shows the user list and an add control', (await add.count()) > 0 && (await p.locator('table tbody tr, mat-row, .card_item').count()) > 0, '', 'QA', 'medium');
      if (await add.count()) {
        await add.click(); await p.waitForTimeout(1500);
        note('A8b', 'user create form fields', (await p.locator('input').evaluateAll((els) => els.map((e) => e.getAttribute('formcontrolname') || e.name || e.placeholder))).join(','), 'QA');
        const pw = p.locator('input[type=password]').first();
        if (await pw.count()) {
          for (const weak of ['1', 'password', 'aaaaaaaa', '12345678']) { await pw.fill(weak); await p.locator('button:has-text("Save"), button:has-text("Create")').last().click().catch(() => { }); await p.waitForTimeout(700); const t = await body(); check('A8c ' + weak, 'user form refuses a weak password', /password/i.test(t) && /(least|must|weak|strong|invalid|digit|upper|special)/i.test(t), (await toastText()).slice(0, 80), 'Security', 'medium'); }
        }
      }
    }
    }
  } catch (e) { check('A-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await H.shotTo(p, 'a-end');
  await browser.close(); H.done();
})();
