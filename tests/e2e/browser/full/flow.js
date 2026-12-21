// Shared steps of the public /register wizard, used by the registration and upload suites.
const H = require('./harness');
const { BASE, otpFor } = H;

async function pickCountry(page, term, label) {
  await page.locator('app-select[formcontrolname=country] mat-select').click();
  await page.waitForSelector('.app-select__search-input');
  await page.fill('.app-select__search-input', term); await page.waitForTimeout(250);
  // exact match: 'India' must not pick 'British Indian Ocean Territory'
  const exact = new RegExp('^\\s*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$');
  await page.locator('mat-option').filter({ hasText: exact }).first().click(); await page.waitForTimeout(250);
}
async function toDetails(page, typeText) {
  await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.type-card', { timeout: 60000 });
  await page.locator('.type-card', { hasText: typeText }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('facets-registration-details-form'); await page.waitForTimeout(600);
}
async function fillDetails(page, d) {
  await page.fill('input[formcontrolname=firstName]', d.first ?? 'QA'); await page.fill('input[formcontrolname=lastName]', d.last ?? 'Buyer');
  if (d.country) await pickCountry(page, d.country[0], d.country[1]);
  await page.fill('input[formcontrolname=mobile]', d.mobile); await page.fill('input[formcontrolname=email]', d.email);
}
async function sendCode(page, digits) {
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.waitForSelector('input[formcontrolname=otp]', { timeout: 20000 });
  await page.waitForTimeout(2000);
  return otpFor(digits);
}
async function identity(page, { idType, idNumber, selfie, doc }) {
  await page.waitForSelector('facets-identity-upload-step', { timeout: 20000 });
  await page.locator('facets-identity-upload-step app-select mat-select').click();
  await page.locator('mat-option', { hasText: idType === 'nic' ? 'National ID' : 'Passport' }).click();
  await page.fill('facets-identity-upload-step input.reg-input', idNumber);
  const f = page.locator('facets-identity-upload-step input[type=file]');
  if (selfie) await f.nth(0).setInputFiles(selfie); if (doc) await f.nth(1).setInputFiles(doc);
  const bx = page.locator('.identity-check__box'); await bx.nth(0).check(); await bx.nth(1).check();
}
/** The consent tick box on the payment step (required before Pay / Pay at event / Continue). */
async function tickConsent(page) { const c = page.locator('.reg-consent__box'); if (await c.count()) await c.check(); }
module.exports = { tickConsent, pickCountry, toDetails, fillDetails, sendCode, identity };
