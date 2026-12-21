// Self-service kiosk (/kiosk) end to end in a real browser: details, ID photo, selfie, mock card terminal, badge print, badge size.
// env: BASE, HEADLESS=1. Needs a TEST environment (open mode with KioskSecurity EventId/CounterId, mock terminal).
const path = require('path');
const { caption, shot, pause, makeImage, log, OUT } = require('./lib');

const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
// A new-format NIC the API accepts: year + day-of-year (001-366) + 5 digits. Random digits would often fail the day-of-year check.
const nic = () => '19' + rnd(2) + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(5);

async function run(browser, context) {
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('response', async (r) => { if (r.status() >= 400 && r.url().includes('/api/')) { let b = ''; try { b = (await r.text()).slice(0, 300); } catch { } problems.push(`HTTP ${r.status()} ${r.url().replace(/\?.*/, '')} ${b}`); } });
  // The real kiosk prints silently (Chrome --kiosk-printing). Here we just record that printing was requested.
  await page.addInitScript(() => { window.print = () => { window.__printCalls = (window.__printCalls || 0) + 1; }; });

  const NIC = nic();
  // Defaults suit a local setup with no SMS/email credentials. On a copy that has real SMS/email settings use test values you own
  // or that cannot deliver, e.g. KIOSK_COUNTRY="United Kingdom" KIOSK_MOBILE=07700900123 KIOSK_EMAIL=qa-kiosk@example.com.
  const MOBILE = process.env.KIOSK_MOBILE || '071' + rnd(7);
  const COUNTRY = process.env.KIOSK_COUNTRY || 'Sri Lanka';
  const EMAIL = process.env.KIOSK_EMAIL || 'qa-kiosk@example.test';
  try {
    const idimg = await makeImage(browser, path.join(OUT, 'kiosk-id.png'), 'NATIONAL ID<br><small>(kiosk test document)</small>', '#5a3a7a');

    await page.goto(process.env.BASE + '/kiosk', { waitUntil: 'networkidle' });
    await caption(page, 'PART 2 · Self-service kiosk — just a web page, no setup or provisioning needed');
    await page.locator('.kiosk-idle__cta').waitFor({ timeout: 20000 });
    await pause(page, 2000); await shot(page, 'kiosk-idle');
    await page.locator('.kiosk-idle__cta').click(); await pause(page);

    await caption(page, 'Kiosk step 1 · Select the pass');
    await page.waitForSelector('.kiosk-type__card'); await pause(page, 1200); await shot(page, 'kiosk-type');
    await page.locator('.kiosk-type__card', { has: page.locator('.kiosk-type__name', { hasText: /^Visitor$/ }) }).click(); await pause(page);

    await caption(page, 'Kiosk step 2 · Visitor types in their details');
    await page.fill('input[formcontrolname=firstName]', 'Kasun'); await pause(page, 400);
    await page.fill('input[formcontrolname=lastName]', 'Fernando'); await pause(page, 400);
    await page.fill('input[formcontrolname=mobileNumber]', MOBILE); await pause(page, 400);
    await page.locator('app-select[formcontrolname=countryId] mat-select').click(); await pause(page, 500);
    await page.locator('mat-option', { hasText: COUNTRY }).first().click(); await pause(page, 500);
    await page.fill('input[formcontrolname=email]', EMAIL); await pause(page);
    await shot(page, 'kiosk-details');
    await page.getByRole('button', { name: /Continue/ }).click(); await pause(page);

    await caption(page, 'Kiosk step 3 · ID number + photo of the ID document');
    await page.waitForSelector('.kiosk-id'); await pause(page, 600);
    await page.fill('.kiosk-id input.kiosk-input--mono', NIC); await pause(page, 500);
    await page.locator('.kiosk-id input[type=file]').setInputFiles(idimg); await pause(page, 1000);
    await shot(page, 'kiosk-id');
    await page.getByRole('button', { name: /Continue/ }).click(); await pause(page);

    await caption(page, 'Kiosk step 4 · Selfie from the kiosk camera (a fake test camera here)');
    await page.waitForSelector('.app-webcam-capture__shutter', { timeout: 20000 }); await pause(page, 2500);
    await shot(page, 'kiosk-selfie-live');
    await page.click('.app-webcam-capture__shutter'); await pause(page, 1200);
    await shot(page, 'kiosk-selfie-preview');
    await page.getByRole('button', { name: /Use this photo/ }).click(); await pause(page);

    await caption(page, 'Kiosk step 5 · Payment at the card terminal (simulated terminal locally)');
    await page.waitForSelector('.kiosk-pay'); await pause(page, 1500); await shot(page, 'kiosk-payment');
    await page.getByRole('button', { name: /Start payment/ }).click(); await pause(page, 600);
    await shot(page, 'kiosk-payment-waiting');

    await page.waitForSelector('.kiosk-success', { timeout: 40000 });
    await caption(page, 'Payment approved → registration confirmed → badge is printed automatically');
    await pause(page, 2500); await shot(page, 'kiosk-success');
    const printCalls = await page.evaluate(() => window.__printCalls || 0);
    log('print requested', printCalls, 'time(s)');

    const badge = await page.evaluate(() => {
      const el = document.querySelector('.kiosk-badge-print');
      return el ? { text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 200), hasQr: !!el.querySelector('canvas,img,qrcode'), html: el.innerHTML.slice(0, 300) } : null;
    });
    log('badge element:', JSON.stringify(badge));
    // Show what comes out of the badge printer (print stylesheet).
    await caption(page, 'This is the badge that goes to the printer (print layout, with the signed QR)');
    await page.emulateMedia({ media: 'print' }); await pause(page, 1800);
    const cs = await page.evaluate(() => {
      const el = document.querySelector('.kiosk-badge-print');
      const c = getComputedStyle(el); const r = el.getBoundingClientRect();
      const chain = []; for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); chain.push(`${n.tagName.toLowerCase()}.${n.className.toString().split(' ')[0]} vis=${s.visibility} disp=${s.display} pos=${s.position} ov=${s.overflow} h=${Math.round(n.getBoundingClientRect().height)}`); }
      return { display: c.display, visibility: c.visibility, position: c.position, bg: c.backgroundColor, rect: [r.x, r.y, r.width, r.height], chain };
    });
    log('print computed:', JSON.stringify(cs));
    await shot(page, 'kiosk-badge-print-layout');
    if (process.env.HEADLESS === '1') {
      // Real-size check: a 85.6 x 54 mm card at 96 css-px/in, rendered at 6x (~576 dpi).
      const fs = require('fs'); const path = require('path');
      await page.pdf({ path: path.join(__dirname, 'shots', 'badge.pdf'), preferCSSPageSize: true, printBackground: true });
      await page.setViewportSize({ width: 324, height: 204 });
      await page.waitForTimeout(500);
      const dim = await page.evaluate(() => { const q = document.querySelector('.kiosk-badge-print__qr canvas'); const r = q.getBoundingClientRect(); const b = document.querySelector('.kiosk-badge-print').getBoundingClientRect(); return { qrMm: [r.width / 96 * 25.4, r.height / 96 * 25.4], cardMm: [b.width / 96 * 25.4, b.height / 96 * 25.4], scrollH: document.documentElement.scrollHeight }; });
      log('badge size mm:', JSON.stringify(dim));
      const ctx2 = page.context();
      const pngBuf = await page.screenshot({ type: 'png' });
      fs.writeFileSync(path.join(__dirname, 'shots', 'badge-card.png'), pngBuf);
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await pause(page, 2500);
    await page.emulateMedia({ media: 'screen' });
    log('RESULT kiosk NIC=' + NIC + ' printCalls=' + printCalls);
  } catch (e) {
    log('FAILED (kiosk)', e.message.split('\n')[0]);
    await shot(page, 'FAILURE-kiosk').catch(() => { });
    process.exitCode = 1;
  } finally {
    if (problems.length) { log('PROBLEMS (kiosk):'); [...new Set(problems)].forEach((p) => console.log('  -', p)); }
  }
  return { page, NIC };
}
module.exports = { run };
if (require.main === module) (async () => { const { launch } = require('./lib'); const { browser, context } = await launch(); await run(browser, context); await browser.close(); })();
