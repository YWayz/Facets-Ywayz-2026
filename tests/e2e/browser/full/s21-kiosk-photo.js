// Suite 21: the kiosk's guided photo step and its set-up screen, on an upright 1080 x 1920 screen.
//  A. the ID step (no document upload) and the portrait layout
//  B. what the kiosk tells the visitor for each way the face can be wrong (a stand-in face finder, so each case is exact)
//  C. the countdown: starts when the face is right, stops when the face is lost, takes a tall photo, which is then used
//  D. the face finder cannot run: the visitor takes the photo with a button
//  E. the real face finder on a real face (a public-domain portrait played to the fake camera): wasm + model load from the app and decide correctly
//  F. the technician's camera set-up screen (/kiosk/camera)
// env: BASE (a test host), FACE_VIDEO_DIR (folder with fake_face_ok.y4m, fake_face_far.y4m, fake_face_left.y4m). Nothing is registered: the suite stops at the photo.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright-core');
const H = require('./harness');
const { check, note, BASE, OUT } = H;
const VP = { width: 1080, height: 1920 };
const GOOD = { x: 0.3, y: 0.27, width: 0.4, height: 0.3, rightEye: { x: 0.42, y: 0.36 }, leftEye: { x: 0.58, y: 0.36 }, nose: { x: 0.5, y: 0.42 } };
const at = (o) => ({ ...GOOD, ...o });

async function open(o = {}) {
  const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
  if (o.video) args.push('--use-file-for-fake-video-capture=' + o.video);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const context = await browser.newContext({ viewport: VP, ignoreHTTPSErrors: true, serviceWorkers: 'block', permissions: ['camera'] });
  const page = await context.newPage(); const w = H.watch(page);
  await page.addInitScript((opts) => {
    // A synthetic camera (a canvas stream): the suite then does not depend on headless Chrome's fake camera, which sometimes drops out by itself.
    if (!opts.realCamera) {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let n = 0;
      setInterval(() => { x.fillStyle = '#7a8da6'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#c9a98a'; x.fillRect(470 + (n % 20), 180, 340, 400); n++; }, 66);
      const stream = c.captureStream(15);
      navigator.mediaDevices.getUserMedia = async () => stream.clone();
    }
    window.__face = opts.stub === false ? undefined : (opts.face === undefined ? { x: 0.3, y: 0.27, width: 0.4, height: 0.3, rightEye: { x: 0.42, y: 0.36 }, leftEye: { x: 0.58, y: 0.36 }, nose: { x: 0.5, y: 0.42 } } : opts.face);
    if (opts.stub !== false) window.__facetsFaceStub = () => (Array.isArray(window.__face) ? window.__face : window.__face ? [window.__face] : []);
    // the fake camera's picture is not a face: accept any light unless the case is about light
    try { localStorage.setItem('facets.kiosk.camera', JSON.stringify({ limits: opts.limits || { minBrightness: 0, maxBrightness: 255 } })); } catch { }
  }, { stub: o.stub, face: o.face, limits: o.limits, realCamera: !!o.video });
  return { browser, page, w };
}

async function toIdStep(page) {
  await page.goto(BASE + '/kiosk', { waitUntil: 'networkidle' });
  await page.locator('.kiosk-idle__cta').waitFor({ timeout: 30000 }); await page.locator('.kiosk-idle__cta').click();
  await page.waitForSelector('.kiosk-type__card'); await page.locator('.kiosk-type__card').first().click();
  await page.waitForSelector('input[formcontrolname=firstName]');
  await page.fill('input[formcontrolname=firstName]', 'Photoqa'); await page.fill('input[formcontrolname=lastName]', 'Testperson');
  await page.fill('input[formcontrolname=mobileNumber]', '0771' + H.rnd(6));
  await page.locator('app-select[formcontrolname=countryId] mat-select').click();
  await page.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();
  await page.fill('input[formcontrolname=email]', 'photoqa@example.com');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForSelector('.kiosk-id');
}
async function toPhotoStep(page) {
  await toIdStep(page);
  await page.fill('.kiosk-id input.kiosk-input--mono', H.goodNic());
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForSelector('.kiosk-selfie');
}
const feedback = (page) => page.evaluate(() => (document.querySelector('.kiosk-selfie__feedback')?.innerText || '').replace(/\s+/g, ' ').trim());
async function say(page, face, expected, ms = 2500) {
  await page.evaluate((f) => { window.__face = f; }, face);
  await page.waitForFunction((e) => (document.querySelector('.kiosk-selfie__feedback')?.innerText || '').includes(e), expected, { timeout: ms }).catch(() => { });
  return feedback(page);
}

(async () => {
  // ================= A + B + C: a stand-in face finder =================
  {
    const { browser, page, w } = await open();
    try {
      await toIdStep(page);
      const idText = (await page.locator('.kiosk-id').innerText()).replace(/\s+/g, ' ');
      check('A1', 'the ID step has no document upload and says the document may be checked at the entrance', await page.locator('.kiosk-id input[type=file]').count() === 0 && /bring the same document/i.test(idText) && !/capture or upload/i.test(idText), idText.slice(0, 160), 'QA', 'critical');
      const wide = await page.evaluate(() => { const b = document.querySelector('.kiosk-flow__body').getBoundingClientRect(); return Math.round(b.width); });
      check('A2', 'on an upright screen the flow uses the width (wider than the old 820 px column)', wide > 850 && wide <= 1080, `${wide}px`, 'UX', 'medium');
      await page.screenshot({ path: path.join(OUT, 'k21-id-step.png') });

      await page.fill('.kiosk-id input.kiosk-input--mono', '123');
      await page.getByRole('button', { name: /Continue/ }).click(); await page.waitForTimeout(400);
      check('A3', 'a wrong NIC is still refused on the ID step', /valid NIC/i.test(await page.locator('.kiosk-id').innerText()), '', 'QA', 'high');
      await page.fill('.kiosk-id input.kiosk-input--mono', H.goodNic());
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.waitForSelector('.kiosk-selfie__picture');

      // ---- B: each way the face can be wrong
      await page.evaluate(() => { window.__face = []; });
      let s = await say(page, [], 'stand in front of the camera');
      check('B1', 'nobody in front of the camera: "Please stand in front of the camera"', /stand in front of the camera/i.test(s), s, 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k21-photo-nobody.png') });
      await page.waitForTimeout(2200);
      check('B1b', 'and no countdown starts', await page.locator('.kiosk-selfie__count').count() === 0, '', 'QA', 'critical');
      s = await say(page, [GOOD, at({ x: 0.05 })], 'one person at a time');
      check('B2', 'two people: "We can only see one person at a time"', /one person at a time/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ width: 0.2, x: 0.4, height: 0.15, y: 0.35 }), 'closer');
      check('B3', 'face too small: "Step a little closer"', /Step a little closer/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ width: 0.7, x: 0.15, height: 0.45, y: 0.2 }), 'Step back');
      check('B4', 'face too big: "Step back a little"', /Step back a little/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ x: 0.05 }), 'to your left');
      check('B5', 'face toward the camera\'s left (the visitor\'s right): "Move a little to your left"', /Move a little to your left/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ x: 0.55 }), 'to your right');
      check('B6', 'face toward the camera\'s right: "Move a little to your right"', /Move a little to your right/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ y: 0.05 }), 'Lower');
      check('B7', 'face too high: "Lower your head a little"', /Lower your head/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ y: 0.5 }), 'Raise');
      check('B8', 'face too low: "Raise your head a little"', /Raise your head/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ rightEye: { x: 0.42, y: 0.3 }, leftEye: { x: 0.58, y: 0.42 } }), 'straight');
      check('B9', 'head tilted: "Keep your head straight and look at the camera"', /head straight/i.test(s), s, 'QA', 'high');
      s = await say(page, at({ nose: { x: 0.62, y: 0.42 } }), 'straight');
      check('B10', 'head turned away: the same message', /head straight/i.test(s), s, 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k21-photo-adjust.png') });
      check('B11', 'while it is wrong, no countdown starts and the oval is not green', await page.locator('.kiosk-selfie__count').count() === 0 && await page.locator('.kiosk-selfie__oval--ok').count() === 0, '', 'QA', 'critical');

      // ---- C: right -> hold -> countdown -> photo
      await page.evaluate((f) => { window.__face = f; }, GOOD);
      await page.waitForSelector('.kiosk-selfie__oval--ok', { timeout: 4000 }).catch(() => { });
      check('C1', 'when the face is right the oval turns green and it says "Perfect. Hold still"', await page.locator('.kiosk-selfie__oval--ok').count() === 1 && /Perfect/i.test(await feedback(page)), await feedback(page), 'QA', 'high');
      await page.waitForSelector('.kiosk-selfie__count', { timeout: 6000 }).catch(() => { });
      check('C2', 'after a moment a 3-2-1 countdown appears', await page.locator('.kiosk-selfie__count').count() === 1, await page.locator('.kiosk-selfie__count').innerText().catch(() => ''), 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k21-photo-countdown.png') });
      // lose the face during the countdown: it stops (and starts again when the face is back)
      await page.evaluate(() => { window.__face = []; });
      await page.waitForFunction(() => !document.querySelector('.kiosk-selfie__count'), null, { timeout: 3500 }).catch(() => { });
      check('C3', 'if the face is lost during the countdown, the countdown stops (no photo of an empty frame)', await page.locator('.kiosk-selfie__count').count() === 0 && await page.locator('.kiosk-selfie__preview img').count() === 0, '', 'QA', 'critical');
      await page.waitForTimeout(2500);
      check('C3b', 'and nothing is taken while nobody is there', await page.locator('.kiosk-selfie__preview img').count() === 0, '', 'QA', 'critical');
      await page.evaluate((f) => { window.__face = f; }, GOOD);
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 15000 }).catch(() => { });
      const shot = await page.evaluate(() => { const i = document.querySelector('.kiosk-selfie__preview img'); return i ? [i.naturalWidth, i.naturalHeight] : null; });
      check('C4', 'with the face back, the photo is taken by itself and shown, tall (3:4) and big enough to print sharp', !!shot && shot[0] >= 400 && Math.abs(shot[0] / shot[1] - 0.75) < 0.02, JSON.stringify(shot), 'QA', 'critical');
      await page.screenshot({ path: path.join(OUT, 'k21-photo-review.png') });
      check('C5', 'the visitor can Retake or Use this photo', await page.getByRole('button', { name: /Retake/ }).count() === 1 && await page.getByRole('button', { name: /Use this photo/ }).count() === 1, '', 'QA', 'high');
      await page.getByRole('button', { name: /Retake/ }).click();
      await page.waitForSelector('.kiosk-selfie__stage:not(.kiosk-selfie__stage--hidden)');
      check('C6', 'Retake goes back to the live camera, with no old photo left', await page.locator('.kiosk-selfie__preview img').count() === 0, '', 'QA', 'high');
      await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 15000 });
      await page.getByRole('button', { name: /Use this photo/ }).click();
      check('C7', 'Use this photo moves on to the next step (payment)', await page.waitForSelector('.kiosk-pay, .kiosk-success', { timeout: 20000 }).then(() => true, () => false), '', 'QA', 'critical');
    } catch (e) { check('ABC-ERR', 'ran to the end', false, e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'k21-abc-err.png') }).catch(() => { }); }
    const apiErr = w.failed.filter((f) => !/403 GET registrations/.test(f));
    check('C8', 'no script errors, no failed calls', w.errors.length === 0 && apiErr.length === 0, `errors=${w.errors.join(',')} failed=${apiErr.join(',')}`.slice(0, 200), 'QA', 'high');
    await browser.close();
  }

  // ================= B-light: too dark / too bright =================
  {
    const { browser, page } = await open({ limits: { minBrightness: 250, maxBrightness: 255 } });
    try {
      await toPhotoStep(page); await page.waitForSelector('.kiosk-selfie__picture');
      const s = await say(page, GOOD, 'dark', 4000);
      check('B12', 'a face that is too dark: "It is a little dark here. Please face the light"', /dark here/i.test(s), s, 'QA', 'high');
    } catch (e) { check('B12-ERR', 'ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= D: the face finder cannot run =================
  {
    const { browser, page } = await open({ stub: false });
    try {
      await page.route('**/assets/mediapipe/**', (r) => r.abort());
      await toPhotoStep(page);
      await page.waitForSelector('.kiosk-selfie__actions button', { timeout: 30000 });
      const t = (await page.locator('.kiosk-selfie').innerText()).replace(/\s+/g, ' ');
      check('D1', 'when the face finder cannot load, the guide stays and there is a "Take photo" button (and a word about asking staff)', await page.getByRole('button', { name: /Take photo/ }).count() === 1 && /ask a member of staff/i.test(t), t.slice(0, 200), 'QA', 'critical');
      await page.screenshot({ path: path.join(OUT, 'k21-photo-manual.png') });
      await page.getByRole('button', { name: /Take photo/ }).click();
      const shot = await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 10000 }).then(() => page.evaluate(() => { const i = document.querySelector('.kiosk-selfie__preview img'); return [i.naturalWidth, i.naturalHeight]; }), () => null);
      check('D2', 'tapping it takes a tall photo and shows it', !!shot && Math.abs(shot[0] / shot[1] - 0.75) < 0.02, JSON.stringify(shot), 'QA', 'critical');
    } catch (e) { check('D-ERR', 'ran', false, e.message.split('\n')[0]); }
    await browser.close();
  }

  // ================= E: the real face finder on a real face =================
  const dir = process.env.FACE_VIDEO_DIR;
  if (dir && fs.existsSync(path.join(dir, 'fake_face_ok.y4m'))) {
    // headless Chrome's fake camera device drops out by itself now and then (the app then asks the visitor to try again): a trial that hit that is repeated
    const trial = async (name, expect, pass) => {
      for (let attempt = 1; ; attempt++) {
        const r = await trialOnce(name, expect, pass);
        if (!/camera could not be started/i.test(r.text) || attempt >= 3) return r;
      }
    };
    const trialOnce = async (name, expect, pass) => {
      const { browser, page, w } = await open({ stub: false, video: path.join(dir, name) });
      try {
        await toPhotoStep(page);
        await page.waitForFunction((e) => new RegExp(e, 'i').test(document.querySelector('.kiosk-selfie')?.innerText || ''), expect, { timeout: 60000 }).catch(() => { });
        const text = (await page.locator('.kiosk-selfie').innerText()).replace(/\s+/g, ' ');
        const photo = pass ? await page.waitForSelector('.kiosk-selfie__preview img', { timeout: 25000 }).then(() => page.evaluate(() => { const i = document.querySelector('.kiosk-selfie__preview img'); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return { w: i.naturalWidth, h: i.naturalHeight, data: c.toDataURL('image/jpeg', 0.9) }; }), () => null) : null;
        await page.screenshot({ path: path.join(OUT, 'k21-real-' + name.replace('.y4m', '') + '.png') });
        return { text, photo, errors: w.errors };
      } finally { await browser.close(); }
    };
    try {
      const ok = await trial('fake_face_ok.y4m', 'Perfect|Hold still', true);
      check('E1', 'the real face finder loads from the app and says "Perfect" for a well-placed face', /Perfect|Hold still|Is this photo OK/i.test(ok.text), ok.text.slice(0, 160), 'QA', 'critical');
      check('E2', 'and takes the photo by itself', !!ok.photo && ok.photo.w > 300, ok.photo ? ok.photo.w + 'x' + ok.photo.h : 'no photo', 'QA', 'critical');
      if (ok.photo) fs.writeFileSync(path.join(OUT, 'k21-real-photo.jpg'), Buffer.from(ok.photo.data.split(',')[1], 'base64'));
      const far = await trial('fake_face_far.y4m', 'closer', false);
      check('E3', 'the real face finder tells a distant face "Step a little closer"', /Step a little closer/i.test(far.text), far.text.slice(0, 160), 'QA', 'high');
      const left = await trial('fake_face_left.y4m', 'Move a little', false);
      check('E4', 'and a face off to one side "Move a little to your left"', /Move a little to your left/i.test(left.text), left.text.slice(0, 160), 'QA', 'high');
      check('E5', 'with no script errors', ok.errors.length === 0 && far.errors.length === 0, [...ok.errors, ...far.errors].join(',').slice(0, 160), 'QA', 'high');
    } catch (e) { check('E-ERR', 'ran', false, e.message.split('\n')[0]); }
  } else note('E', 'real face finder trials skipped', 'FACE_VIDEO_DIR not set', 'QA');

  // ================= F: the camera set-up screen =================
  {
    const { browser, page } = await open();
    try {
      await page.goto(BASE + '/kiosk/camera', { waitUntil: 'networkidle' });
      await page.waitForSelector('.cs__picture', { timeout: 30000 });
      await page.waitForFunction(() => /Perfect/i.test(document.querySelector('.cs__card dl')?.innerText || ''), null, { timeout: 20000 }).catch(() => { });
      const t = (await page.locator('.cs__card').first().innerText()).replace(/\s+/g, ' ');
      note('F0', 'set-up readout', t, 'QA');
      check('F1', 'the set-up screen shows the camera picture size, what it says, and the measured numbers', /Camera picture\s*\d+ x \d+/.test(t) && /Face width\s*0\.4/.test(t) && /Perfect/.test(t), t.slice(0, 220), 'QA', 'high');
      await page.screenshot({ path: path.join(OUT, 'k21-setup.png') });
      await page.selectOption('select >> nth=1', { label: '90° clockwise' });
      await page.fill('input[type=number] >> nth=0', '0.33');
      await page.getByRole('button', { name: /Save on this kiosk/ }).click();
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('facets.kiosk.camera') || 'null'));
      check('F2', 'settings are kept on the kiosk (turn the picture, change a limit)', !!saved && saved.rotate === 90 && Math.abs(saved.limits.minFaceWidth - 0.33) < 1e-9, JSON.stringify(saved).slice(0, 160), 'QA', 'high');
      await page.getByRole('button', { name: /Back to the standard settings/ }).click();
      const after = await page.evaluate(() => localStorage.getItem('facets.kiosk.camera'));
      check('F3', 'Back to the standard settings removes them', after === null, String(after), 'QA', 'medium');
    } catch (e) { check('F-ERR', 'ran', false, e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'k21-setup-err.png') }).catch(() => { }); }
    await browser.close();
  }

  H.done();
})();
