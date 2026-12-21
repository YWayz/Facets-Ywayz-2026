// Suite 15: the self-service kiosk (/kiosk) in a real browser with a fake camera, on the 1920x1080 touchscreen layout.
//  A. the whole journey: pass, details, ID, camera (preview, capture, retake), card terminal (the test copy's fake terminal), badge, stored data, signed QR
//  B. mistakes are caught on the step where they are made (NIC, mobile, email); a foreign number typed nationally is sent in international format
//  C. a refusal by the server (already registered) is shown on the screen with a way back; no dead end
//  D. camera denied: a message and a retry button
//  E. the card terminal: declined / timed out / cancelled, a failed status call, and a long wait without touching the screen (no reset while paying)
//  F. a double tap sends one registration; the price shown is what is charged; the payment is recorded once when polls overlap
//  G. the printed badge: CR80 landscape, one page, QR 40 mm
// env: BASE (a test host), SQL_*, QA_ADMIN_USER / QA_ADMIN_PASSWORD (for the gate scan). The test copy's notification function app must be stopped
// (a kiosk registration sends the visitor an email and an SMS); clear the queues afterwards.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const H = require('./harness');
const { check, note, BASE, OUT } = H;
const FILES = H.makeFiles();
const VP = { width: 1920, height: 1080 };
const INV = '22222222-2222-2222-2222-222222222222', REG = '11111111-1111-1111-1111-111111111111';

async function openKiosk(opts = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: opts.noCamera ? [] : ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  // serviceWorkers blocked: the app's service worker would otherwise serve requests itself and hide them from the route mocks below.
  const context = await browser.newContext({ viewport: VP, ignoreHTTPSErrors: true, serviceWorkers: 'block', permissions: opts.noCamera ? [] : ['camera'] });
  const page = await context.newPage();
  const w = H.watch(page);
  w.posts = 0; w.starts = 0;
  if (opts.noCamera) await page.addInitScript(() => { window.__noSyntheticCamera = true; });
  page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/kiosk\/registrations$/.test(r.url())) w.posts++; if (/\/terminal\/start$/.test(r.url())) w.starts++; });
  await page.addInitScript(() => {
    window.print = () => { window.__printCalls = (window.__printCalls || 0) + 1; };
    // A synthetic camera (a canvas stream): the suite then does not depend on headless Chrome's fake camera, which sometimes drops out by itself.
    if (!window.__noSyntheticCamera) {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = '#7a8da6'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#c9a98a'; x.fillRect(470 + (n % 20), 180, 340, 400); n++; }, 66);
      const stream = c.captureStream(15);
      navigator.mediaDevices.getUserMedia = async () => stream.clone();
    }
    // The fake camera has no face: stand in for the face finder with a face that is right (centred, right size, straight), and accept any light.
    window.__faceNow = { x: 0.3, y: 0.27, width: 0.4, height: 0.3, rightEye: { x: 0.42, y: 0.36 }, leftEye: { x: 0.58, y: 0.36 }, nose: { x: 0.5, y: 0.42 } };
    window.__facetsFaceStub = () => (window.__faceNow ? [window.__faceNow] : []);
    try { localStorage.setItem('facets.kiosk.camera', JSON.stringify({ limits: { minBrightness: 0, maxBrightness: 255 } })); } catch { }
  });
  return { browser, context, page, w };
}
const apiErrors = (w) => w.failed.filter((f) => !/^40[0-9] POST kiosk\/registrations/.test(f));
const bodyText = (page, sel) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, ' ').trim()).catch(() => '');

/** Walks the kiosk up to the step named by `until` ('type' | 'details' | 'id' | 'selfie' | 'pay'); returns when that step is on screen. */
async function journey(page, o = {}) {
  const until = o.until || 'pay';
  await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' });
  await page.locator('.kiosk-idle__cta').waitFor({ timeout: 30000 });
  await page.locator('.kiosk-idle__cta').click();
  await page.waitForSelector('.kiosk-type__card');
  if (until === 'type') return;
  await (o.type ? page.locator('.kiosk-type__card', { hasText: o.type }) : page.locator('.kiosk-type__card').first()).click();
  await page.waitForSelector('input[formcontrolname=firstName]');
  if (until === 'details') return;
  await page.fill('input[formcontrolname=firstName]', o.first || 'Kioskqa');
  await page.fill('input[formcontrolname=lastName]', o.last || 'Testperson');
  await page.fill('input[formcontrolname=mobileNumber]', o.mobile ?? ('0771' + H.rnd(6)));
  await page.locator('app-select[formcontrolname=countryId] mat-select').click();
  await page.locator('mat-option', { hasText: o.country || 'Sri Lanka' }).first().click();
  await page.fill('input[formcontrolname=email]', o.email ?? 'kioskqa@example.com');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForSelector('.kiosk-id');
  if (until === 'id') return;
  await page.fill('.kiosk-id input.kiosk-input--mono', o.nic ?? H.goodNic());
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForSelector('.kiosk-selfie');
  if (until === 'selfie') return;
  await takeSelfie(page);
  if (o.type && /Foreign - Buyer/.test(o.type)) return;   // complimentary: registered straight away, no pay step
  await page.waitForSelector('.kiosk-pay');
}
async function takeSelfie(page) {
  // the face is right, so the kiosk counts down and takes the photo by itself
  await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 45000 });
  await page.getByRole('button', { name: /Use this photo/ }).click();
}
/** Mocks the kiosk registration + terminal calls. `statuses` is the sequence the status poll returns ('ERR' aborts that call). */
async function mockPay(page, statuses) {
  let i = 0; const st = { polls: 0, starts: 0, cancels: 0, posts: 0 };
  const ok = (r, data, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  await page.route('**/api/kiosk/registrations**', async (r) => {
    const u = r.request().url(), m = r.request().method();
    if (u.endsWith('/status')) { st.polls++; const s = statuses[Math.min(i++, statuses.length - 1)]; if (s === 'ERR') return r.abort('connectionfailed'); return ok(r, { status: s, registrationFinalised: false }); }
    if (u.endsWith('/terminal/start')) { st.starts++; return ok(r, { sessionId: 's' + st.starts, invoiceId: INV, amount: 5000 }); }
    if (u.endsWith('/cancel')) { st.cancels++; return r.fulfill({ status: 204 }); }
    if (u.includes('staff-assist')) return r.continue();
    if (m === 'POST') { st.posts++; return ok(r, { registrationId: REG, visitorId: REG, invoiceId: INV, amount: 5000, requiresPayment: true }, 201); }
    return r.continue();
  });
  return st;
}
const regRow = (nic) => H.sql(`SELECT TOP 1 CONCAT(vr.Status,'|',i.PaymentStatus,'|',CAST(i.TotalAmount AS varchar(20)),'|',(SELECT COUNT(*) FROM Payment p WHERE p.InvoiceId=i.Id),'|',(SELECT STRING_AGG(AttachmentType,',') FROM VisitorDocument d WHERE d.VisitorId=v.Id),'|',CASE WHEN vr.PassToken IS NULL THEN 'noToken' ELSE 'token' END)
  FROM Visitor v JOIN VisitorRegistration vr ON vr.VisitorId=v.Id LEFT JOIN Invoice i ON i.VisitorRegistrationId=vr.Id WHERE v.NICNumber='${nic}' ORDER BY vr.CreatedOn DESC`).trim();

(async () => {
  // ================= A. the whole journey =================
  {
    const { browser, page, w } = await openKiosk();
    const nic = H.goodNic();
    try {
      await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' });
      check('A1', 'the kiosk start screen appears with the touch-to-start button', await page.locator('.kiosk-idle__cta').waitFor({ timeout: 30000 }).then(() => true, () => false), '', 'QA', 'high');
      await page.locator('.kiosk-idle__cta').click();
      await page.waitForSelector('.kiosk-type__card');
      const cards = await page.locator('.kiosk-type__card').count();
      check('A2', 'the pass choices are listed', cards >= 1, `${cards} pass types`, 'QA', 'high');
      await page.locator('.kiosk-type__card').first().click();
      await page.fill('input[formcontrolname=firstName]', 'Kioskqa'); await page.fill('input[formcontrolname=lastName]', 'Testperson');
      await page.fill('input[formcontrolname=mobileNumber]', '0771' + H.rnd(6));
      await page.locator('app-select[formcontrolname=countryId] mat-select').click();
      await page.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();
      await page.fill('input[formcontrolname=email]', 'kioskqa@example.com');
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-id');
      await page.fill('.kiosk-id input.kiosk-input--mono', nic);
      check('A2b', 'the ID step asks only for the type and number (no document upload)', await page.locator('.kiosk-id input[type=file]').count() === 0, '', 'QA', 'high');
      await page.getByRole('button', { name: /Continue/ }).click();

      // the camera: the preview is a canvas, the kiosk says when it is right, counts down and takes the photo
      await page.waitForSelector('.kiosk-selfie__picture', { timeout: 45000 });
      await page.waitForFunction(() => /Perfect|Hold still/i.test(document.querySelector('.kiosk-selfie')?.innerText || ''), null, { timeout: 45000 }).catch(() => { });
      const live = await page.evaluate(() => { const c = document.querySelector('.kiosk-selfie__picture'); const s = document.querySelector('.kiosk-selfie__stage'); if (!c || !s) return null; const r = c.getBoundingClientRect(), sr = s.getBoundingClientRect(); return { cw: c.width, ch: c.height, vh: Math.round(r.height), sh: Math.round(sr.height), ratio: Math.round(sr.width / sr.height * 100) / 100 }; });
      check('A3', 'the camera preview is shown in a tall (3:4) frame', !!live && Math.abs(live.ratio - 0.75) < 0.02, JSON.stringify(live), 'QA', 'high');
      check('A4', 'the preview fills its frame', !!live && Math.abs(live.vh - live.sh) <= 2, JSON.stringify(live), 'UX', 'low');
      await page.screenshot({ path: path.join(OUT, 'k15-selfie-live.png') });
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 45000 });
      const shot1 = await page.evaluate(() => { const i = document.querySelector('.kiosk-selfie__preview img'); return [i.naturalWidth, i.naturalHeight]; });
      check('A5', 'the photo is taken by itself and shown, tall (3:4) and large enough to print sharp', shot1[0] > 300 && Math.abs(shot1[0] / shot1[1] - 0.75) < 0.02, shot1.join('x'), 'QA', 'high');
      await page.getByRole('button', { name: /Retake/ }).click();
      await page.waitForSelector('.kiosk-selfie__picture', { state: 'visible' });
      check('A6', 'Retake brings the live camera back', await page.locator('.kiosk-selfie__stage:not(.kiosk-selfie__stage--hidden)').count() === 1, '', 'QA', 'high');
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 45000 });
      await page.getByRole('button', { name: /Use this photo/ }).click();

      await page.waitForSelector('.kiosk-pay');
      const shown = await bodyText(page, '.kiosk-pay__summary');
      await page.screenshot({ path: path.join(OUT, 'k15-pay.png') });
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.waitForSelector('.kiosk-success', { timeout: 40000 });
      check('A7', 'payment on the terminal leads to the success screen', true, '', 'QA', 'high');
      await page.waitForTimeout(1500);
      const prints = await page.evaluate(() => window.__printCalls || 0);
      check('A8', 'the badge print is requested on success', prints >= 1, `${prints} print call(s)`, 'QA', 'high');
      const badge = await page.evaluate(() => { const b = document.querySelector('.kiosk-badge-print'); return b ? { text: b.innerText.replace(/\s+/g, ' '), qr: !!b.querySelector('canvas') } : null; });
      check('A9', 'the badge carries the name, the pass type and a QR', !!badge && /Kioskqa Testperson/.test(badge.text) && badge.qr, badge ? badge.text.slice(0, 120) : 'no badge', 'QA', 'high');

      const row = regRow(nic).split('|');
      check('A10', 'the registration is Confirmed and paid, with one payment and a pass token', row[0] === 'Confirmed' && row[1] === 'Paid' && row[3] === '1' && row[5] === 'token', row.join('|'), 'QA', 'high');
      check('A11', 'the photo is stored against the visitor (and no ID document is asked for)', /ProfileImage/.test(row[4] || '') && !/NIC/.test(row[4] || ''), row[4], 'QA', 'high');
      const charged = Number(row[2]);
      const amountOnScreen = Number((shown.match(/LKR\s*([\d,]+)/) || [])[1]?.replace(/,/g, ''));
      check('A12', 'the amount shown on the pay screen is the amount charged', amountOnScreen === charged, `screen "${shown.slice(0, 60)}" vs invoice ${charged}`, 'QA', 'high');

      // the QR is the signed pass token the gate accepts
      const tok = H.sql(`SELECT TOP 1 vr.PassToken FROM Visitor v JOIN VisitorRegistration vr ON vr.VisitorId=v.Id WHERE v.NICNumber='${nic}'`).trim();
      const badgeToken = tok;
      const api = browser.contexts()[0].request;
      const login = await H.loginRetry((m, p2, o) => api.fetch(BASE + '/api/' + p2, { method: m, data: o?.json, failOnStatusCode: false }).then(async (r) => ({ status: r.status(), body: await r.text() })), process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
      const bearer = JSON.parse(login.body || '{}')?.data?.bearerToken;
      if (bearer && badgeToken) {
        const sc = await api.fetch(BASE + '/api/gate/scan', { method: 'POST', headers: { Authorization: 'Bearer ' + bearer, 'x-facets-event-id': '77D32DDB-D3E9-4EA2-C002-08DF09F52193' }, data: { token: badgeToken, direction: 'In', gateName: 'QA Kiosk Gate' }, failOnStatusCode: false });
        const t = await sc.text();
        check('A13', 'the kiosk pass token is a signed pass the gate recognises (valid, or valid on another day)', sc.status() === 200 && /Valid|NotValidToday/i.test(t) && !/Invalid|Tamper/i.test(t), `${sc.status()} ${t.slice(0, 120)}`, 'QA', 'high');
      } else note('A13', 'gate scan skipped', 'QA_ADMIN_USER / QA_ADMIN_PASSWORD missing or no token');

      // G. print layout (the same success page)
      await page.emulateMedia({ media: 'print' }); await page.waitForTimeout(600);
      await page.setViewportSize({ width: 324, height: 204 }); await page.waitForTimeout(500);
      const dim = await page.evaluate(() => { const q = document.querySelector('.kiosk-badge-print__qr canvas').getBoundingClientRect(); const b = document.querySelector('.kiosk-badge-print').getBoundingClientRect(); return { qr: q.width / 96 * 25.4, card: [b.width / 96 * 25.4, b.height / 96 * 25.4] }; });
      check('G1', 'printed badge is a landscape CR80 card (85.6 x 54 mm) with a 40 mm QR', Math.abs(dim.card[0] - 85.6) < 1 && Math.abs(dim.card[1] - 54) < 1 && Math.abs(dim.qr - 40) < 0.5, JSON.stringify(dim), 'QA', 'medium');
      await page.setViewportSize(VP);
      const pdf = path.join(OUT, 'k15-badge.pdf'); await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
      const raw = fs.readFileSync(pdf, 'latin1'); const box = (raw.match(/\/MediaBox\s*\[([^\]]*)\]/) || [])[1]?.trim().split(/\s+/).map(Number) || [];
      const pages = (raw.match(/\/Type\s*\/Page[^s]/g) || []).length;
      check('G2', 'the print job is one page at the card size', pages === 1 && Math.abs(box[2] / 72 * 25.4 - 85.6) < 1 && Math.abs(box[3] / 72 * 25.4 - 54) < 1, `${pages} page(s), ${box.join(' ')}`, 'QA', 'medium');
      await page.emulateMedia({ media: 'screen' });
    } catch (e) { check('A-ERR', 'the kiosk journey ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); await H.shotTo(page, 'k15-A-error'); }
    check('A14', 'no script errors and no failed API calls during the journey', w.errors.length === 0 && apiErrors(w).length === 0, [...w.errors, ...apiErrors(w)].join(' | '), 'QA', 'medium');
    await browser.close();
  }

  // ================= B. mistakes are caught where they are made =================
  {
    const { browser, page, w } = await openKiosk();
    try {
      await journey(page, { until: 'id' });
      await page.fill('.kiosk-id input.kiosk-input--mono', '123');
      await page.getByRole('button', { name: /Continue/ }).click(); await page.waitForTimeout(500);
      check('B1', 'a wrong NIC is refused on the ID step, with a message', await page.locator('.kiosk-id').count() === 1 && /valid NIC/i.test(await bodyText(page, '.kiosk-id')), await bodyText(page, '.kiosk-id').then((t) => t.slice(0, 160)), 'QA', 'high');
      await page.getByRole('button', { name: /^Passport$/ }).click();
      await page.fill('.kiosk-id input.kiosk-input--mono', 'N1234567');
      await page.getByRole('button', { name: /Continue/ }).click();
      check('B2', 'a passport number is accepted on the ID step', await page.locator('.kiosk-selfie').waitFor({ timeout: 8000 }).then(() => true, () => false), '', 'QA', 'medium');
    } catch (e) { check('B-ERR', 'NIC check ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    const { browser, page } = await openKiosk();
    try {
      await journey(page, { until: 'details' });
      let countrySet = false;
      const fillAndContinue = async (mobile, email) => {
        await page.fill('input[formcontrolname=firstName]', 'A'); await page.fill('input[formcontrolname=lastName]', 'B');
        await page.fill('input[formcontrolname=mobileNumber]', mobile);
        if (!countrySet) { await page.locator('app-select[formcontrolname=countryId] mat-select').click(); await page.locator('mat-option', { hasText: 'Sri Lanka' }).first().click(); countrySet = true; }
        await page.fill('input[formcontrolname=email]', email);
        await page.getByRole('button', { name: /Continue/ }).click(); await page.waitForTimeout(400);
        return page.locator('.kiosk-details').count();
      };
      check('B3', 'a mobile number with letters is refused on the details step', (await fillAndContinue('12ab', '')) === 1 && /digits only/i.test(await bodyText(page, '.kiosk-details')), await bodyText(page, '.kiosk-details').then((t) => t.slice(0, 200)), 'QA', 'high');
      check('B4', 'an email like a@b is refused on the details step', (await fillAndContinue('0771234567', 'a@b')) === 1, '', 'QA', 'high');
    } catch (e) { check('B-ERR2', 'details checks ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    // a foreign visitor typing the national number: sent in international format and accepted
    const { browser, page, w } = await openKiosk();
    const nic = H.goodNic();
    try {
      let sent = '';
      page.on('request', (r) => { if (r.method() === 'POST' && /\/api\/kiosk\/registrations$/.test(r.url())) { const b = r.postData() || ''; sent = (b.match(/name="MobileNumber"\r?\n\r?\n([^\r\n]*)/) || [])[1] || ''; } });
      await journey(page, { country: 'United Kingdom', mobile: '07700900' + H.rnd(3), nic, email: 'kioskuk@example.com' });
      await page.getByRole('button', { name: /Start payment/ }).click();
      const okk = await page.waitForSelector('.kiosk-success', { timeout: 40000 }).then(() => true, () => false);
      const stored = H.sql(`SELECT TOP 1 MobileNumber FROM Visitor WHERE Email='kioskuk@example.com' ORDER BY CreatedOn DESC`).trim();
      check('B5', 'a UK visitor typing the national mobile number is registered and stored in international format (+44...)', okk && /^\+447700900/.test(stored), `stored="${stored}" success=${okk}`, 'QA', 'high');
    } catch (e) { check('B-ERR3', 'UK number journey ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= C. the server refuses: shown on screen, with a way back =================
  {
    const { browser, page, w } = await openKiosk();
    const nic = H.goodNic();
    try {
      await journey(page, { nic });
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.waitForSelector('.kiosk-success', { timeout: 40000 });
      await page.getByRole('button', { name: /^Done$/ }).click();
      // the same person registers again: already registered
      await journey(page, { nic });
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.waitForFunction(() => /already registered/i.test(document.querySelector('.kiosk-pay')?.innerText || ''), null, { timeout: 45000 }).catch(() => { });
      const msg = await bodyText(page, '.kiosk-pay');
      check('C1', 'a visitor who is already registered sees the reason ON the screen (not only a corner toast)', /already registered/i.test(msg), msg.slice(0, 200), 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k15-already-registered.png') });
      check('C2', 'the screen offers a way back to the ID step and a way to start again', await page.getByRole('button', { name: /Check my ID number/ }).count() === 1 && await page.getByRole('button', { name: /Start again/ }).count() === 1, '', 'QA', 'high');
      await page.getByRole('button', { name: /Check my ID number/ }).click(); await page.waitForSelector('.kiosk-id');
      const prefilled = await page.inputValue('.kiosk-id input.kiosk-input--mono');
      check('C3', 'going back keeps the typed ID number', prefilled === nic, prefilled, 'QA', 'medium');
      const nic2 = H.goodNic();
      await page.fill('.kiosk-id input.kiosk-input--mono', nic2);
      await page.getByRole('button', { name: /Continue/ }).click();
      check('C4', 'after correcting the ID the visitor goes straight back to payment (the photo is kept)', await page.waitForSelector('.kiosk-pay', { timeout: 8000 }).then(() => true, () => false), '', 'QA', 'high');
      await page.getByRole('button', { name: /Start payment/ }).click();
      check('C5', 'the corrected registration completes', await page.waitForSelector('.kiosk-success', { timeout: 40000 }).then(() => true, () => false), '', 'QA', 'high');
    } catch (e) { check('C-ERR', 'refusal journey ran', false, e.message.split('\n')[0], 'QA', 'high'); await H.shotTo(page, 'k15-C-error'); }
    await browser.close();
  }

  // ================= D. camera denied =================
  {
    const { browser, page } = await openKiosk({ noCamera: true });
    try {
      await journey(page, { until: 'selfie' });
      await page.waitForTimeout(2500);
      const t = await bodyText(page, '.kiosk-selfie');
      check('D1', 'with the camera blocked the visitor sees a clear message', /camera could not be started/i.test(t), t.slice(0, 200), 'QA', 'high');
      check('D2', 'and a button to try the camera again, plus a word about asking staff (no dead end)', await page.getByRole('button', { name: /Try the camera again/ }).count() === 1 && /member of staff/i.test(t), '', 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k15-camera-denied.png') });
    } catch (e) { check('D-ERR', 'camera-denied step ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= E. the card terminal =================
  for (const status of ['Declined', 'TimedOut', 'Cancelled']) {
    const { browser, page, w } = await openKiosk();
    try {
      const st = await mockPay(page, ['Pending', status]);
      await journey(page, {});
      await page.getByRole('button', { name: /Start payment/ }).click();
      await page.getByRole('button', { name: /Try again/ }).waitFor({ timeout: 15000 });
      const msg = await bodyText(page, '.kiosk-pay');
      const want = { Declined: /declined/i, TimedOut: /timed out/i, Cancelled: /cancelled/i }[status];
      check('E1-' + status, `${status}: a clear message and a Try again button`, want.test(msg), msg.slice(60, 220), 'QA', 'high');
      await page.getByRole('button', { name: /Try again/ }).click(); await page.waitForTimeout(800);
      check('E2-' + status, `${status}: Try again opens a new payment on the same registration (one registration only)`, st.starts === 2 && st.posts === 1, `starts ${st.starts}, registrations ${st.posts}`, 'QA', 'high');
    } catch (e) { check('E-ERR-' + status, 'terminal ' + status, false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    const { browser, page } = await openKiosk();
    try {
      const st = await mockPay(page, ['Pending']);
      await journey(page, {});
      await page.getByRole('button', { name: /Start payment/ }).click(); await page.waitForTimeout(800);
      await page.getByRole('button', { name: /Cancel payment/ }).click(); await page.waitForTimeout(800);
      const polls = st.polls; await page.waitForTimeout(7000);
      check('E3', 'Cancel payment stops the terminal, shows the cancelled message and stops asking', st.cancels === 1 && /cancelled/i.test(await bodyText(page, '.kiosk-pay')) && st.polls === polls, `cancels ${st.cancels}, polls ${polls}->${st.polls}`, 'QA', 'high');
    } catch (e) { check('E-ERR3', 'cancel ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    const { browser, page } = await openKiosk();
    try {
      const st = await mockPay(page, ['Pending', 'ERR', 'Pending', 'Pending']);
      await journey(page, {});
      await page.getByRole('button', { name: /Start payment/ }).click(); await page.waitForTimeout(11000);
      check('E4', 'one failed status call does not abandon the payment (still waiting, no second payment opened)', await page.locator('.kiosk-pay__spinner').count() === 1 && st.starts === 1 && st.polls >= 3, `waiting ${await page.locator('.kiosk-pay__spinner').count()}, starts ${st.starts}, polls ${st.polls}`, 'QA', 'high');
    } catch (e) { check('E-ERR4', 'failed poll ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    // the visitor is at the card terminal and does not touch the screen for longer than the 90-second inactivity limit
    const { browser, page } = await openKiosk();
    try {
      const st = await mockPay(page, ['Pending']);
      await journey(page, {});
      await page.getByRole('button', { name: /Start payment/ }).click(); await page.waitForTimeout(1500);
      await page.waitForTimeout(98000);
      const still = await page.locator('.kiosk-pay__spinner').count();
      check('E5', 'waiting for the card for 98 seconds without a touch does NOT reset the kiosk', still === 1 && await page.locator('.kiosk-idle__cta').count() === 0, `waiting spinner ${still}, polls ${st.polls}`, 'QA', 'critical');
    } catch (e) { check('E-ERR5', 'long wait ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    const { browser, page } = await openKiosk();
    try {
      await journey(page, { until: 'details' });
      await page.fill('input[formcontrolname=firstName]', 'Idle'); await page.waitForTimeout(95000);
      check('E6', 'a half-finished session is wiped after 90 seconds without a touch', await page.locator('.kiosk-idle__cta').count() === 1 && await page.locator('input[formcontrolname=firstName]').count() === 0, '', 'QA', 'medium');
    } catch (e) { check('E-ERR6', 'inactivity ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    // staff assistance chosen before any card attempt used to do nothing at all
    const { browser, page } = await openKiosk();
    try {
      await journey(page, {});
      await page.getByRole('button', { name: /Staff assistance/ }).click();
      const f = page.locator('.kiosk-pay__staff input'); await f.nth(0).fill('x'); await f.nth(1).fill('y'); await f.nth(2).fill('REF1');
      await page.getByRole('button', { name: /Record payment/ }).click();
      await page.waitForFunction(() => /Manual payment|sign-in|staff/i.test([...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText).join(' ')) || !!document.querySelector('.kiosk-success'), null, { timeout: 12000 }).catch(() => { });
      const toast = await page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText.replace(/\s+/g, ' ')).join('|'));
      const regs = H.sql(`SELECT COUNT(*) FROM Visitor v JOIN VisitorRegistration vr ON vr.VisitorId=v.Id WHERE v.Email='kioskqa@example.com' AND vr.CreatedOn > DATEADD(minute,-2,SYSDATETIMEOFFSET())`).trim();
      check('E7', 'staff assistance before any card attempt reacts (registration created, a message shown), not silence', Number(regs) >= 1 && /staff|sign-in|Manual payment|not available/i.test(toast), `registrations in the last 2 min: ${regs}; message: ${toast.slice(0, 160)}`, 'QA', 'high');
    } catch (e) { check('E-ERR7', 'staff assist ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= F. double tap, price, overlapping polls =================
  {
    const { browser, page, w } = await openKiosk();
    const nic = H.goodNic();
    try {
      await journey(page, { nic });
      await page.getByRole('button', { name: /Start payment/ }).dblclick();
      await page.waitForSelector('.kiosk-success', { timeout: 40000 });
      check('F1', 'a double tap on Start payment sends one registration and no error', w.posts === 1 && w.failed.length === 0, `registrations ${w.posts}, failed: ${w.failed.join(', ')}`, 'QA', 'high');
      const row = regRow(nic).split('|');
      check('F2', 'and exactly one payment is recorded', row[3] === '1', row.join('|'), 'QA', 'high');
    } catch (e) { check('F-ERR1', 'double tap ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  {
    const { browser, page, w } = await openKiosk();
    const nic = H.goodNic(); let inv = '', sess = '';
    try {
      page.on('response', async (r) => { if (/\/terminal\/start$/.test(r.url())) { const j = await r.json().catch(() => null); inv = j?.data?.invoiceId; sess = j?.data?.sessionId; } });
      // hold the page's own polling so that only the overlapping calls below reach the server
      await page.route(/\/terminal\/[^/]+\/status/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { status: 'Pending', registrationFinalised: false } }) }));
      await journey(page, { nic });
      const startReply = page.waitForResponse((r) => /\/terminal\/start$/.test(r.url()), { timeout: 30000 });
      await page.getByRole('button', { name: /Start payment/ }).click(); const sr = await startReply; sess = (await sr.json().catch(() => null))?.data?.sessionId || sess;
      inv = H.sql(`SELECT TOP 1 CAST(i.Id AS varchar(40)) FROM Invoice i JOIN VisitorRegistration r ON r.Id=i.VisitorRegistrationId JOIN Visitor v ON v.Id=r.VisitorId WHERE v.NICNumber='${nic}' ORDER BY i.CreatedOn DESC`).trim();
      const rs = await Promise.all(Array.from({ length: 5 }, () => page.context().request.get(`${BASE}/api/kiosk/registrations/${inv}/terminal/${sess}/status`, { failOnStatusCode: false }).then(async (r) => `${r.status()} ${(await r.text()).slice(0, 60)}`)));
      await page.waitForTimeout(1500);
      const row = regRow(nic).split('|');
      check('F3', 'five overlapping status calls for an approved payment record it once (one payment row, invoice paid)', row[3] === '1' && row[1] === 'Paid', `${row.join('|')} / ${rs.map((x) => x.slice(0, 3)).join(',')}`, 'QA', 'high');
    } catch (e) { check('F-ERR3', 'overlapping polls ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= complimentary pass =================
  {
    const { browser, page, w } = await openKiosk();
    try {
      await journey(page, { until: 'selfie', type: 'Foreign - Buyer', country: 'United Kingdom', mobile: '07700900' + H.rnd(3) });   // Sri Lanka is not offered for the Foreign - Buyer pass
      await takeSelfie(page);
      const okk = await page.waitForSelector('.kiosk-success', { timeout: 40000 }).then(() => true, () => false);
      check('F4', 'a complimentary pass goes from the photo straight to the success screen with a badge', okk && await page.locator('.kiosk-badge-print').count() === 1, '', 'QA', 'medium');
    } catch (e) { check('F-ERR4', 'complimentary ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }
  H.done();
})();
