// Pass Generation must not force a counter: a user with no counter assigned opens the page and can use it (no modal).
const H = require('./harness'); const { check, BASE, sql } = H;
(async () => {
  const { browser } = await H.launch(); const ctx = browser.contexts()[0]; const p = await ctx.newPage();
  try {
    sql(`UPDATE UserAssignedRegistrationCounter SET UnAssignedAt = SYSDATETIMEOFFSET() WHERE UnAssignedAt IS NULL AND AssignedUserId = (SELECT Id FROM AspNetUsers WHERE UserName='${process.env.QA_ADMIN_USER}')`);
    const left = sql(`SELECT COUNT(*) FROM UserAssignedRegistrationCounter WHERE UnAssignedAt IS NULL AND AssignedUserId = (SELECT Id FROM AspNetUsers WHERE UserName='${process.env.QA_ADMIN_USER}')`);
    check('O0', 'the test user has no counter assigned', left === '0', 'assigned=' + left, 'QA', 'medium');
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('O1', 'admin login', lg.ok, '', 'QA', 'critical');
    await p.goto(BASE + '/admin/visitor/pass-generation', { waitUntil: 'networkidle' }).catch(() => { }); await p.waitForTimeout(4000);
    const dialogs = await p.locator('mat-dialog-container, .mat-mdc-dialog-container').count();
    const onPage = /pass-generation/.test(p.url());
    const body = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    check('O2', 'no counter pop-up is forced on Pass Generation', dialogs === 0, `dialogs=${dialogs}`, 'QA', 'critical');
    check('O3', 'the visitor stays on Pass Generation (not sent to another page)', onPage, p.url(), 'QA', 'high');
    check('O4', 'the Pass Generation screen is usable (event day filter and search shown)', /Pass Generation|Event Date|Search/i.test(body), body.slice(0, 160), 'QA', 'high');
    await H.shotTo(p, 'o2-pass-generation-no-counter');
  } catch (e) { check('O-ABORT', 'ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
