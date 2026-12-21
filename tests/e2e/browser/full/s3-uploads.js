// Suite 3: file uploads on the public registration (selfie + ID document). Part A tries every file in the real UI (client-side rules);
// part B bypasses the UI by rewriting the multipart request in flight, to see what the SERVER accepts and stores (the server is the
// only thing that counts for security). Roles: QA, security architect.
// env: BASE (test host), SQL_*. The notification function app must be stopped.
const fs = require('fs');
const H = require('./harness');
const F = require('./flow');
const { check, note, BASE, rnd, ukNumber } = H;
const FILES = H.makeFiles();

function rewriteMultipart(buf, contentType, v) {
  const boundary = (contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/) || []).slice(1).find(Boolean);
  const delim = Buffer.from('--' + boundary); const parts = []; let pos = buf.indexOf(delim);
  while (pos !== -1) { const next = buf.indexOf(delim, pos + delim.length); if (next === -1) break; parts.push(buf.subarray(pos + delim.length + 2, next - 2)); pos = next; }
  const out = [];
  for (const part of parts) {
    const sep = part.indexOf('\r\n\r\n'); const head = part.subarray(0, sep).toString('utf8'); let body = part.subarray(sep + 4);
    let nh = head;
    if (/filename=/.test(head)) {
      const name = head.match(/name="([^"]*)"/)[1];
      nh = `Content-Disposition: form-data; name="${name}"; filename="${v.name.replace(/"/g, '%22')}"\r\nContent-Type: ${v.type}`; body = v.data;
    }
    out.push(Buffer.concat([delim, Buffer.from('\r\n' + nh + '\r\n\r\n'), body, Buffer.from('\r\n')]));
  }
  return Buffer.concat([...out, delim, Buffer.from('--\r\n')]);
}

const VARIANTS = [
  ['exe renamed .png (MZ header)', 'program.png', 'image/png', fs.readFileSync(FILES.exeAsPng), 'reject'],
  ['plain text named .png', 'notes.png', 'image/png', fs.readFileSync(FILES.txtAsPng), 'reject'],
  ['HTML named .jpg', 'page.jpg', 'image/jpeg', fs.readFileSync(FILES.htmlAsJpg), 'reject'],
  ['SVG with script, honest type', 'evil.svg', 'image/svg+xml', fs.readFileSync(FILES.svgScript), 'reject'],
  ['SVG with script disguised as PNG', 'evil.png', 'image/png', fs.readFileSync(FILES.svgAsPng), 'reject'],
  ['PNG followed by <script> (polyglot)', 'polyglot.png', 'image/png', fs.readFileSync(FILES.polyglot), 'clean'],
  ['empty file', 'empty.png', 'image/png', Buffer.alloc(0), 'reject'],
  ['9 MB file (over the 8 MB rule)', 'big.png', 'image/png', fs.readFileSync(FILES.pngBig), 'reject'],
  ['12000x12000 px image (decompression bomb shape)', 'huge.png', 'image/png', fs.readFileSync(FILES.pngHuge), 'reject-or-survive'],
  ['PDF containing JavaScript', 'js.pdf', 'application/pdf', fs.readFileSync(FILES.pdfJs), 'reject'],
  ['double extension photo.php.png', 'photo.php.png', 'image/png', fs.readFileSync(FILES.png), 'ok-safe-name'],
  ['hostile file name (quotes, HTML)', H.WEIRD_NAME, 'image/png', fs.readFileSync(FILES.png), 'ok-safe-name'],
  ['unicode file name (Sinhala, CJK, emoji)', 'ඡායාරූපය 写真 🙂.png', 'image/png', fs.readFileSync(FILES.png), 'ok-safe-name'],
  ['valid JPEG (control)', 'ok.jpg', 'image/jpeg', fs.readFileSync(FILES.jpg), 'ok'],
  ['valid PNG (control)', 'ok.png', 'image/png', fs.readFileSync(FILES.png), 'ok'],
];


// Signs in as the QA admin and reads the visitor's documents through the API: private files come back with a short-lived token.
async function signedDocumentUrls(ctx, visitorId) {
  const EV = '77D32DDB-D3E9-4EA2-C002-08DF09F52193'; let token = null;
  for (let i = 0; i < 3 && !token; i++) {
    const r = await ctx.request.post(H.BASE + '/api/security/authenticate', { data: { email: process.env.QA_ADMIN_USER, password: process.env.QA_ADMIN_PASSWORD }, headers: { 'x-facets-event-id': EV }, failOnStatusCode: false });
    if (r.status() === 429) { await new Promise((res) => setTimeout(res, 65000)); continue; }
    token = (await r.json().catch(() => null))?.data?.bearerToken;
    break;
  }
  if (!token) return [];
  const d = await ctx.request.get(H.BASE + `/api/visitors/${visitorId}/documents`, { headers: { Authorization: 'Bearer ' + token, 'x-facets-event-id': EV }, failOnStatusCode: false });
  const body = await d.json().catch(() => null);
  return (body?.data ?? []).map((x) => x.uri).filter(Boolean).slice(0, 2);
}

(async () => {
  const { browser } = await H.launch();
  const mkctx = () => browser.newContext({ viewport: { width: 1100, height: 900 }, ignoreHTTPSErrors: true, serviceWorkers: 'block' });   // a service worker would hide the request from page.route
  const type = 'Local and Foreign'; const stamp = rnd(5);
  try {
    // ---------- A. client-side rules, through the real file inputs ----------
    {
      const ctx = await mkctx(); const page = await ctx.newPage(); const m = ukNumber();
      await F.toDetails(page, type); await F.fillDetails(page, { country: ['united k', 'United Kingdom'], mobile: m, email: `qa-up-${stamp}-a@example.test` });
      const code = await F.sendCode(page, m); await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click();
      await page.waitForSelector('facets-identity-upload-step');
      const inputs = page.locator('facets-identity-upload-step input[type=file]');
      check('U0', 'the identity step has two file inputs (selfie, ID)', (await inputs.count()) === 2, '' + (await inputs.count()), 'QA', 'high');
      const accept = await inputs.evaluateAll((els) => els.map((e) => e.accept));
      note('U0a', 'accept= attribute of the two inputs', accept.join(' | '), 'QA');
      const state = async (idx) => { const t = (await page.locator('facets-identity-upload-step').innerText()).replace(/\s+/g, ' '); return { err: (t.match(/Please choose[^.]*\.|This file is too large[^.]*\.|not allowed[^.]*\./g) || []).join(' | '), name: t }; };
      for (const [l, f, exp] of [['valid PNG', FILES.png, true], ['valid JPG', FILES.jpg, true], ['PDF (not accepted any more)', FILES.pdf, false], ['SVG with script', FILES.svgScript, false], ['9 MB PNG', FILES.pngBig, false], ['text file named .png', FILES.txtAsPng, 'server'], ['exe named .png', FILES.exeAsPng, 'server'], ['empty file', FILES.empty, false]]) {
        for (const idx of [0, 1]) {
          await inputs.nth(idx).setInputFiles([]).catch(() => { });
          await inputs.nth(idx).setInputFiles(f).catch((e) => note('U1', `${l}: browser refused to attach`, e.message.slice(0, 80), 'QA'));
          await page.waitForTimeout(500); const s = await state(idx);
          const rejected = /Please choose|too large|invalid|not allowed|only/i.test(s.err);
          const which = idx === 0 ? 'selfie' : 'ID';
          if (exp === true) check(`U1 ${l} -> ${which}`, 'accepted', !rejected, s.err, 'QA', 'high');
          else if (exp === 'id-only') check(`U1 ${l} -> ${which}`, idx === 1 ? 'accepted for the ID document' : 'refused for the selfie', idx === 1 ? !rejected : rejected, s.err, 'QA', 'medium');
          else if (exp === false) check(`U1 ${l} -> ${which}`, l === 'empty file' ? 'an empty (0 byte) file is refused at once' : 'refused with a message', rejected, rejected ? s.err : 'accepted silently: ' + (s.name.match(/empty\.png[^.]*\./) || [''])[0], 'UX', 'medium');
          else note(`U1 ${l} -> ${which}`, 'client cannot tell (type comes from the extension): ' + (rejected ? 'refused' : 'accepted, relies on the server'), s.err, 'Security');
        }
      }
      // try to continue with no files at all
      await inputs.nth(0).setInputFiles([]).catch(() => { }); await inputs.nth(1).setInputFiles([]).catch(() => { });
      // Generate is switched off until the step is complete, and the page says what is still missing.
      const genBtn = page.getByRole('button', { name: /Generate My Pass/ }); await page.waitForTimeout(500);
      check('U2', 'Generate with no files is switched off, lists what is missing and does not proceed', (await genBtn.isDisabled()) && /selfie|photo|document/i.test(await page.locator('facets-identity-upload-step').innerText()) && !(await page.locator('facets-payment-summary-card').count()), '', 'UX', 'high');
      await H.shotTo(page, 'u2-missing'); await ctx.close();
    }

    // ---------- B. server-side: tamper the multipart request ----------
    let n = 0;
    for (const [label, name, mime, data, expect] of VARIANTS) {
      if (process.env.PARTS === 'A') break;
      n++; const ctx = await mkctx(); const page = await ctx.newPage(); const m = ukNumber(); const passport = 'UP' + rnd(7); const email = `qa-up-${stamp}-b${n}@example.test`;
      let resp = null, tampered = false;
      try {
        await F.toDetails(page, type); await F.fillDetails(page, { country: ['united k', 'United Kingdom'], mobile: m, email });
        const code = await F.sendCode(page, m); await page.fill('input[formcontrolname=otp]', code); await page.getByRole('button', { name: 'Continue' }).click();
        await F.identity(page, { idType: 'passport', idNumber: passport, selfie: FILES.png, doc: FILES.png });
        await page.route('**/api/public/registrations/checkout', async (route) => {
          const req = route.request(); if (req.method() !== 'POST') return route.continue();
          const ct = req.headers()['content-type'] || ''; const body = req.postDataBuffer();
          const nb = rewriteMultipart(body, ct, { name, type: mime, data }); tampered = true;
          await route.continue({ postData: nb, headers: { ...req.headers(), 'content-length': String(nb.length) } });
        });
        page.on('response', async (r) => { if (/\/registrations\/checkout$/.test(r.url()) && r.request().method() === 'POST') resp = { status: r.status(), body: (await r.text().catch(() => '')).slice(0, 300) }; });
        await page.getByRole('button', { name: /Generate My Pass/ }).click();
        await page.waitForSelector('facets-payment-summary-card', { timeout: 20000 });
        // the registration (and the file upload) happens when the visitor presses Pay, not at "Generate My Pass"
        await F.tickConsent(page);
        const comp = page.locator('facets-complimentary-banner button').first();
        if (await comp.count()) await comp.click(); else await page.getByRole('button', { name: /^Pay\s+LKR/ }).click();
        for (let i = 0; i < 30 && !resp; i++) await page.waitForTimeout(500);
        await page.waitForTimeout(1500);
        const accepted = resp && resp.status >= 200 && resp.status < 300;
        check('U3t ' + label, 'the request really was rewritten in flight (test sanity)', tampered, '', 'QA', 'low');
        note('U3 ' + label, 'server response', resp ? `${resp.status} ${resp.body.replace(/\s+/g, ' ').slice(0, 140)}` : 'no checkout request seen', 'Security');
        if (expect === 'reject') check('U3 ' + label, 'server refuses it', !accepted, resp ? String(resp.status) + ' ' + resp.body.slice(0, 80) : 'none', 'Security', /exe|html|svg/i.test(label) ? 'high' : 'medium');
        else if (expect === 'reject-or-survive') check('U3 ' + label, 'server refuses it or copes (no 500, no hang)', !!resp && resp.status !== 500, resp ? String(resp.status) : 'no response (hang?)', 'Security', 'medium');
        else check('U3 ' + label, 'server accepts a legitimate file', accepted, resp ? String(resp.status) + ' ' + resp.body.slice(0, 80) : 'none', 'QA', 'high');
        if (accepted) {
          const docs = H.sql(`SELECT TOP 2 vd.AttachmentURL FROM VisitorDocument vd JOIN Visitor v ON v.Id=vd.VisitorId WHERE v.Email='${email}'`).split('\n').filter(Boolean);
          // The storage is private now: the bare stored address must be refused, and the signed address the API hands to
          // a signed-in staff user (it carries a short-lived token) must work.
          const vId = H.sql(`SELECT TOP 1 CAST(Id AS varchar(40)) FROM Visitor WHERE Email='${email}'`).trim();
          const signed = await signedDocumentUrls(ctx, vId);
          for (const bare of docs.slice(0, 1)) {
            const rb = await ctx.request.get(bare, { failOnStatusCode: false });
            check('U4p ' + label, 'the bare stored address is refused (storage is private)', [401, 403, 404].includes(rb.status()), '' + rb.status(), 'Security', 'high');
          }
          check('U4s ' + label, 'the API returns a signed address for the stored file', signed.length > 0 && signed.every((u) => /[?&]sig=/.test(u)), `${signed.length} signed`, 'Security', 'high');
          for (const url of signed) {
            const r = await ctx.request.get(url, { failOnStatusCode: false }); const b = await r.body().catch(() => Buffer.alloc(0)); const ct = r.headers()['content-type'] || '';
            const stored = b.toString('latin1');
            note('U4 ' + label, 'stored file (fetched by its public URL)', `${r.status()} ${ct} ${b.length} bytes; url ends ${url.split('?')[0].slice(-18)}`, 'Security');
            if (expect === 'clean' || /polyglot|js\.pdf/i.test(label)) check('U4 ' + label, 'the stored copy no longer contains the script payload', !/<script|app\.alert|\/JavaScript/i.test(stored), `${b.length} bytes`, 'Security', 'high');
            check('U4n ' + label, 'stored name is server-generated (the uploaded name, quotes or HTML never reach the URL)', !/[<>"'%]|onerror|\.php/i.test(decodeURIComponent(url.split('?')[0].split('/').pop())), url.split('?')[0].split('/').pop(), 'Security', 'medium');
            check('U4t ' + label, 'stored file is served with an image/pdf content type (not html/svg/octet-stream scripts)', /^(image\/(png|jpeg|webp)|application\/pdf)/i.test(ct), ct, 'Security', 'medium');
          }
        }
        await H.shotTo(page, 'u3-' + n);
      } catch (e) { check('U3 ' + label, 'scenario ran', false, e.message.split('\n')[0], 'QA', 'medium'); }
      await ctx.close();
    }
  } catch (e) { check('U-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
