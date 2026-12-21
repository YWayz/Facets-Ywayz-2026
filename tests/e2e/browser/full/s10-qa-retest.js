// Suite 10: retest of the 2 Dec QA workbook (Facets_V2_QA_With_Screenshots.xlsx, findings MT-001..MT-017, BUG-001, BUG-002).
// One check per finding that can be reproduced here; the ones that could not be reproduced are recorded as notes.
// env: BASE, SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD. The v2 function app must be STOPPED (this sends login codes by SMS/email).
const H = require('./harness');
const F = require('./flow');
const { chromium } = require('playwright-core');
const zlib = require('zlib');
const { check, note, BASE, rnd, ukNumber, sql } = H;

const EV = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';
const FILES = H.makeFiles();

// PNG pixel reader (no extra packages): used to see whether the sidebar is still drawn when a menu is open.
function pixel(buf, x, y) {
  let off = 8, w = 0, h = 0, ct = 6; const idat = [];
  while (off < buf.length) { const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8); const d = buf.slice(off + 8, off + 8 + len); if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } if (type === 'IDAT') idat.push(d); off += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)); const bpp = ct === 2 ? 3 : 4, stride = w * bpp; const out = Buffer.alloc(h * stride);
  for (let yy = 0; yy < h; yy++) { const f = raw[yy * (stride + 1)]; for (let i = 0; i < stride; i++) { const cur = raw[yy * (stride + 1) + 1 + i]; const a = i >= bpp ? out[yy * stride + i - bpp] : 0, b = yy ? out[(yy - 1) * stride + i] : 0, c = (yy && i >= bpp) ? out[(yy - 1) * stride + i - bpp] : 0; let v; if (f === 0) v = cur; else if (f === 1) v = cur + a; else if (f === 2) v = cur + b; else if (f === 3) v = cur + ((a + b) >> 1); else { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); } out[yy * stride + i] = v & 255; } }
  const o = (y * w + x) * bpp; return [out[o], out[o + 1], out[o + 2]];
}
const sidebarDrawn = async (page) => { const p = pixel(await page.screenshot(), 40, 300); return p[2] > p[0] + 30 && p[0] < 80; };

let cam = null;
// Runs one part of the retest; a failure in it is recorded and the other parts still run.
async function section(name, fn) { try { await fn(); } catch (e) { check(name + '-ABORT', 'this part of the retest ran to the end', false, String(e.message).split(String.fromCharCode(10))[0], 'QA', 'high'); } finally { if (cam) { await cam.close().catch(() => { }); cam = null; } } }

async function token() {
  const r = await fetch(BASE + '/api/security/authenticate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-facets-event-id': EV }, body: JSON.stringify({ email: process.env.QA_ADMIN_USER, password: process.env.QA_ADMIN_PASSWORD }) });
  return (await r.json()).data.bearerToken;
}

(async () => {
  const { browser } = await H.launch();
  try {
    // ---------------------------------------------------------------- MT-001 / MT-004: pass preview HTTP 500
    {
      const tok = await token(); const hd = { Authorization: 'Bearer ' + tok, 'x-facets-event-id': EV };
      const rows = sql(`SELECT CAST(tm.Id AS varchar(40)) + '|' + ISNULL(tm.ImageURL,'<null>') FROM TeamMemberEvent te JOIN TeamMember tm ON tm.Id = te.TeamMemberId WHERE te.EventId='${EV}'`).split('\n').filter(Boolean);
      const codes = {}; let foreign = 0, foreignOk = 0;
      for (const line of rows) {
        const [id, img] = line.split('|'); const r = await fetch(BASE + '/api/team-member-passes/template/' + id, { headers: hd });
        codes[r.status] = (codes[r.status] || 0) + 1;
        if (!/facetsv2stor/.test(img) && img !== '<null>') { foreign++; if (r.status === 200) foreignOk++; }
      }
      check('MT-001', 'no team member pass preview answers HTTP 500', !codes[500], JSON.stringify(codes) + ` (${rows.length} members)`, 'QA', 'high');
      check('MT-004', 'team members whose photo is stored on another storage account still get a pass preview (placeholder photo)', foreign > 0 ? foreignOk === foreign : true, `${foreignOk} of ${foreign} such members OK`, 'QA', 'high');
      // visitors: the same code path
      const vis = sql(`SELECT TOP 15 CAST(v.Id AS varchar(40)) + '|' + CAST(vas.EventDateId AS varchar(40)) FROM VisitorAttendanceSchedule vas JOIN VisitorRegistration vr ON vr.Id=vas.VisitorRegistrationId JOIN Visitor v ON v.Id=vr.VisitorId WHERE vas.EventDateId='D87AB621-A77C-4AC8-D805-08DF09F521CC'`).split('\n').filter(Boolean);
      const vcodes = {}; for (const line of vis) { const [vid, did] = line.split('|'); const r = await fetch(`${BASE}/api/visitor-passes/template/${EV}/${vid}/${did}`, { headers: hd }); vcodes[r.status] = (vcodes[r.status] || 0) + 1; }
      check('MT-001v', 'no visitor pass preview answers HTTP 500', !vcodes[500], JSON.stringify(vcodes) + ` (${vis.length} visitors)`, 'QA', 'high');
    }

    // ---------------------------------------------------------------- admin screens
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage(); const w = H.watch(page);
      const lg = await H.adminLogin(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
      check('S10-login', 'admin login for the retest', lg.ok, lg.url, 'QA', 'high');
      if (lg.ok) {
        // MT-005 / MT-006 / MT-009 / MT-003: a menu, dropdown or the next-page button must not make the screen blank
        await page.goto(BASE + '/admin/event', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
        await page.locator('button:has(.material-icons-outlined)').filter({ hasText: /settings/i }).first().click(); await page.waitForTimeout(700);
        check('MT-006', 'the event settings menu opens over the Events page (page stays visible)', await sidebarDrawn(page) && /Events/.test(await page.locator('#main-content').innerText()), '', 'QA', 'medium'); await page.keyboard.press('Escape');
        await page.locator('.sideFooter button').first().click(); await page.waitForTimeout(700);
        check('MT-009', 'the account menu opens over the page (page stays visible)', await sidebarDrawn(page), '', 'QA', 'medium'); await page.keyboard.press('Escape');
        await page.goto(BASE + '/admin/user-management', { waitUntil: 'networkidle' }); await page.waitForTimeout(2000);
        await page.locator('button.mat-mdc-paginator-navigation-next').first().click().catch(() => { }); await page.waitForTimeout(1200);
        check('MT-003', 'Next page on a list keeps the screen (sidebar and list stay visible)', await sidebarDrawn(page) && (await page.locator('#main-content').innerText()).length > 30, '', 'QA', 'medium');
        await page.goto(BASE + '/admin/visitor/register', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
        const sel = page.locator('mat-select').first();
        if (await sel.count()) { await sel.click(); await page.waitForTimeout(700); check('MT-005', 'the visitor-category dropdown opens over the page (page stays visible)', await sidebarDrawn(page), '', 'QA', 'medium'); await page.keyboard.press('Escape'); }
        else note('MT-005', 'no dropdown on the staff registration page to test', 'the report does not say which page', 'QA');

        // MT-007: expanded sidebar: the last item can be scrolled above the account footer, no sideways scroll
        await page.goto(BASE + '/admin/dashboard', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
        await page.setViewportSize({ width: 1440, height: 700 });
        for (const t of ['Visitors', 'Reports', 'General Settings', 'Pass Verification']) { await page.locator('.dropdown-title', { hasText: t }).first().click().catch(() => { }); await page.waitForTimeout(250); }
        await page.evaluate(() => { const n = document.querySelector('#nav-links'); n.scrollTop = n.scrollHeight; }); await page.waitForTimeout(400);
        const sb = await page.evaluate(() => { const links = [...document.querySelectorAll('#nav-links .sub-menu a, #nav-links .dropdown-title a')].filter((a) => a.getBoundingClientRect().height > 0); const last = links[links.length - 1]; const f = document.querySelector('.sideFooter').getBoundingClientRect(); const n = document.querySelector('#nav-links'); return { lastBottom: Math.round(last.getBoundingClientRect().bottom), footerTop: Math.round(f.top), overflowX: getComputedStyle(n).overflowX, last: last.innerText.trim() }; });
        check('MT-007', 'with every section open, the last menu item scrolls above the account footer', sb.lastBottom <= sb.footerTop + 1, JSON.stringify(sb), 'QA', 'medium');
        check('MT-007b', 'the open sidebar cannot be scrolled sideways (overflow-x hidden)', sb.overflowX === 'hidden', `overflow-x: ${sb.overflowX}`, 'UX', 'low');
        await page.setViewportSize({ width: 1440, height: 900 });

        // MT-010: collapsed sidebar: every icon has a name
        await page.locator('label.label-hamburger-menu').click(); await page.waitForTimeout(800);
        const rail = await page.evaluate(() => [...document.querySelectorAll('#nav-links .dropdown-title a')].filter((a) => a.getBoundingClientRect().width > 0).map((a) => ({ name: a.getAttribute('aria-label') || '', title: a.getAttribute('title') || '' })));
        check('MT-010', 'in the collapsed sidebar every icon link has a name and a hover title', rail.length > 0 && rail.every((r) => r.name && r.title), JSON.stringify(rail.slice(0, 3)) + ` (${rail.length} links)`, 'A11y', 'low');
        await H.shotTo(page, 's10-collapsed');
        await page.locator('label.label-hamburger-menu').click(); await page.waitForTimeout(500);

        // MT-002: Pass Generation: why there is no Generate button, and an honest button on the visitor page
        await page.goto(BASE + '/admin/visitor/pass-generation', { waitUntil: 'networkidle' }); await page.waitForTimeout(2500);
        const ci = page.locator('.cdk-overlay-container input').first();
        if (await ci.count()) { await ci.click(); await page.waitForTimeout(500); await page.locator('mat-option').first().click().catch(() => { }); await page.locator('.cdk-overlay-container button', { hasText: /next/i }).first().click().catch(() => { }); await page.waitForTimeout(1200); }
        await page.locator('button.adm__date').first().click(); await page.waitForTimeout(2500);
        const note1 = (await page.locator('.adm__note').allInnerTexts()).join(' ');
        const genButtons = await page.getByRole('button', { name: /generate\s*pass/i }).count();
        check('MT-002a', 'a pass can be generated before the event day: Generate Pass is offered for a day still to come, with no "event day only" note', genButtons > 0 && !/only be generated on the day/i.test(note1), `${genButtons} Generate Pass button(s); note="${note1.slice(0, 60)}"`, 'UX', 'medium');
        await page.locator('table.adm__table tbody tr button.adm__link, table.adm__table tbody tr td button').first().click().catch(() => { }); await page.waitForTimeout(2500);
        const profileBtns = (await page.locator('#main-content button').allInnerTexts()).map((t) => t.trim());
        check('MT-002b', 'the visitor page button says what it does (back to the list), not "Go to pass generation"', profileBtns.some((t) => /back to the pass list/i.test(t)) && !profileBtns.some((t) => /go to pass generation/i.test(t)), profileBtns.join(' | ').slice(0, 120), 'UX', 'medium');

        // Team member pass page for a member whose photo is on another account: shows the pass or a clear message, Print only when ready
        const bad = sql(`SELECT TOP 1 CAST(tm.Id AS varchar(40)) FROM TeamMemberEvent te JOIN TeamMember tm ON tm.Id = te.TeamMemberId WHERE te.EventId='${EV}' AND tm.ImageURL LIKE '%facetsuatstrcacc%'`).trim();
        if (bad) {
          await page.goto(BASE + '/admin/team-member/pass-generation/print/' + bad, { waitUntil: 'networkidle' }); await page.waitForTimeout(4000);
          const pr = page.getByRole('button', { name: 'Print', exact: true });
          const alert = (await page.locator('.alert-danger').allInnerTexts()).join(' ');
          check('MT-001u', 'the team member pass page draws the pass (placeholder photo) with Print available, or shows why not and keeps Print off', (await pr.isEnabled()) || /could not be prepared|not registered|Failed/i.test(alert), `print enabled=${await pr.isEnabled()} alert="${alert.slice(0, 80)}"`, 'QA', 'high');
          await H.shotTo(page, 's10-team-pass');
        }
      }
      check('S10-errors', 'no script errors in the admin retest', w.errors.length === 0, w.errors.slice(0, 2).join(' | '), 'QA', 'medium');
      await ctx.close();
    }

    // ---------------------------------------------------------------- MT-008: Gate Scan camera (fake camera)
    await section('MT-008', async () => {
      cam = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
      const ctx = await cam.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true, permissions: ['camera'] }); const page = await ctx.newPage();
      await H.adminLogin(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
      await page.goto(BASE + '/admin/gate', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
      await page.getByRole('button', { name: /use camera instead/i }).click(); await page.waitForTimeout(1500);
      let clicked = true; await page.getByRole('button', { name: /start camera/i }).click({ timeout: 8000 }).catch(() => { clicked = false; }); await page.waitForTimeout(4000);
      const vs = await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => ({ stream: !!v.srcObject, w: v.videoWidth })));
      check('MT-008a', 'the Start camera button on Gate Scan can be clicked (nothing covers it)', clicked, '', 'QA', 'high');
      check('MT-008b', 'Gate Scan camera starts a video stream', vs.some((v) => v.stream && v.w > 0), JSON.stringify(vs), 'QA', 'high');
      await cam.close();
    });

    // ---------------------------------------------------------------- public registration: MT-012, BUG-002, MT-014, MT-013, BUG-001
    await section('PUBLIC', async () => {
      const probe = await browser.newPage({ viewport: { width: 1100, height: 900 } });
      await probe.goto(BASE + '/register', { waitUntil: 'domcontentloaded' }); await probe.waitForSelector('.type-card', { timeout: 60000 });
      const types = (await probe.locator('.type-card').allInnerTexts()).map((t) => t.split('\n')[0].trim()); await probe.close();
      note('MT-011', 'buyer types offered publicly (a requirement question, not a defect)', types.join(' | '), 'QA');

      // BUG-002 on every buyer type: Continue is off while the form is invalid
      for (const t of types) {
        const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
        await F.toDetails(page, t);
        const dis = await page.getByRole('button', { name: 'Continue' }).isDisabled();
        const hint = await page.locator('.details-form__hint').innerText().catch(() => '');
        check('BUG-002 ' + t, 'Continue is disabled while the details are incomplete, and says what is missing', dis && /to continue, please/i.test(hint), `disabled=${dis} hint="${hint.slice(0, 80)}"`, 'UX', 'low');
        if (t === types[0]) {
          // MT-012: selected and unselected days look different
          const days = page.locator('.details-form__day');
          if ((await days.count()) > 1) {
            await days.nth(1).click(); await page.waitForTimeout(300);
            const st = await days.evaluateAll((els) => els.map((e) => ({ on: e.classList.contains('details-form__day--on'), bg: getComputedStyle(e).backgroundColor, tick: !!e.querySelector('.details-form__day-tick') })));
            const on = st.find((s) => s.on), off = st.find((s) => !s.on);
            check('MT-012', 'a selected day is clearly different from an unselected one (solid fill and a tick)', !!on && !!off && on.bg !== off.bg && on.tick && !off.tick, JSON.stringify(st), 'UX', 'low');
          } else note('MT-012', 'only one day on offer for this type', '', 'UX');
        }
        await ctx.close();
      }

      // identity step: MT-014 (buttons) and MT-013 (duplicate ID is refused here, before payment)
      const dup = sql(`SELECT TOP 1 ISNULL(NICNumber,'') + '|' + ISNULL(MobileNumber,'') FROM Visitor WHERE NICNumber IS NOT NULL AND NICNumber <> '' AND IsDeleted = 0 AND MobileNumber LIKE '+94%'`).trim().split('|');
      const paid = types.find((t) => /local and foreign|^visitor$/i.test(t)) || types[0];
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      const mobile = ukNumber();
      await F.toDetails(page, paid); await F.fillDetails(page, { country: ['united k', 'United Kingdom'], mobile, email: `qa-s10-${rnd(5)}@example.test` });
      const code = await F.sendCode(page, mobile.replace(/^0/, ''));
      await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click();
      await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
      const gen = page.getByRole('button', { name: /Generate My Pass/ });
      check('MT-014a', 'Generate My Pass is off while the identity details are incomplete, with the missing items listed', (await gen.isDisabled()) && /to continue, please/i.test(await page.locator('.identity-step__hint').innerText()), '', 'UX', 'low');
      const gap = await page.evaluate(() => { const b = [...document.querySelectorAll('.identity-step__actions button')]; return b.length === 2 ? Math.round(b[1].getBoundingClientRect().left - b[0].getBoundingClientRect().right) : -1; });
      check('MT-014b', 'the Back and Generate buttons do not touch', gap >= 8, `${gap}px apart`, 'UX', 'low');
      if (dup[0]) {
        await F.identity(page, { idType: 'nic', idNumber: dup[0], selfie: FILES.png, doc: FILES.png });
        await page.waitForTimeout(600);
        check('MT-014c', 'Generate My Pass turns on once everything is filled in', await gen.isEnabled(), '', 'UX', 'low');
        await gen.click(); await page.waitForTimeout(3500);
        const stillOnIdentity = (await page.locator('facets-identity-upload-step').count()) > 0 && (await page.locator('facets-payment-summary-card').count()) === 0;
        const msg = await page.locator('.identity-step__server-error').innerText().catch(() => '');
        check('MT-013', 'an ID that belongs to a different mobile number is refused on the Identity step (before payment), with the reason', stillOnIdentity && /different mobile|help desk|already registered/i.test(msg), `onIdentity=${stillOnIdentity} msg="${msg.slice(0, 90)}"`, 'UX', 'medium');
      } else note('MT-013', 'no registered visitor with a Sri Lankan number to clash with', '', 'QA');
      await ctx.close();

      // BUG-001: foreign buyer: the complimentary banner must not tell the visitor to go to identity verification
      const fb = types.find((t) => /foreign.*buyer/i.test(t));
      if (fb) {
        const c2 = await browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true }); const p2 = await c2.newPage();
        const m2 = ukNumber(); await F.toDetails(p2, fb); await F.fillDetails(p2, { country: ['united k', 'United Kingdom'], mobile: m2, email: `qa-s10b-${rnd(5)}@example.test` });
        const code2 = await F.sendCode(p2, m2.replace(/^0/, '')); await p2.fill('input[formcontrolname=otp]', code2); await p2.getByRole('button', { name: 'Continue' }).click();
        await p2.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
        await F.identity(p2, { idType: 'passport', idNumber: 'S10' + rnd(7), selfie: FILES.png, doc: FILES.png });
        await p2.getByRole('button', { name: /Generate My Pass/ }).click(); await p2.waitForTimeout(3500);
        const banner = await p2.locator('facets-complimentary-banner').innerText().catch(() => '');
        check('BUG-001', 'the complimentary banner no longer says to proceed to identity verification (that step is done)', !!banner && !/proceed to identity verification/i.test(banner), banner.replace(/\s+/g, ' ').slice(0, 140), 'UX', 'low');
        await c2.close();
      }
    });

    // ---------------------------------------------------------------- country-code list in front of the mobile number
    await section('DIAL', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      await F.toDetails(page, 'Visitor');
      const dial = page.locator('.details-form__dial-select mat-select');
      check('DIAL-1', 'the mobile number has a country-code list that starts on Sri Lanka (+94)', /Sri Lanka \(\+94\)/.test((await dial.innerText()).trim()), (await dial.innerText()).trim(), 'UX', 'medium');
      await dial.click(); await page.fill('.app-select__search-input', 'india'); await page.waitForTimeout(250);
      const opts = (await page.locator('mat-option').allInnerTexts()).map((o) => o.trim());
      check('DIAL-2', 'the list shows the country name and its code together, for example "India (+91)"', opts.some((o) => /^India \(\+91\)$/.test(o)), opts.join(' | ').slice(0, 100), 'UX', 'medium');
      await page.locator('mat-option', { hasText: /^\s*India \(\+91\)\s*$/ }).click(); await page.waitForTimeout(250);
      await page.fill('input[formcontrolname=firstName]', 'Dial'); await page.fill('input[formcontrolname=lastName]', 'Tester');
      await page.fill('input[formcontrolname=email]', `qa-dial-${rnd(5)}@example.test`); await page.fill('input[formcontrolname=mobile]', '98290 06604');
      await page.waitForTimeout(300);
      const sent = page.waitForRequest((r) => /otp-manager\/contact\/send/.test(r.url()), { timeout: 20000 });
      await page.getByRole('button', { name: 'Send code' }).click();
      const body = JSON.parse((await sent).postData() || '{}');
      check('DIAL-3', 'India (+91) chosen with Sri Lanka as the country: the code is requested for +919829006604 (the country code no longer has to match the country)', body.mobileNumber === '+919829006604', JSON.stringify(body.mobileNumber), 'QA', 'high');

      // typing the number in full picks the code by itself
      const p2 = await ctx.newPage(); await F.toDetails(p2, 'Visitor');
      await p2.fill('input[formcontrolname=mobile]', '+44 7700 900123'); await p2.waitForTimeout(400);
      const picked = (await p2.locator('.details-form__dial-select mat-select').innerText()).trim(); const left = await p2.inputValue('input[formcontrolname=mobile]');
      check('DIAL-4', 'a number typed in full (+44 7700 900123) selects United Kingdom (+44) and keeps only the national number', /United Kingdom \(\+44\)/.test(picked) && left.replace(/\s/g, '') === '7700900123', `${picked} | ${left}`, 'UX', 'medium');

      // the country code follows the country until the visitor picks one
      const p3 = await ctx.newPage(); await F.toDetails(p3, 'Visitor'); await F.pickCountry(p3, 'united k', 'United Kingdom'); await p3.waitForTimeout(300);
      check('DIAL-5', 'the country code follows the selected country (United Kingdom -> +44) until the visitor picks one', /United Kingdom \(\+44\)/.test((await p3.locator('.details-form__dial-select mat-select').innerText()).trim()), (await p3.locator('.details-form__dial-select mat-select').innerText()).trim(), 'UX', 'low');
      await ctx.close();

      // the member pass is not offered publicly
      const cats = await (await fetch(`${BASE}/api/public/events/${EV}/pass-categories`, { headers: { 'x-facets-event-id': EV } })).json();
      const names = (cats.data || []).map((c) => c.name);
      check('MEM-1', 'the Member pass is not offered on the public form', !names.some((n) => /member/i.test(n)), names.join(' | '), 'QA', 'high');
    });

    // ---------------------------------------------------------------- MT-016 / MT-017: kiosk
    await section('KIOSK', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' });
      await page.locator('.kiosk-idle__cta').waitFor({ timeout: 30000 }); await page.locator('.kiosk-idle__cta').click();
      await page.waitForSelector('.kiosk-type__card'); await page.locator('.kiosk-type__card', { has: page.locator('.kiosk-type__name', { hasText: /^Visitor$/ }) }).click();
      await page.waitForSelector('input[formcontrolname=mobileNumber]'); await page.waitForTimeout(800);
      const sz = await page.evaluate(() => { const i = document.querySelector('input[formcontrolname=mobileNumber]').getBoundingClientRect(); const s = document.querySelector('app-select[formcontrolname=countryId] .app-select__field'); const sr = s.getBoundingClientRect(); return { input: Math.round(i.height), select: Math.round(sr.height), inputFont: getComputedStyle(document.querySelector('input[formcontrolname=mobileNumber]')).fontSize, selectFont: getComputedStyle(s).fontSize }; });
      check('MT-016', 'the kiosk country dropdown is the same height and lettering as the text boxes beside it', Math.abs(sz.input - sz.select) <= 2 && sz.inputFont === sz.selectFont, JSON.stringify(sz), 'UX', 'low');
      note('MT-016b', 'the kiosk has no Back button on purpose (forward-only appliance, the idle timer restarts a session)', '', 'UX');
      note('MT-017', 'kiosk sells the single-day pass (LKR 3,000) by design; multi-day is a requirement decision', '', 'QA');
      await ctx.close();
    });
    note('MT-015', 'OnePay: the fake gateway is the development stand-in; the real integration is a release prerequisite', '', 'QA');
  } catch (e) { check('S10-ABORT', 'suite ran to the end', false, String(e.message).split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done('s10-qa-retest');
})();
