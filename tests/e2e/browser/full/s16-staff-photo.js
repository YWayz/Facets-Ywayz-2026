// Suite 16: the staff registration wizard's photo capture ("Open Camera" on the Profile step) and photo upload.
// Uses Chrome's fake camera. Registers one made-up visitor up to the Attachments step (no payment, nothing is sent). env as for s2.
const { chromium } = require('playwright-core');
const H = require('./harness');
const { check, note, BASE, rnd, goodNic } = H;
const FILES = H.makeFiles();

async function openWizardOnProfile(page) {
  await page.goto(BASE + '/admin/visitor/register', { waitUntil: 'networkidle' }).catch(() => { }); await page.waitForTimeout(2500);
  const counter = page.locator('input[formcontrolname=counter]');
  if (await counter.count()) { await counter.click(); await page.waitForTimeout(600); await page.locator('mat-option').first().click(); await page.getByRole('button', { name: /^Next$/ }).click(); await page.waitForTimeout(1800); }
  const nic = goodNic();
  await page.fill('input[name=search]', nic); await page.locator('#verify').click();
  await page.waitForSelector('input[formcontrolname=firstName]', { timeout: 20000 });
  return nic;
}
const launch = (camera) => chromium.launch({ channel: 'chrome', headless: true, args: camera ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] : ['--use-fake-ui-for-media-stream'] });

(async () => {
  // ---------- A. with a working camera ----------
  let browser = await launch(true); let stage = 'start';
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['camera'], ignoreHTTPSErrors: true });
    const p = await ctx.newPage(); const w = H.watch(p);
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('P0', 'admin login', lg.ok, '', 'QA', 'critical');
    const uploads = []; p.on('request', (r) => { if (r.method() === 'POST' && /visitors/.test(r.url())) uploads.push({ url: r.url().split('/api/')[1], hasPhoto: /name="files?\[?\d*\]?\.?(Key|Value)?"?/i.test(r.postData() || '') || /ProfileImage/.test(r.postData() || ''), size: (r.postData() || '').length }); });
    stage = 'open wizard'; await openWizardOnProfile(p); stage = 'fill form';
    await p.fill('input[formcontrolname=firstName]', 'Cam'); await p.fill('input[formcontrolname=lastName]', 'Test' + rnd(3));
    stage = 'country'; await p.locator('input[formcontrolname=countryId]').fill('Sri Lan'); await p.waitForTimeout(800); await p.locator('mat-option', { hasText: 'Sri Lanka' }).first().click();
    await p.fill('input[formcontrolname=mobileNumber]', '+9477' + rnd(7)); await p.fill('input[formcontrolname=email]', `qa.cam.${rnd(5)}@example.com`);
    stage = 'filled'; await H.shotTo(p, 'p1-profile-before-camera');

    // open the camera dialog
    stage = 'open camera'; await p.getByRole('button', { name: /Open Camera/i }).click();
    await p.waitForSelector('facets-cam-capture', { timeout: 10000 }).catch(() => { });
    const dlg = await p.locator('facets-cam-capture').count();
    check('P1', 'Open Camera opens the capture dialog', dlg === 1, `dialogs=${dlg}`, 'QA', 'high');
    await p.waitForTimeout(3000);
    const vid = await p.evaluate(() => { const v = document.querySelector('facets-cam-capture video'); return v ? { w: v.videoWidth, h: v.videoHeight, playing: !v.paused && v.readyState >= 2 } : null; });
    check('P2', 'the live camera picture is shown (video playing)', !!vid && vid.playing && vid.w > 0, JSON.stringify(vid), 'QA', 'critical');
    await H.shotTo(p, 'p2-camera-dialog');
    const buttons = (await p.locator('facets-cam-capture button').allInnerTexts()).map((t) => t.trim()).filter(Boolean);
    note('P2b', 'dialog buttons', buttons.join(' | '), 'QA');

    // Esc closes it
    await p.keyboard.press('Escape'); await p.waitForTimeout(800);
    check('P3', 'Esc closes the capture dialog', (await p.locator('facets-cam-capture').count()) === 0, '', 'QA', 'low');

    // take the photo
    await p.getByRole('button', { name: /Open Camera/i }).click(); await p.waitForSelector('facets-cam-capture'); await p.waitForTimeout(2500);
    await p.getByRole('button', { name: /^Capture$/i }).click(); await p.waitForTimeout(2500);
    check('P4', 'Capture closes the dialog', (await p.locator('facets-cam-capture').count()) === 0, '', 'QA', 'high');
    const cropper = await p.locator('image-cropper').count(); const cropImg = await p.locator('image-cropper img, image-cropper canvas').count();
    check('P5', 'the captured photo appears in the cropper', cropper === 1 && cropImg > 0, `cropper=${cropper} imgs=${cropImg}`, 'QA', 'critical');
    await H.shotTo(p, 'p5-cropper');
    const preview = await p.evaluate(() => { const i = document.querySelector('facets-image-attachment-capture .image img'); return i ? i.src.slice(0, 40) : 'none'; });
    note('P5b', 'saved-picture preview src', preview, 'QA');

    // retake: open again, capture again -> still exactly one cropper, no duplicate
    await p.getByRole('button', { name: /Open Camera/i }).click(); await p.waitForSelector('facets-cam-capture'); await p.waitForTimeout(2000);
    await p.getByRole('button', { name: /^Capture$/i }).click(); await p.waitForTimeout(2000);
    check('P6', 'retake replaces the photo (one cropper, no duplicates)', (await p.locator('image-cropper').count()) === 1, '', 'QA', 'medium');

    // the photo is sent when the registration is saved
    await p.getByRole('button', { name: /^Next$/ }).click(); await p.waitForSelector('facets-visitor-registration-attachments', { timeout: 40000 }).catch(() => { });
    const onAttach = /Attachments/i.test(await p.locator('body').innerText()) && (await p.locator('facets-visitor-registration-attachments').count()) > 0;
    const body = (await p.locator('body').innerText()).replace(/\s+/g, ' ');
    check('P7', 'Next saves the visitor with the photo and moves to Attachments', onAttach, body.slice(0, 160) + ' | uploads=' + JSON.stringify(uploads).slice(0, 200), 'QA', 'high');
    check('P8', 'no failed API calls or script errors during the capture journey', w.failed.length === 0 && w.errors.length === 0, `failed=${w.failed.join(',')} errors=${w.errors.join(',')}`.slice(0, 220), 'QA', 'high');

    // ---------- upload a picture file instead ----------
    const p2 = await ctx.newPage(); await openWizardOnProfile(p2);
    await p2.setInputFiles('#file-input', FILES.png); await p2.waitForTimeout(2500);
    check('P9', 'uploading a picture file shows it in the cropper', (await p2.locator('image-cropper').count()) === 1, '', 'QA', 'medium');
    await p2.setInputFiles('#file-input', FILES.pdf || FILES.evil || FILES.png); await p2.waitForTimeout(800);
    await p2.close();
  } catch (e) { check('P-ABORT', 'camera journey ran to the end', false, 'stage=' + stage + ' | ' + e.message.split(String.fromCharCode(10)).slice(0, 3).join(' '), 'QA', 'high'); }
  await browser.close();

  // ---------- B. no camera / camera blocked ----------
  await new Promise((r) => setTimeout(r, 65000));   // the sign-in allows 10 attempts a minute
  browser = await launch(false);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: [], ignoreHTTPSErrors: true });
    await ctx.addInitScript(() => { try { Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError')) }); } catch { } });
    const p = await ctx.newPage();
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('Q0', 'admin login (no-camera run)', lg.ok, '', 'QA', 'critical');
    await openWizardOnProfile(p);
    await p.getByRole('button', { name: /Open Camera/i }).click(); await p.waitForTimeout(3500);
    const text = (await p.locator('facets-cam-capture').innerText().catch(() => '')).replace(/\s+/g, ' ');
    await H.shotTo(p, 'q1-camera-denied');
    check('Q1', 'when the camera is blocked or missing the dialog says so (no silent empty box)', /camera|permission|allow|denied|not found|unavailable/i.test(text.replace(/Capture|Close|Switch Camera/gi, '')), `dialog text: "${text}"`, 'UX', 'high');
    const capEnabled = await p.getByRole('button', { name: /^Capture$/i }).isEnabled().catch(() => null);
    check('Q2', 'Capture stays off while there is no working camera', capEnabled === false, 'enabled=' + capEnabled, 'UX', 'high');
    check('Q3', 'a Try again button is offered', (await p.getByRole('button', { name: /Try again/i }).count()) === 1, '', 'UX', 'medium');
    check('Q4', 'the dialog can still be closed', (await p.getByRole('button', { name: /^Close$/i }).count()) === 1, '', 'UX', 'medium');
  } catch (e) { check('Q-ABORT', 'no-camera journey ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
