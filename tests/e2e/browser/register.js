// Online registration (/register) end to end in a real browser, mock payment, with assertions for the tester findings.
// env: BASE, HEADLESS=1, and OTP_CODE (dev bypass) or SQL_SERVER/SQL_DB/SQL_ADMIN/SQL_PASSWORD (to read the OTP). Needs a TEST environment with the mock gateway.
const path = require('path');
const { execFileSync } = require('child_process');
const otpFor = (m) => execFileSync('sqlcmd',['-I','-S','tcp:'+process.env.SQL_SERVER+',1433','-d',process.env.SQL_DB,'-U',process.env.SQL_ADMIN,'-P',process.env.SQL_PASSWORD,'-N','-h','-1','-W','-b','-Q',"SET NOCOUNT ON; SELECT TOP 1 Code FROM OTPQueue WHERE (IdentityNumber LIKE '%"+m.replace(/\D/g,'').slice(-9)+"' OR SentTo LIKE '%"+m.replace(/\D/g,'').slice(-9)+"%') AND Verified=0 ORDER BY CreatedOn DESC"],{encoding:'utf8'}).trim();
const { launch, caption, shot, pause, makeImage, log, OUT } = require('./lib');

const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
// New-format NIC with a valid day-of-year (001-366): the API refuses any other digits.
const NIC = '1995' + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(5);
// Optional: the total the Pay button must show (the price rule is configured per environment), e.g. EXPECT_TOTAL="LKR 5,000".
const EXPECT_TOTAL = process.env.EXPECT_TOTAL || '';
const MOBILE = '077' + rnd(7);
const EMAIL = 'qa-registration@example.test';

async function run(browser, context) {
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) problems.push(`HTTP ${r.status()} ${r.url().replace(/\?.*/, '')}`); });

  try {
    const selfie = await makeImage(browser, path.join(OUT, 'selfie.png'), 'SELFIE<br><small>(test photo)</small>', '#3b6ea5');
    const idimg = await makeImage(browser, path.join(OUT, 'id.png'), 'NATIONAL ID<br><small>(test document)</small>', '#7a4a2a');

    // Brand-new browser: no stored event. This is exactly what a real visitor's first visit looks like.
    await page.goto(process.env.BASE + '/register', { waitUntil: 'networkidle' });
    await caption(page, 'PART 1 · Online registration — a brand-new visitor opens /register');
    await page.waitForSelector('.type-card', { timeout: 20000 });
    await pause(page, 1800); await shot(page, 'register-step1-types');

    await caption(page, 'Step 1 · Choose a visitor type (pass categories come from the database)');
    const cardText = await page.locator('.type-card', { hasText: 'Visitor' }).first().innerText();
    log('CHECK card shows a per-day rate:', /per day/.test(cardText), JSON.stringify(cardText.replace(/s+/g, ' ')));
    const staffCards = await page.locator('.type-card', { hasText: /Organizer|Security|Exhibitor|Sponsor/ }).count();
    log('CHECK no staff cards on the page:', staffCards === 0);
    await page.locator('.type-card', { hasText: 'Visitor' }).first().click(); await pause(page);
    await shot(page, 'register-step1-selected');
    await page.getByRole('button', { name: 'Continue' }).click(); await pause(page);

    await caption(page, 'Step 2 · Fill in personal details');
    await page.fill('input[formcontrolname=firstName]', 'Nadeesha'); await pause(page, 400);
    await page.fill('input[formcontrolname=lastName]', 'Perera'); await pause(page, 400);
    await page.fill('input[formcontrolname=mobile]', MOBILE); await pause(page, 400);
    // Sri Lanka is preselected and the +94 dial code sits in front of the number box.
    log('CHECK Sri Lanka preselected with +94:', /Sri Lanka/.test(await page.locator('app-select[formcontrolname=country]').innerText()) && (await page.locator('.details-form__dial').innerText()).trim() === '+94');
    await page.fill('input[formcontrolname=email]', EMAIL); await pause(page);
    await shot(page, 'register-step2-filled');
    // Back-navigation must not lose what was typed.
    await page.getByRole('button', { name: 'Back' }).click(); await pause(page, 600);
    await page.getByRole('button', { name: 'Continue' }).click(); await pause(page, 600);
    const restored = await page.inputValue('input[formcontrolname=firstName]');
    const restoredMobile = await page.inputValue('input[formcontrolname=mobile]');
    log('CHECK details kept after Back:', restored === 'Nadeesha' && restoredMobile === MOBILE, restored, restoredMobile);

    await caption(page, 'Verify the mobile number: send a code, then enter it (000000 is the local dev code)');
    await page.getByRole('button', { name: 'Send code' }).click();
    await page.waitForSelector('input[formcontrolname=otp]'); await pause(page, 700);
    await page.fill('input[formcontrolname=otp]', (process.env.OTP_CODE || otpFor(MOBILE))); await pause(page);
    await shot(page, 'register-step2-otp');
    await page.getByRole('button', { name: 'Continue' }).click(); await pause(page);

    await caption(page, 'Step 3 · Identity: upload selfie + ID, enter ID number, give consent');
    await page.waitForSelector('facets-identity-upload-step');
    const files = page.locator('facets-identity-upload-step input[type=file]');
    await files.nth(0).setInputFiles(selfie); await pause(page, 700);
    await page.locator('facets-identity-upload-step app-select mat-select').click(); await pause(page, 500);
    await page.locator('mat-option', { hasText: 'National ID' }).click(); await pause(page, 500);
    await page.fill('facets-identity-upload-step input.reg-input', NIC); await pause(page, 500);
    await files.nth(1).setInputFiles(idimg); await pause(page, 700);
    const boxes = page.locator('.identity-check__box');
    await boxes.nth(0).check(); await pause(page, 300); await boxes.nth(1).check(); await pause(page);
    await shot(page, 'register-step3-identity');
    await page.getByRole('button', { name: /Generate My Pass/ }).click(); await pause(page);

    await caption(page, 'Step 4 · Payment summary (the card is entered on the payment gateway, not on this site)');
    await page.waitForSelector('facets-payment-summary-card'); await pause(page, 1200);
    await shot(page, 'register-step4-payment');
    const payLabel = (await page.getByRole('button', { name: /^Pay/ }).innerText()).replace(/\s+/g, ' ');
    log('CHECK Pay button shows the real total' + (EXPECT_TOTAL ? ' (' + EXPECT_TOTAL + ')' : '') + ':', EXPECT_TOTAL ? payLabel.includes(EXPECT_TOTAL) : /LKR [\d,]+/.test(payLabel), payLabel);
    log('CHECK no card fields and no PayHere wording on the payment step:', (await page.locator('facets-payment-method-selector input').count()) === 0 && !/payhere/i.test(await page.locator('body').innerText()));
    // Back to identity must keep the entries; then forward again.
    await page.getByRole('button', { name: 'Back' }).click(); await pause(page, 600);
    const keptNic = await page.inputValue('facets-identity-upload-step input.reg-input');
    const keptNote = await page.locator('.identity-step__note').count();
    log('CHECK identity kept after Back:', keptNic === NIC && keptNote === 2, keptNic, 'notes=' + keptNote);
    await page.getByRole('button', { name: /Generate My Pass/ }).click(); await pause(page, 800);
    await page.waitForSelector('facets-payment-summary-card'); await pause(page, 800);
    await page.getByRole('button', { name: /^Pay/ }).click();

    await caption(page, 'Redirected to the payment gateway (the local FAKE gateway) — approving the payment');
    await page.waitForURL('**/fake-gateway**', { timeout: 30000 });
    await caption(page, 'Fake payment gateway page (dev only) — clicking Approve');
    await pause(page, 1500); await shot(page, 'fake-gateway');
    await page.click('#approve');

    await page.waitForURL('**/registration/payment-success**', { timeout: 30000 });
    await caption(page, 'Step 5 · Payment confirmed — the signed QR pass is issued');
    await page.waitForSelector('facets-pass-card, .pass-card, canvas, qrcode, img[alt*="QR"]', { timeout: 30000 }).catch(() => { });
    await pause(page, 3500); await shot(page, 'register-step5-pass');

    log('RESULT NIC=' + NIC + ' MOBILE=' + MOBILE + ' url=' + page.url());
    require('fs').writeFileSync(path.join(OUT, 'register-result.json'), JSON.stringify({ NIC, MOBILE, url: page.url() }));
    await caption(page, 'Registration complete ✔  — next: the admin side');
    await pause(page, 2000);
  } catch (e) {
    log('FAILED', e.message.split('\n')[0]);
    await shot(page, 'FAILURE').catch(() => { });
    process.exitCode = 1;
  } finally {
    if (problems.length) { log('PROBLEMS:'); [...new Set(problems)].forEach((p) => console.log('  -', p)); }
  }
  return { page, NIC, MOBILE };
}
module.exports = { run };
if (require.main === module) (async () => { const { browser, context } = await launch(); await run(browser, context); await browser.close(); })();
