// Suite 11: the old online form's features that the new /register form must keep: Pay at Event, the consent tick box, the blacklist check,
// the optional address and company fields. env as for s2 (BASE, SQL_*). The notification function app must be stopped.
const H = require('./harness');
const F = require('./flow');
const { check, note, BASE, rnd, goodNic, ukNumber, slNumber, sql } = H;
const FILES = H.makeFiles();
const identity = (page, o) => F.identity(page, { selfie: FILES.png, doc: FILES.png, ...o });

/** Walks the wizard up to the payment summary (stops there). */
async function toSummary(browser, o) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 1000 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage(); const r = { page, ctx, stage: 'start' };
  await F.toDetails(page, o.type);
  r.hasCompany = (await page.locator('input[formcontrolname=company]').count()) > 0;
  r.hasAddress = (await page.locator('input[formcontrolname=address]').count()) > 0;
  await F.fillDetails(page, o);
  if (o.address) await page.fill('input[formcontrolname=address]', o.address);
  const code = await F.sendCode(page, o.mobile.replace(/^0/, ''));
  await page.fill('input[formcontrolname=otp]', code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
  await identity(page, o);
  await page.getByRole('button', { name: /Generate My Pass/ }).click();
  await page.waitForTimeout(3000);
  r.text = await page.locator('body').innerText();
  r.stage = (await page.locator('facets-payment-summary-card').count()) ? 'summary' : 'refused';
  return r;
}

(async () => {
  const { browser } = await H.launch();
  try {
    const probe = await browser.newPage({ viewport: { width: 1100, height: 900 } });
    await probe.goto(BASE + '/register', { waitUntil: 'domcontentloaded' }); await probe.waitForSelector('.type-card', { timeout: 60000 });
    const cards = (await probe.locator('.type-card').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    await probe.close();
    const paidType = /LKR/i;                       // the card that shows a price
    const buyerType = cards.some((t) => /complimentary|free/i.test(t)) ? /Complimentary|Free/i : null;
    note('P0', 'types offered', cards.join(' || '), 'QA');

    // ---- local visitor, paid pass: consent + Pay at event ----
    const nic = goodNic(); const mobile = slNumber(); const email = `qa.payatevent.${rnd(6)}@example.com`;
    const a = await toSummary(browser, { type: paidType, country: ['sri lan', 'Sri Lanka'], mobile, email, idType: 'nic', idNumber: nic, address: '45/55 Conway Road, Colombo' });
    check('P1a', 'the details form offers Company and Address', a.hasCompany && a.hasAddress, `company=${a.hasCompany} address=${a.hasAddress}`, 'QA', 'medium');
    check('P1b', 'a local visitor reaches the payment summary', a.stage === 'summary', a.text.slice(0, 200), 'QA', 'high');
    if (a.stage === 'summary') {
      const p = a.page;
      const consent = (await p.locator('.reg-consent__text').innerText().catch(() => '')).replace(/\s+/g, ' ');
      check('P2a', 'consent wording covers data processing and sharing with sponsors and trade partners', /processing of my above personal data/.test(consent) && /sponsors and trade partners/.test(consent), consent.slice(0, 160), 'QA', 'high');
      check('P2b', 'the consent names the event year (2027), not a fixed old year', /2027/.test(consent) && !/2025/.test(consent), consent.slice(0, 160), 'QA', 'medium');
      const payAt = p.getByRole('button', { name: /Pay at event/i }); const payNow = p.getByRole('button', { name: /^Pay\s+LKR/ });
      check('P3a', 'Pay at event is offered', (await payAt.count()) === 1, '', 'QA', 'high');
      check('P3b', 'Pay at event and Pay are both off until the consent is ticked', (await payAt.isDisabled()) && (await payNow.isDisabled()), '', 'QA', 'high');
      await F.tickConsent(p); await p.waitForTimeout(400);
      check('P3c', 'both turn on once the consent is ticked', (await payAt.isEnabled()) && (await payNow.isEnabled()), '', 'QA', 'high');
      await payAt.click();
      await p.waitForSelector('.reg-page__pay-later', { timeout: 40000 }).catch(() => { });
      const t = await p.locator('body').innerText();
      check('P4a', 'Pay at event: the visitor is told they are registered, the amount to pay and to bring their ID', /You are registered/i.test(t) && /LKR/.test(t) && /NIC or passport/i.test(t), t.replace(/\s+/g, ' ').slice(0, 220), 'QA', 'high');
      check('P4b', 'Pay at event: no pass or payment gateway is shown', !/fake-gateway|Download/i.test(p.url() + t), p.url(), 'QA', 'high');
      await H.shotTo(p, 'p4-pay-at-event');
      const row = sql(`SELECT TOP 1 CAST(r.Status AS varchar(20)), ISNULL(r.PassToken,'none'), (SELECT COUNT(*) FROM Invoice i WHERE i.VisitorRegistrationId=r.Id) FROM VisitorRegistration r JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic}'`).split('|');
      note('P4c', 'registration row (status | pass token | invoices)', row.join(' | ').slice(0, 120), 'QA');
      check('P4d', 'Pay at event: a registration exists, with no invoice and no pass yet (the counter takes the payment)', row.length === 3 && row[2] === '0' && row[1] === 'none', row.join('|').slice(0, 120), 'QA', 'high');
      // same person tries again: told they are already registered, no second registration
      const b = await toSummary(browser, { type: paidType, country: ['sri lan', 'Sri Lanka'], mobile, email, idType: 'nic', idNumber: nic });
      await F.tickConsent(b.page);
      let again = b.stage;
      if (b.stage === 'summary') {
        await b.page.getByRole('button', { name: /Pay at event/i }).click(); await b.page.waitForTimeout(4000);
        again = (await b.page.locator('body').innerText()).replace(/\s+/g, ' ');
      }
      const regs = sql(`SELECT COUNT(*) FROM VisitorRegistration r JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic}'`);
      check('P4e', 'registering the same ID again does not create a second registration', regs === '1', `registrations=${regs} | ${String(again).slice(0, 140)}`, 'QA', 'high');
      await b.ctx.close();

      // ---- blacklisted: refused at the identity check, before payment ----
      sql(`UPDATE Visitor SET VisitorStatus='BlackListed' WHERE NICNumber='${nic}'`);
      const c = await toSummary(browser, { type: paidType, country: ['sri lan', 'Sri Lanka'], mobile, email, idType: 'nic', idNumber: nic });
      check('P5a', 'a blacklisted visitor is stopped before the payment step, with a clear message', c.stage === 'refused' && /cannot be registered|help desk/i.test(c.text), c.text.replace(/\s+/g, ' ').slice(-200), 'Security', 'high');
      await c.ctx.close();
    }
    await a.ctx.close();

    // ---- free pass: nothing to pay at the event, consent still asked ----
    if (buyerType) {
      const d = await toSummary(browser, { type: buyerType, country: ['united k', 'United Kingdom'], mobile: ukNumber(), email: `qa.buyer.${rnd(6)}@example.com`, idType: 'passport', idNumber: 'B' + rnd(8) });
      if (d.stage === 'summary') {
        check('P6a', 'free buyer pass: no Pay at event button', (await d.page.getByRole('button', { name: /Pay at event/i }).count()) === 0, '', 'QA', 'high');
        check('P6b', 'free buyer pass: the consent is still asked', (await d.page.locator('.reg-consent__box').count()) === 1, '', 'QA', 'high');
        const cont = d.page.locator('facets-complimentary-banner button');
        await cont.click({ force: true }).catch(() => { }); await d.page.waitForTimeout(1500);
        check('P6c', 'free buyer pass: Continue does nothing until the consent is ticked', (await d.page.locator('facets-pass-card, .pass-card').count()) === 0, '', 'QA', 'high');
      } else note('P6', 'buyer registration not reachable', d.text.slice(0, 160), 'QA');
      await d.ctx.close();
    }
  } catch (e) { check('P-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
