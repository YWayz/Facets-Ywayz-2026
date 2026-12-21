// Pay (online) must reach the payment gateway page. The test never pays: it only checks where the browser is sent. Function app stopped.
const H = require('./harness'); const F = require('./flow');
const { check, rnd, goodNic, slNumber, BASE } = H; const FILES = H.makeFiles();
(async () => {
  const { browser } = await H.launch(); const page = await browser.contexts()[0].newPage();
  const calls = []; page.on('response', async (r) => { if (/registrations\/checkout/.test(r.url())) calls.push(r.status() + ' ' + r.url().split('/api/')[1].split('?')[0]); });
  try {
    const mobile = slNumber();
    await F.toDetails(page, /LKR/i);
    await F.fillDetails(page, { country: ['sri lan', 'Sri Lanka'], mobile, email: `qa.pay.${rnd(6)}@example.com` });
    const code = await F.sendCode(page, mobile.replace(/^0/, ''));
    await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
    await F.identity(page, { selfie: FILES.png, doc: FILES.png, idType: 'nic', idNumber: goodNic() });
    await page.getByRole('button', { name: /Generate My Pass/ }).click(); await page.waitForSelector('facets-payment-summary-card', { timeout: 30000 });
    await F.tickConsent(page);
    await page.getByRole('button', { name: /^Pay\s+LKR/ }).click();
    await page.waitForURL((u) => !u.toString().startsWith(BASE), { timeout: 45000 }).catch(() => { });
    const host = new URL(page.url()).host; const toast = (await page.locator('#toast-container').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
    check('G1', 'Pay sends the visitor to the payment gateway page (no "invoice not found")', host !== new URL(BASE).host && !/not found/i.test(toast), `host=${host} toast=${toast} calls=${calls.join(' | ')}`, 'QA', 'critical');
  } catch (e) { check('G-ABORT', 'ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
