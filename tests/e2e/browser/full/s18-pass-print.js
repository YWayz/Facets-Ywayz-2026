// Suite 18: the printed counter pass (Pass Generation > Generate pass): the redesigned 92 x 140 mm badge with the signed QR.
// env as for s2; IDS="visitorId,eventDateId,attendanceScheduleId" of a registered visitor (a visitor with a photo shows it).
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const H = require('./harness');
const { check, note, BASE, OUT } = H;

const decodeQr = (file) => { try { return execFileSync('python', ['-c', "import sys,cv2;i=cv2.imread(sys.argv[1]);v,_,_=cv2.QRCodeDetectorAruco().detectAndDecode(i);print(v)", file], { encoding: 'utf8' }).trim(); } catch { return ''; } };

(async () => {
  const [vid, ed, sid] = (process.env.IDS || '').split(',');
  const { browser } = await H.launch({ viewport: { width: 1300, height: 950 }, context: { acceptDownloads: true } }); const ctx = browser.contexts()[0]; const p = await ctx.newPage(); const w = H.watch(p);
  try {
    let token = null; p.on('response', async (r) => { if (r.url().includes('security/authenticate') && r.ok()) { try { token = (await r.json())?.data?.bearerToken; } catch { } } });
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('Z0', 'admin login', lg.ok, '', 'QA', 'critical');
    await p.waitForTimeout(1500);
    await p.goto(`${BASE}/admin/visitor/pass-generation/print/${vid}/${ed}/${sid}`, { waitUntil: 'networkidle' }).catch(() => { });
    await p.waitForSelector('.pc-badge', { timeout: 40000 }).catch(() => { });
    await p.waitForTimeout(2500);

    check('Z1', 'the new pass is shown', (await p.locator('.pc-badge').count()) === 1 && (await p.locator('canvas#canvasFront').count()) === 0, '', 'QA', 'critical');
    const dims = await p.evaluate(() => { const b = document.querySelector('.pc-badge'); const r = b.getBoundingClientRect(); const mm = (px) => Math.round(px * 25.4 / 96 * 10) / 10; return { w: mm(b.offsetWidth), h: mm(b.offsetHeight), shown: [mm(r.width), mm(r.height)] }; });
    check('Z2', 'the badge is 92 x 140 mm (the size of the pass today)', Math.abs(dims.w - 92) < 0.6 && Math.abs(dims.h - 140) < 0.6, JSON.stringify(dims), 'QA', 'critical');
    const text = (await p.locator('.pc-badge').innerText()).replace(/\s+/g, ' ');
    note('Z3', 'text on the pass', text, 'QA');
    check('Z4', 'it shows the event day, name, country, ID, pass type, reference and valid days', /EVENT DAY \d\d [A-Z]{3} 20\d\d/.test(text) && /COUNTRY/i.test(text) && /\b(NIC|PASSPORT)\b/i.test(text) && /Valid \d\d/.test(text) && /\d{6}-\d{6}/.test(text), text.slice(0, 220), 'QA', 'high');
    check('Z5', 'the photo is shown (or the silhouette when there is none)', (await p.locator('.pc-photo img, .pc-photo svg').count()) >= 1, '', 'QA', 'medium');
    const logoOk = await p.evaluate(() => { const i = document.querySelector('.pc-head img'); return !!i && i.complete && i.naturalWidth > 0; });
    check('Z6', 'the FACETS logo loads', logoOk, '', 'UX', 'medium');
    await H.shotTo(p, 'z1-pass-preview');

    // ---- the QR: decode it from the screen and compare it with the visitor's real signed pass token ----
    // Decoded from a large render of the very same QR picture (the preview itself is only ~150 px wide; the printed one is vector).
    const svg = await p.evaluate(() => document.querySelector('.pc-qrbox svg').outerHTML);
    const big = await ctx.newPage(); await big.setViewportSize({ width: 1200, height: 1200 }); await big.setContent(`<body style="margin:0;background:#fff"><div style="width:1100px;height:1100px;padding:60px;box-sizing:border-box;background:#fff"><div style="width:100%;height:100%">${svg.replace('<svg', '<svg style="width:100%;height:100%"')}</div></div></body>`);
    const qrFile = path.join(OUT, 'z-qr.png'); await big.screenshot({ path: qrFile }); await big.close();
    const decoded = decodeQr(qrFile);
    const api = await ctx.request.get(`${BASE}/api/visitor-passes/pass-token/by-schedule/${sid}`, { headers: { 'x-facets-event-id': '77D32DDB-D3E9-4EA2-C002-08DF09F52193', Authorization: 'Bearer ' + token }, failOnStatusCode: false });
    const real = (await api.json().catch(() => null))?.data || '';
    check('Z7', 'the QR on the pass is NOT the stock placeholder', !/qr\.net/i.test(decoded) && decoded.length > 0, `decoded "${decoded.slice(0, 40)}"`, 'QA', 'critical');
    check('Z8', "the QR is the visitor's signed pass token (the code the gate accepts)", decoded.length > 100 && decoded === real, `decoded length ${decoded.length}, token length ${real.length}, equal=${decoded === real}`, 'QA', 'critical');
    const qrPos = await p.evaluate(() => { const b = document.querySelector('.pc-badge').getBoundingClientRect(); const q = document.querySelector('.pc-qrbox').getBoundingClientRect(); return { right: Math.round(b.right - q.right), left: Math.round(q.left - b.left) }; });
    check('Z9', 'the QR sits inside the pass with a clear margin (not touching the edge)', qrPos.right >= 10 && qrPos.left >= 10, JSON.stringify(qrPos), 'UX', 'high');

    // ---- print: one page at the badge size ----
    const popupP = p.waitForEvent('popup', { timeout: 20000 }).catch(() => null);
    await p.getByRole('button', { name: /Print pass/ }).click();
    const pop = await popupP;
    check('Z10', 'Print opens a print window with the pass', !!pop, '', 'QA', 'critical');
    if (pop) {
      await pop.evaluate(() => { window.print = () => { }; }).catch(() => { });
      await pop.waitForSelector('.pc-badge', { timeout: 15000 }).catch(() => { }); await pop.waitForTimeout(2500);
      const pdf = await pop.pdf({ preferCSSPageSize: true, printBackground: true }); fs.writeFileSync(path.join(OUT, 'z-pass.pdf'), pdf);
      const raw = pdf.toString('latin1'); const pages = (raw.match(/\/Type\s*\/Page\b/g) || []).length;
      const box = (raw.match(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/) || []).slice(3, 5).map(Number);
      check('Z11', 'the print job is one page at 92 x 140 mm', pages === 1 && Math.abs(box[0] / 72 * 25.4 - 92) < 1 && Math.abs(box[1] / 72 * 25.4 - 140) < 1, `${pages} page(s), ${box.join(' x ')} pt`, 'QA', 'critical');
      const inPop = await pop.evaluate(() => { const q = document.querySelector('.pc-qrbox svg'); const band = getComputedStyle(document.querySelector('.pc-band')).backgroundColor; return { svg: !!q, band }; });
      check('Z12', 'the printed page has the sharp (vector) QR and the coloured pass-type band (brand blue when the category has no colour)', inPop.svg && inPop.band !== 'rgba(0, 0, 0, 0)' && inPop.band !== 'rgb(0, 0, 0)', JSON.stringify(inPop), 'QA', 'high');
      await pop.close();
    }
    const unexpected = w.failed.filter((x) => !/403 GET registrations/.test(x));
    check('Z13', 'no failed API calls or script errors', unexpected.length === 0 && w.errors.length === 0, `failed=${unexpected.join(',')} errors=${w.errors.join(',')}`.slice(0, 220), 'QA', 'high');
  } catch (e) { check('Z-ABORT', 'ran to the end', false, e.message.split(String.fromCharCode(10)).slice(0, 2).join(' '), 'QA', 'high'); await H.shotTo(p, 'z-abort'); }
  await browser.close(); H.done();
})();
