// Suite 17: the redesigned staff registration wizard (Visitors > Registration), walked end to end with screenshots.
// Registers one made-up visitor and takes a CASH payment at a counter. The notification function app must be stopped (the pass email/SMS are queued).
const H = require('./harness');
const { check, note, BASE, rnd, goodNic, sql } = H;
const FILES = H.makeFiles();

(async () => {
  const { browser } = await H.launch({ viewport: { width: 1440, height: 1000 } }); const ctx = browser.contexts()[0]; const p = await ctx.newPage(); const w = H.watch(p);
  const txt = async () => (await p.locator('body').innerText()).replace(/\s+/g, ' ');
  let stage = 'start';
  try {
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('W0', 'admin login', lg.ok, '', 'QA', 'critical');
    stage = 'open'; await p.goto(BASE + '/admin/visitor/register', { waitUntil: 'networkidle' }).catch(() => { }); await p.waitForTimeout(2500);

    // ---- stepper + counter step ----
    const hasCounterStep = (await p.locator('input[formcontrolname=counter]').count()) > 0;
    const labels = (await p.locator('.sw__step').allInnerTexts()).map((t) => t.replace(/[\s✓\d]+/, ' ').trim().replace(/^\d+\s*/, ''));
    check('W1', 'the redesigned stepper is shown with the step names', (await p.locator('.sw__step').count()) >= 5, labels.join(' > '), 'UX', 'high');
    check('W1b', 'the old step bar is gone', (await p.locator('.multi-steps').count()) === 0, '', 'UX', 'low');
    if (hasCounterStep) {
      await H.shotTo(p, 'w1-counter');
      await p.locator('input[formcontrolname=counter]').click(); await p.waitForTimeout(600); await p.locator('mat-option').first().click();
      await p.getByRole('button', { name: /^Next$/ }).click(); await p.waitForTimeout(2000);
    } else note('W1c', 'the user already had a counter: the Counter step was skipped', '', 'QA');

    // ---- profile ----
    stage = 'profile'; const nic = goodNic();
    check('W2', 'the Find the visitor card is shown', /Find the visitor/i.test(await txt()), '', 'UX', 'medium');
    await p.getByRole('radio', { name: /NIC/ }).check({ force: true }).catch(() => { });
    await p.fill('#sw-search', nic); await p.locator('#verify').click();
    await p.waitForSelector('#sw-first', { timeout: 20000 });
    await H.shotTo(p, 'w2-profile-empty');
    await p.fill('#sw-first', 'Wiz'); await p.fill('#sw-last', 'Test' + rnd(3));
    await p.locator('#sw-country').fill('Sri Lan'); await p.waitForTimeout(700); await p.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();
    await p.fill('#sw-mobile', '+9477' + rnd(7)); await p.fill('#sw-email', `qa.wiz.${rnd(5)}@example.com`);
    await p.setInputFiles('#file-input', FILES.png); await p.waitForTimeout(2500);
    check('W3', 'the photo cropper works inside the new layout', (await p.locator('image-cropper').count()) === 1, '', 'QA', 'medium');
    let sum = (await p.locator('.sw__summary').innerText()).replace(/\s+/g, ' ');
    check('W4', 'the summary panel shows the visitor name and the NIC as they are typed', /Wiz Test/.test(sum) && new RegExp('NIC ' + nic).test(sum), sum, 'UX', 'high');
    await H.shotTo(p, 'w3-profile-filled');
    await p.getByRole('button', { name: /^Next$/ }).click(); await p.waitForTimeout(4000);

    // ---- attachments ----
    stage = 'attachments';
    check('W5', 'Attachments step is reached', (await p.locator('.sw__attach').count()) === 1, (await txt()).slice(0, 140), 'QA', 'critical');
    await p.setInputFiles('#file-input-nic', FILES.png); await p.waitForTimeout(1500);
    await H.shotTo(p, 'w4-attachments');
    check('W6', 'an uploaded ID copy appears as a thumbnail', (await p.locator('.sw__attach .card_item img').count()) >= 1, '', 'QA', 'medium');
    await p.getByRole('button', { name: /^Next$/ }).click(); await p.waitForTimeout(3500);

    // ---- pass ----
    stage = 'pass';
    check('W7', 'Pass step is reached', /Pass category/i.test(await txt()), '', 'QA', 'critical');
    await p.locator('#sw-pass-category').click(); await p.waitForTimeout(600);
    await p.locator('mat-option', { hasText: /Visitor/ }).first().click(); await p.waitForTimeout(1500);
    const tiles = await p.locator('.sw__tile').count();
    check('W8', 'event day tiles are shown', tiles >= 2, `tiles=${tiles}`, 'QA', 'high');
    await p.locator('.sw__tile', { hasText: 'All' }).first().click().catch(() => { }); await p.waitForTimeout(1200);
    sum = (await p.locator('.sw__summary').innerText()).replace(/\s+/g, ' ');
    check('W9', 'the summary shows the pass, the days and the total (5,000 for 3 days with the multi-day price)', /Visitor/.test(sum) && /5,000/.test(sum) && /Jan/.test(sum), sum, 'QA', 'high');
    await H.shotTo(p, 'w5-pass');
    const toPavilion = p.getByRole('button', { name: /Proceed to pavilion/ });
    if (await toPavilion.count()) {
      await toPavilion.click(); await p.waitForTimeout(2500); stage = 'pavilion';
      await H.shotTo(p, 'w5b-pavilion');
      check('W9b', 'the Pavilions step is shown in the new look (this event has pavilion sessions)', (await p.locator('.sw__card', { hasText: 'Pavilions' }).count()) >= 1 && (await p.locator('.sw__step', { hasText: 'Pavilions' }).count()) === 1, '', 'UX', 'medium');
      await p.getByRole('button', { name: /Proceed to payment/ }).click(); await p.waitForTimeout(3000);
    } else await p.getByRole('button', { name: /Proceed to payment/ }).click();
    await p.waitForTimeout(3000);

    // ---- payment ----
    stage = 'payment';
    check('W10', 'Payment step shows the amount lines and Cash / Card', /Total amount to pay/i.test(await txt()) && (await p.locator('.sw__method').count()) === 2, (await txt()).slice(0, 120), 'QA', 'critical');
    await H.shotTo(p, 'w6-payment');
    await p.locator('.sw__method', { hasText: 'Card' }).click(); await p.waitForTimeout(400);
    check('W11', 'choosing Card shows the card fields', (await p.locator('#sw-last4').count()) === 1, '', 'QA', 'medium');
    await p.locator('.sw__method', { hasText: 'Cash' }).click(); await p.waitForTimeout(400);
    const confirm = p.getByRole('button', { name: /Confirm payment/ });
    check('W12', 'the button says Confirm payment', (await confirm.count()) === 1, '', 'UX', 'low');
    await confirm.click(); await p.waitForFunction(() => /Registration complete/i.test(document.body.innerText), null, { timeout: 60000 }).catch(() => { });

    // ---- registered ----
    stage = 'registered';
    const done = await txt();
    await H.shotTo(p, 'w7-registered');
    check('W13', 'the Registered screen is shown', /Registration complete/i.test(done), done.slice(0, 160), 'QA', 'critical');
    check('W14', 'it offers Generate pass and Back to visitor registration', /Generate pass/i.test(done) && /Back to visitor registration/i.test(done), '', 'QA', 'medium');
    const row = sql(`SELECT TOP 1 CAST(i.TotalAmount AS varchar(12)), CAST(i.PaymentStatus AS varchar(10)) FROM Invoice i JOIN VisitorRegistration r ON r.Id=i.VisitorRegistrationId JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic}'`).split('|');
    check('W15', 'the registration is saved and the cash payment recorded (5,000 Paid)', Number(row[0]) === 5000 && /paid/i.test(row[1] || ''), row.join('|'), 'QA', 'critical');
    const unexpected = w.failed.filter((x) => !/403 GET registrations/.test(x)); if (w.failed.length !== unexpected.length) note('W16b', 'the test user lacks the permission to list registrations (403 GET registrations): known, not caused by the restyle', '', 'QA');
    check('W16', 'no unexpected failed API calls or script errors in the whole wizard', unexpected.length === 0 && w.errors.length === 0, `failed=${w.failed.join(',')} errors=${w.errors.join(',')}`.slice(0, 260), 'QA', 'high');
  } catch (e) { await H.shotTo(p, 'w-abort'); check('W-ABORT', 'wizard walk ran to the end', false, 'stage=' + stage + ' | ' + e.message.split(String.fromCharCode(10)).slice(0, 2).join(' '), 'QA', 'high'); }
  await browser.close(); H.done();
})();
