// Suite 22: choosing the event days, and days that have already passed, on every registration screen.
//  The event days are set to yesterday / today / tomorrow before the run, so one of the three has "already passed".
//  A. the server: the quote offers only today and tomorrow; a past day is refused (quote, kiosk registration)
//  B. the kiosk: day buttons on the Details step (only the days still ahead), the total follows, the last day cannot be un-chosen,
//     the Pay step shows the days, the registration carries exactly those days; a free pass has days too; a day refused on payment sends the visitor back to choose
//  C. the public /register form offers only the days still ahead
//  D. the staff registration wizard (Visitors > Registration) does not offer a day that has passed
// env: BASE (http://localhost:4200 for a local run), API (https://localhost:7160), SQL_SERVER / SQL_DB (+ SQL_TRUSTED=1 for a local SQL Server).
// A local database only: the suite changes the event's days.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const H = require('./harness'); const F = require('./flow');
const { check, note, BASE, OUT, sql, rnd, goodNic } = H;
const API = process.env.API || BASE.replace(/\/$/, '') + '/api';
const FILES = H.makeFiles();
const GOOD = { x: 0.3, y: 0.27, width: 0.4, height: 0.3, rightEye: { x: 0.42, y: 0.36 }, leftEye: { x: 0.58, y: 0.36 }, nose: { x: 0.5, y: 0.42 } };

// ---- set the event days: yesterday, today, tomorrow (UTC midnights, as the app stores them) ----
const EVENT = sql("SELECT TOP 1 CAST(Id AS varchar(40)) FROM Event WHERE Status='Active' ORDER BY CreatedOn DESC").trim();
const ids = sql(`SELECT CAST(Id AS varchar(40)) FROM EventDate WHERE EventId='${EVENT}' ORDER BY Date`).split(/\s+/).filter(Boolean);
if (ids.length !== 3) { console.error('The suite needs an event with exactly 3 days; found ' + ids.length); process.exit(2); }
ids.forEach((id, i) => sql(`UPDATE EventDate SET Date = DATEADD(day, ${i - 1}, CAST(CAST(SYSUTCDATETIME() AS date) AS datetimeoffset)) WHERE Id='${id}'`));
const day = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d; };
const lbl = (n) => day(n).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });   // "15 Dec"
const [PAST, TODAY, TOMORROW] = ids.map((x) => x.toLowerCase());

async function api(page, method, p, o = {}) {
  const r = await page.request.fetch(API + '/' + p, { method, headers: { 'x-facets-event-id': EVENT, ...(o.headers || {}) }, ...(o.multipart ? { multipart: o.multipart } : {}), failOnStatusCode: false, ignoreHTTPSErrors: true });
  return { status: r.status(), json: await r.json().catch(() => null) };
}

async function openKiosk(browser, o = {}) {
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, ignoreHTTPSErrors: true, serviceWorkers: 'block', permissions: ['camera'] });
  const page = await context.newPage(); const w = H.watch(page);
  await page.addInitScript(() => {
    window.print = () => { };
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let n = 0;
    setInterval(() => { x.fillStyle = '#7a8da6'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#c9a98a'; x.fillRect(470 + (n % 20), 180, 340, 400); n++; }, 66);
    const stream = c.captureStream(15); navigator.mediaDevices.getUserMedia = async () => stream.clone();
    window.__facetsFaceStub = () => [{ x: 0.3, y: 0.27, width: 0.4, height: 0.3, rightEye: { x: 0.42, y: 0.36 }, leftEye: { x: 0.58, y: 0.36 }, nose: { x: 0.5, y: 0.42 } }];
    try { localStorage.setItem('facets.kiosk.camera', JSON.stringify({ limits: { minBrightness: 0, maxBrightness: 255 } })); } catch { }
  });
  return { context, page, w };
}
async function kioskToDetails(page, typeText) {
  await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' });
  await page.locator('.kiosk-idle__cta').waitFor({ timeout: 30000 }); await page.locator('.kiosk-idle__cta').click();
  await page.waitForSelector('.kiosk-type__card');
  await page.locator('.kiosk-type__card', typeText ? { hasText: typeText } : {}).first().click();
  await page.waitForSelector('input[formcontrolname=firstName]');
}
async function kioskFillDetails(page, o = {}) {
  await page.fill('input[formcontrolname=firstName]', 'Dayqa'); await page.fill('input[formcontrolname=lastName]', 'Testperson');
  await page.fill('input[formcontrolname=mobileNumber]', o.mobile ?? ('0771' + rnd(6)));
  await page.locator('app-select[formcontrolname=countryId] mat-select').click();
  await page.locator('mat-option', { hasText: o.country || 'Sri Lanka' }).first().click();
  await page.fill('input[formcontrolname=email]', 'dayqa@example.com');
}
const dayButtons = (page) => page.locator('.kiosk-days__day:not(.kiosk-days__day--all)');
const totalText = async (page) => (await page.locator('.kiosk-days__total').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const probe = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();

  // ================= A. the server =================
  const cats = (await api(probe, 'GET', `public/events/${EVENT}/pass-categories`)).json?.data ?? [];
  const visitor = cats.find((c) => /^Visitor$/i.test(c.name)); const buyer = cats.find((c) => /Foreign - Buyer/i.test(c.name));
  note('A0', 'event days set to (yesterday, today, tomorrow)', `${lbl(-1)}, ${lbl(0)}, ${lbl(1)}`, 'QA');
  let q = (await api(probe, 'GET', `public/events/${EVENT}/pass-categories/${visitor.id}/quote`)).json?.data;
  check('A1', 'the price quote offers only the days still ahead (today and tomorrow), not yesterday', !!q && q.availableDays?.length === 2 && !q.availableDays.some((d) => d.id.toLowerCase() === PAST) && q.availableDays.every((d) => d.selected), JSON.stringify((q?.availableDays || []).map((d) => d.date.slice(0, 10))), 'QA', 'critical');
  check('A2', 'both days: the multi-day cap applies (LKR 5,000); one day: LKR 3,000', q?.amount === 5000 && (await api(probe, 'GET', `public/events/${EVENT}/pass-categories/${visitor.id}/quote?days=${TOMORROW}`)).json?.data?.amount === 3000, `${q?.amount}`, 'QA', 'high');
  const qPast = await api(probe, 'GET', `public/events/${EVENT}/pass-categories/${visitor.id}/quote?days=${PAST}`);
  check('A3', 'a quote for a day that has passed is refused', qPast.status >= 400, `${qPast.status} ${JSON.stringify(qPast.json?.errors || qPast.json).slice(0, 120)}`, 'QA', 'high');
  const countries = (await api(probe, 'GET', 'lookups/countries')).json?.data ?? (await api(probe, 'GET', 'public/lookups/countries')).json?.data ?? [];
  const sl = countries.find((c) => /Sri Lanka/i.test(c.value ?? c.name));
  const post = (dayId) => api(probe, 'POST', 'kiosk/registrations', { multipart: { VisitorIdentityType: 'NIC', NICNumber: goodNic(), CountryId: sl?.key ?? sl?.id, FirstName: 'Day', LastName: 'Check', MobileNumber: '+9477' + rnd(7), Email: 'daycheck@example.com', PassCategoryId: visitor.id, 'EventDateIDs[0]': dayId, 'Files[0].Key': 'ProfileImage', 'Files[0].Value': { name: 's.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(FILES.png) } } });
  const refused = await post(PAST);
  check('A4', 'the kiosk registration refuses a day that has passed ("A selected day has already passed")', refused.status === 400 && /already passed/i.test(JSON.stringify(refused.json)), `${refused.status} ${JSON.stringify(refused.json?.errors || refused.json).slice(0, 140)}`, 'QA', 'critical');
  check('A5', 'and nothing is created for the refused request', sql("SELECT COUNT(*) FROM Visitor WHERE Email='daycheck@example.com'").trim() === '0', '', 'QA', 'high');

  // ================= B. the kiosk =================
  {
    const { context, page, w } = await openKiosk(browser);
    try {
      let regBody = null;
      // the request is read in a route (the page's own request event does not expose a body that contains files)
      await page.route('**/api/kiosk/registrations', async (route) => { const rq = route.request(); if (rq.method() === 'POST') regBody = rq.postData() || ''; await route.continue(); });
      await kioskToDetails(page, /Visitor/);
      await page.waitForSelector('.kiosk-days__day', { timeout: 15000 }).catch(() => { });
      const labels = (await dayButtons(page).allInnerTexts()).map((s) => s.replace(/[\s✓]+/g, ' ').trim());
      note('B0', 'day buttons on the kiosk', labels.join(' | '), 'QA');
      check('B1', 'the kiosk offers a day selector with only the days still ahead (today and tomorrow), not yesterday', labels.length === 2 && labels[0].includes(lbl(0)) && labels[1].includes(lbl(1)) && !labels.some((l) => l.includes(lbl(-1))), labels.join(' | '), 'QA', 'critical');
      check('B2', 'both are chosen to begin with and the total follows: "Total for 2 days: LKR 5,000"', /Total for 2 days: LKR 5,000/.test(await totalText(page)), await totalText(page), 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k22-kiosk-days.png') });
      await dayButtons(page).nth(0).click();
      await page.waitForFunction(() => /Total for 1 day: LKR 3,000/.test(document.querySelector('.kiosk-days__total')?.innerText || ''), null, { timeout: 8000 }).catch(() => { });
      check('B3', 'un-choosing a day changes the total ("Total for 1 day: LKR 3,000")', /Total for 1 day: LKR 3,000/.test(await totalText(page)), await totalText(page), 'QA', 'high');
      await dayButtons(page).nth(1).click(); await page.waitForTimeout(600);
      check('B4', 'the last chosen day cannot be removed (one day always stays)', await page.locator('.kiosk-days__day--on:not(.kiosk-days__day--all)').count() === 1, '', 'QA', 'high');
      await page.locator('.kiosk-days__day--all').click(); await page.waitForTimeout(1200);
      check('B5', '"All days" chooses both again', /Total for 2 days/.test(await totalText(page)), await totalText(page), 'QA', 'medium');
      await dayButtons(page).nth(0).click(); await page.waitForTimeout(1200);   // keep tomorrow only
      await kioskFillDetails(page);
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-id'); await page.fill('.kiosk-id input.kiosk-input--mono', goodNic());
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 60000 });
      await page.getByRole('button', { name: /Use this photo/ }).click();
      await page.waitForSelector('.kiosk-pay');
      const paySummary = (await page.locator('.kiosk-pay__summary').innerText()).replace(/\s+/g, ' ');
      check('B6', 'the Pay step shows the day chosen and the amount for it (LKR 3,000)', paySummary.includes(lbl(1)) && !paySummary.includes(lbl(0)) && /3,000/.test(paySummary), paySummary, 'QA', 'high');
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.waitForFunction(() => /Registration complete|badge|Thank you|success/i.test(document.body.innerText) || document.querySelector('.kiosk-success'), null, { timeout: 60000 }).catch(() => { });
      const sent = (regBody || '').match(/name="EventDateIDs\[\d+\]"\r?\n\r?\n([0-9a-f-]{36})/gi) || [];
      const sentIds = sent.map((s) => s.slice(-36).toLowerCase());
      check('B7', 'the registration carries exactly the day chosen (tomorrow) and never the day that passed', sentIds.length === 1 && sentIds[0] === TOMORROW, sentIds.join(','), 'QA', 'critical');
      const stored = sql(`SELECT STRING_AGG(CAST(s.EventDateId AS varchar(40)), ',') FROM VisitorAttendanceSchedule s JOIN VisitorRegistration r ON r.Id=s.VisitorRegistrationId JOIN Visitor v ON v.Id=r.VisitorId WHERE v.FirstName='Dayqa' AND r.CreatedOn > DATEADD(minute,-5,SYSDATETIMEOFFSET()) AND s.Cancelled=0`).toLowerCase();
      check('B8', 'and the registration is saved for that one day only', stored.trim() === TOMORROW, stored, 'QA', 'critical');
    } catch (e) { check('B-ERR', 'kiosk paid walk ran', false, e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'k22-b-err.png') }).catch(() => { }); }
    const bad = w.failed.filter((f) => !/403 GET registrations/.test(f));
    check('B9', 'no failed calls or script errors', w.errors.length === 0 && bad.length === 0, `errors=${w.errors.join(',')} failed=${bad.join(',')}`.slice(0, 200), 'QA', 'high');
    await context.close();
  }

  // ---- B-2: a free pass has days too
  {
    const { context, page } = await openKiosk(browser);
    try {
      await kioskToDetails(page, /Buyer/);
      await page.waitForSelector('.kiosk-days__day', { timeout: 15000 }).catch(() => { });
      check('B10', 'the free Foreign - Buyer pass also offers the days still ahead', await dayButtons(page).count() === 2 && /Complimentary for 2 days/.test(await totalText(page)), await totalText(page), 'QA', 'high');
    } catch (e) { check('B10-ERR', 'ran', false, e.message.split('\n')[0]); }
    await context.close();
  }

  // ---- B-3: a day refused at payment sends the visitor back to choose again
  {
    const { context, page } = await openKiosk(browser);
    try {
      await page.route('**/api/kiosk/registrations', async (route) => {
        const req = route.request();
        if (req.method() !== 'POST' || !req.postData()) return route.continue();
        // pretend the chosen day went by while the visitor was filling the form: send the day that has passed instead
        const body = req.postData().replace(/(name="EventDateIDs\[0\]"\r?\n\r?\n)[0-9a-f-]{36}/i, `$1${PAST}`);
        route.continue({ postData: body });
      });
      await kioskToDetails(page, /Visitor/);
      await page.waitForSelector('.kiosk-days__day', { timeout: 15000 });
      await kioskFillDetails(page);
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-id'); await page.fill('.kiosk-id input.kiosk-input--mono', goodNic());
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 60000 }); await page.getByRole('button', { name: /Use this photo/ }).click();
      await page.waitForSelector('.kiosk-pay');
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.getByRole('button', { name: /Choose my days/ }).waitFor({ timeout: 20000 }).catch(() => { });
      const t = (await page.locator('.kiosk-pay').innerText()).replace(/\s+/g, ' ');
      check('B11', 'a day refused at payment is explained on the Pay step with a "Choose my days" button', /already passed/i.test(t) && await page.getByRole('button', { name: /Choose my days/ }).count() === 1, t.slice(0, 200), 'QA', 'high');
      await page.getByRole('button', { name: /Choose my days/ }).click();
      await page.waitForSelector('.kiosk-days__day', { timeout: 15000 });
      check('B12', 'it goes back to the details step with the days still ahead to choose from', await dayButtons(page).count() === 2, '', 'QA', 'high');
    } catch (e) { check('B11-ERR', 'ran', false, e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'k22-b11-err.png') }).catch(() => { }); }
    await context.close();
  }

  // ================= C. the public registration form =================
  {
    const context = await browser.newContext({ viewport: { width: 1100, height: 1000 }, ignoreHTTPSErrors: true });
    const page = await context.newPage();
    try {
      await F.toDetails(page, /LKR/);
      await page.waitForSelector('.details-form__day', { timeout: 15000 }).catch(() => { });
      const labels = (await page.locator('.details-form__day').allInnerTexts()).map((s) => s.replace(/[\s✓]+/g, ' ').trim());
      check('C1', 'the public form offers only the days still ahead (not the day that passed)', labels.length === 2 && labels[0].includes(lbl(0)) && labels[1].includes(lbl(1)), labels.join(' | '), 'QA', 'critical');
    } catch (e) { check('C-ERR', 'public form ran', false, e.message.split('\n')[0]); }
    await context.close();
  }

  // ================= D. the staff registration wizard =================
  {
    const user = H.createStaffUser('qa.days', ['all', 'visitor.registration.on.site', 'visitor.update.on.site', 'visitor.view', 'visitorRegistration.register', 'visitorRegistration.manage.visitor'], { eventId: EVENT });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
    const page = await context.newPage(); const w = H.watch(page);
    let stage = 'login';
    try {
      const lg = await H.adminLogin(page, user.username, user.password); check('D0', 'staff login', lg.ok, lg.url, 'QA', 'critical');
      stage = 'open'; await page.goto(BASE + '/admin/visitor/register', { waitUntil: 'networkidle' }).catch(() => { }); await page.waitForTimeout(2500);
      if (await page.locator('input[formcontrolname=counter]').count()) {
        await page.locator('input[formcontrolname=counter]').click(); await page.waitForTimeout(600); await page.locator('mat-option').first().click();
        await page.getByRole('button', { name: /^Next$/ }).click(); await page.waitForTimeout(2000);
      }
      stage = 'profile'; const nic = goodNic();
      await page.getByRole('radio', { name: /NIC/ }).check({ force: true }).catch(() => { });
      await page.fill('#sw-search', nic); await page.locator('#verify').click(); await page.waitForSelector('#sw-first', { timeout: 20000 });
      await page.fill('#sw-first', 'Wizday'); await page.fill('#sw-last', 'Test' + rnd(3));
      await page.locator('#sw-country').fill('Sri Lan'); await page.waitForTimeout(700); await page.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();
      await page.fill('#sw-mobile', '+9477' + rnd(7)); await page.fill('#sw-email', `qa.wizday.${rnd(5)}@example.com`);
      await page.setInputFiles('#file-input', FILES.png); await page.waitForTimeout(2500);
      await page.getByRole('button', { name: /^Next$/ }).click(); await page.waitForTimeout(4000);
      stage = 'attachments'; await page.setInputFiles('#file-input-nic', FILES.png); await page.waitForTimeout(1500);
      await page.getByRole('button', { name: /^Next$/ }).click(); await page.waitForTimeout(3500);
      stage = 'pass';
      await page.locator('#sw-pass-category').click(); await page.waitForTimeout(600);
      await page.locator('mat-option', { hasText: /Visitor/ }).first().click(); await page.waitForTimeout(1800);
      const tiles = (await page.locator('.sw__tile').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
      note('D0b', 'day tiles in the staff wizard', tiles.join(' | '), 'QA');
      const dayTiles = tiles.filter((t) => !/^All/.test(t));
      check('D1', 'the staff wizard offers only the days still ahead (today and tomorrow), not the day that passed', dayTiles.length === 2 && dayTiles[0].includes(day(0).getUTCDate().toString().padStart(2, '0')) && !tiles.join(' ').includes(day(-1).getUTCDate().toString().padStart(2, '0') + ' ' + day(-1).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })), tiles.join(' | '), 'QA', 'critical');
      await page.screenshot({ path: path.join(OUT, 'k22-wizard-days.png') });
      await page.locator('.sw__tile', { hasText: 'All' }).first().click().catch(() => { }); await page.waitForTimeout(1200);
      const sum = (await page.locator('.sw__summary').innerText()).replace(/\s+/g, ' ');
      check('D2', '"All" chooses the two days and the total is LKR 5,000 (not three days)', /5,000/.test(sum) && !sum.includes(lbl(-1).replace(/^0/, '')), sum, 'QA', 'high');
      await page.locator('.sw__tile', { hasText: 'All' }).first().click().catch(() => { }); await page.waitForTimeout(800);
      await page.locator('.sw__tile').filter({ hasNotText: 'All' }).last().click(); await page.waitForTimeout(1000);
      const sum1 = (await page.locator('.sw__summary').innerText()).replace(/\s+/g, ' ');
      check('D3', 'choosing one day gives LKR 3,000', /3,000/.test(sum1), sum1, 'QA', 'high');
    } catch (e) { check('D-ABORT', 'wizard ran to the pass step', false, 'stage=' + stage + ' | ' + e.message.split('\n')[0], 'QA', 'high'); await page.screenshot({ path: path.join(OUT, 'k22-wizard-err.png') }).catch(() => { }); }
    await context.close();
  }

  await browser.close();
  H.done();
})();
