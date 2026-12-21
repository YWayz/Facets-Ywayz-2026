// Suite 6: UX and accessibility review. Roles: UX architect, accessibility specialist.
// Runs axe-core (WCAG 2.1 A/AA + best practice) on every key screen at desktop and phone size, then checks keyboard operation,
// focus visibility, headings/landmarks/title/lang, touch-target size, 200% zoom reflow, reduced motion and error pages.
// env: BASE, SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD. Needs `npm i --no-save axe-core` in tests/e2e.
const H = require('./harness');
const F = require('./flow');
const { check, note, BASE, rnd, ukNumber } = H;
let AXE; try { AXE = require.resolve('axe-core/axe.min.js'); } catch { }

async function axe(page, label, role = 'A11y') {
  if (!AXE) { note('X0', 'axe-core is not installed: automated accessibility scan skipped', 'run: npm i --no-save axe-core', 'A11y', 'medium'); return []; }
  await page.addScriptTag({ path: AXE }).catch(() => { });
  const res = await page.evaluate(async () => { try { return await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }, resultTypes: ['violations'] }); } catch (e) { return { error: String(e) }; } });
  if (res.error) { note('X1 ' + label, 'axe failed to run', res.error.slice(0, 100), 'A11y'); return []; }
  const sevOf = { critical: 'high', serious: 'high', moderate: 'medium', minor: 'low' };
  for (const v of res.violations) check(`X1 ${label} ${v.id}`, `${v.help} (${v.nodes.length} element${v.nodes.length > 1 ? 's' : ''})`, false, `${v.impact}; e.g. ${v.nodes[0].target.join(' ').slice(0, 70)}; ${v.nodes[0].failureSummary.replace(/\s+/g, ' ').slice(0, 110)}`, role, sevOf[v.impact] || 'medium');
  if (!res.violations.length) check(`X1 ${label}`, 'axe finds no WCAG A/AA or best-practice violations', true, '', role);
  return res.violations;
}
async function structure(page, label) {
  const s = await page.evaluate(() => ({
    title: document.title, lang: document.documentElement.lang, h1: document.querySelectorAll('h1').length, main: document.querySelectorAll('main,[role=main]').length,
    levels: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]),
    imgsNoAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
    inputsNoLabel: [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.closest('label')).length,
    btnsNoName: [...document.querySelectorAll('button,[role=button],a')].filter((b) => !b.disabled && b.getAttribute('aria-hidden') !== 'true' && !(b.innerText || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title') && !b.querySelector('img[alt]:not([alt=""])') && !b.getAttribute('aria-labelledby')).length,
  }));
  check(`X2 ${label} title`, 'page has a meaningful <title>', s.title.length > 3 && !/^(localhost|FacetsUI|Angular)/i.test(s.title), s.title, 'A11y', 'medium');
  check(`X2 ${label} lang`, 'html lang is set', !!s.lang, s.lang || 'missing', 'A11y', 'medium');
  check(`X2 ${label} h1`, 'exactly one <h1>', s.h1 === 1, `${s.h1} h1`, 'A11y', 'medium');
  check(`X2 ${label} main`, 'has a main landmark', s.main >= 1, '' + s.main, 'A11y', 'low');
  const skips = s.levels.some((l, i) => i > 0 && l - s.levels[i - 1] > 1);
  check(`X2 ${label} headings`, 'heading levels do not skip (h1 > h2 > h3)', !skips, s.levels.join(','), 'A11y', 'low');
  check(`X2 ${label} labels`, 'every input has a label', s.inputsNoLabel === 0, `${s.inputsNoLabel} unlabeled`, 'A11y', 'high');
  check(`X2 ${label} buttons`, 'every button/link has a name', s.btnsNoName === 0, `${s.btnsNoName} unnamed`, 'A11y', 'high');
  check(`X2 ${label} alt`, 'every image has alt text', s.imgsNoAlt === 0, `${s.imgsNoAlt} without alt`, 'A11y', 'medium');
  return s;
}
async function keyboard(page, label, steps = 25) {
  const seq = []; let noRing = 0, trap = false;
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none') || e.matches(':focus-visible'); return { t: e.tagName.toLowerCase() + (e.getAttribute('type') ? ':' + e.getAttribute('type') : ''), name: (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || '').trim().slice(0, 20), ring, visible: r.width > 0 && r.height > 0, ok: r.top < innerHeight + 2000 }; });
    if (!f) continue; seq.push(f.t + (f.name ? `(${f.name})` : '')); if (!f.ring) noRing++;
    if (seq.length > 6 && seq.slice(-6).every((x) => x === seq[seq.length - 1])) { trap = true; break; }
  }
  check(`X3 ${label} focus`, 'every focused control shows a visible focus indicator', noRing === 0, `${noRing} of ${seq.length} controls had no visible ring`, 'A11y', 'high');
  // A page with a single control (kiosk start, forbidden, not found) just returns to it on every Tab: that is not a trap.
  const focusables = await page.evaluate(() => [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length);
  check(`X3 ${label} trap`, 'keyboard focus is not trapped', !trap || focusables <= 1, seq.slice(0, 8).join(' > ') + ` (${focusables} focusable)`, 'A11y', 'high');
  note(`X3 ${label}`, 'tab order', seq.slice(0, 14).join(' > '), 'A11y');
}
async function touchTargets(page, label) {
  const small = await page.evaluate(() => [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,[role=button],mat-checkbox,mat-radio-button')].map((e) => ({ r: e.getBoundingClientRect(), t: (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 18) })).filter((x) => x.r.width > 0 && x.r.height > 0 && (x.r.height < 40 || x.r.width < 40) && x.r.top < innerHeight * 3).slice(0, 8).map((x) => `${x.t} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`));
  check(`X4 ${label}`, 'touch targets on a phone are at least ~40px', small.length === 0, small.join('; '), 'UX', 'medium');
}
async function zoom(page, label) {
  await page.setViewportSize({ width: 640, height: 800 }); await page.waitForTimeout(500);   // 1280px at 200% zoom
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`X5 ${label}`, 'content reflows at 200% zoom (no sideways scrolling)', ov <= 0, `overflow ${ov}px`, 'A11y', 'medium');
  await page.setViewportSize({ width: 1280, height: 900 });
}

(async () => {
  const { browser } = await H.launch();
  try {
    const screens = [['login', '/login'], ['register-types', '/register'], ['kiosk', '/kiosk'], ['forbidden', '/forbidden'], ['not-found', '/this-page-does-not-exist-' + rnd(4)]];
    for (const [vpName, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
      const ctx = await browser.newContext({ viewport: vp, ignoreHTTPSErrors: true, hasTouch: vpName === 'phone', isMobile: vpName === 'phone' }); const page = await ctx.newPage();
      for (const [name, u] of screens) {
        await page.goto(BASE + u, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => { }); await page.waitForTimeout(1500);
        const lbl = `${name}/${vpName}`; await H.shotTo(page, 'x-' + name + '-' + vpName);
        const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        check(`X6 ${lbl}`, 'no sideways scrolling', ov <= 0, `overflow ${ov}px`, 'UX', 'medium');
        await axe(page, lbl); if (vpName === 'desktop') { await structure(page, name); await keyboard(page, name); await zoom(page, name); } else await touchTargets(page, name);
      }
      if (name404(page)) { }
      await ctx.close();
    }
    function name404() { return false; }

    // 404 page quality
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage();
      await page.goto(BASE + '/this-page-does-not-exist', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
      const t = (await page.locator('body').innerText()).trim();
      check('X7a', 'an unknown URL shows a helpful page (not blank) with a way back', t.length > 20 && (await page.getByRole('link').count() + await page.getByRole('button').count()) > 0, t.slice(0, 80).replace(/\s+/g, ' '), 'UX', 'medium');
      await ctx.close();
    }

    // the wizard steps behind the first screen (details, OTP, identity) at phone size + axe
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      const m = ukNumber();
      await F.toDetails(page, 'Local and Foreign'); await axe(page, 'register-details/phone'); await touchTargets(page, 'register-details');
      await F.fillDetails(page, { country: ['united k', 'United Kingdom'], mobile: m, email: `qa-ux-${rnd(5)}@example.test` });
      const code = await F.sendCode(page, m); await axe(page, 'register-otp/phone');
      await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForSelector('facets-identity-upload-step');
      await axe(page, 'register-identity/phone'); await touchTargets(page, 'register-identity');
      // error messages: is the first invalid field announced / focused?
      // Generate is switched off while the step is incomplete; the line saying what is missing is a status message screen readers announce.
      await page.waitForTimeout(600);
      const live = await page.evaluate(() => !!document.querySelector('.identity-step__hint[role=status], [aria-live],[role=alert]'));
      check('X8a', 'what is missing is announced to screen readers (role=status / aria-live / role=alert)', live, '', 'A11y', 'medium');
      const focusMoved = await page.evaluate(() => { const e = document.activeElement; return e && e !== document.body && !/button/i.test(e.tagName); });
      note('X8b', 'after a failed submit, keyboard focus moves to the first problem', String(focusMoved), 'A11y');
      await ctx.close();
    }
    // desktop: wizard keyboard-only journey
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('.type-card', { timeout: 60000 });
      const cards = page.locator('.type-card'); const focusable = await cards.first().evaluate((e) => e.tabIndex >= 0 || /button|a/i.test(e.tagName) || !!e.querySelector('button,a,input'));
      check('X9a', 'the visitor-type cards can be chosen with the keyboard', focusable, '', 'A11y', 'high');
      await page.evaluate(() => { const m = matchMedia('(prefers-reduced-motion: reduce)'); return m.matches; });
      await ctx.close();
    }
    // reduced motion + dark / forced colours do not break layout
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', colorScheme: 'dark', forcedColors: 'active' }); const page = await ctx.newPage();
      await page.goto(BASE + '/register', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
      check('X10', 'forced-colours / dark / reduced-motion mode still shows the visitor types', (await page.locator('.type-card').count()) > 0, '', 'A11y', 'low'); await H.shotTo(page, 'x10-forced-colors'); await ctx.close();
    }
    // admin pages
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage();
      const lg = await H.adminLogin(page, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
      if (lg.ok) for (const [name, u] of [['dashboard', '/admin/dashboard'], ['visitors', '/admin/visitor/visitor-management'], ['staff-register', '/admin/visitor/register'], ['pass-verification', '/admin/visitor/pass-verification/event'], ['team-members', '/admin/team-member'], ['team-create', '/admin/team-member/create'], ['reports', '/admin/report'], ['users', '/admin/user-management']]) {
        await page.goto(BASE + u, { waitUntil: 'networkidle' }).catch(() => { }); await page.waitForTimeout(1800);
        await axe(page, 'admin-' + name); await structure(page, 'admin-' + name); await keyboard(page, 'admin-' + name, 18); await zoom(page, 'admin-' + name);
      } else check('X11', 'admin login for the accessibility scan', false, lg.url, 'QA', 'high');
      await ctx.close();
    }
  } catch (e) { check('X-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
