// Suite 20: the team member pass (team member > Pass Generation): drawn from the layout saved on the Pass Template screen, with the real QR code and photo.
// env as for s2; TM_ID = the id of a team member registered for the event (one with a photo shows it).
const { execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const H = require('./harness');
const { check, note, BASE, OUT } = H;
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';

const decodeQr = (file) => { try { return execFileSync('python', ['-c', "import sys,cv2;i=cv2.imread(sys.argv[1]);v,_,_=cv2.QRCodeDetectorAruco().detectAndDecode(i);print(v)", file], { encoding: 'utf8' }).trim(); } catch { return ''; } };

(async () => {
  const tm = process.env.TM_ID;
  const { browser } = await H.launch({ viewport: { width: 1300, height: 950 }, context: { acceptDownloads: true } }); const ctx = browser.contexts()[0]; const p = await ctx.newPage(); const w = H.watch(p);
  try {
    let token = null, tpl = null;
    p.on('response', async (r) => {
      if (r.url().includes('security/authenticate') && r.ok()) { try { token = (await r.json())?.data?.bearerToken; } catch { } }
      if (r.url().includes('team-member-passes/template') && r.ok()) { try { tpl = (await r.json())?.data; } catch { } }
    });
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD); check('T0', 'admin login', lg.ok || !!token, '', 'QA', 'critical');
    await p.waitForTimeout(1500);
    await p.goto(`${BASE}/admin/team-member/pass-generation/print/${tm}`, { waitUntil: 'networkidle' }).catch(() => { });
    await p.waitForSelector('canvas#canvasFront', { timeout: 40000 }).catch(() => { });
    await p.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => /Print/.test(x.innerText)); return b && !b.disabled; }, null, { timeout: 40000 }).catch(() => { });
    await p.waitForTimeout(1500);

    const dims = await p.evaluate(() => { const c = document.getElementById('canvasFront'); const mm = (px) => Math.round(px * 25.4 / 96 * 10) / 10; return { w: mm(c.offsetWidth), h: mm(c.offsetHeight) }; });
    check('T1', 'the pass is drawn from the saved layout at its saved size (92 x 140 mm)', Math.abs(dims.w - 92) < 0.8 && Math.abs(dims.h - 140) < 0.8, JSON.stringify(dims), 'QA', 'critical');
    check('T1b', 'Print is available once the pass is drawn', await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Print/.test(x.innerText)); return !!b && !b.disabled; }), '', 'QA', 'critical');
    const fontOk = await p.evaluate(() => document.fonts.check('600 16px Jost'));
    check('T2', 'the pass typeface is loaded (clean sans-serif, not the browser serif)', fontOk, '', 'UX', 'medium');

    // what the server sent: the real photo, the date range
    const imgs = (JSON.parse(tpl?.template || '{"objects":[]}').objects || []).filter((o) => o.type === 'image');
    const photo = imgs.find((o) => /^data:image/.test(o.src || ''));
    const qrStand = imgs.find((o) => /qr-code\.png$/i.test(o.src || '') || /^data:image/.test(o.src || '') && o !== photo);
    check('T3', "the team member's own photo is in the pass (not the stand-in picture)", !!photo && imgs.every((o) => !/user-profile\.png$/i.test(o.src || '')), `images: ${imgs.map((o) => (o.src || '').slice(0, 26)).join(' | ')}`, 'QA', 'critical');
    const texts = JSON.stringify(tpl?.template || '').match(/\d\d(?: - \d\d)? [A-Z][a-z]{2} 20\d\d/g) || [];
    note('T4', 'dates on the pass', texts.join(', '), 'QA');
    const dates = H.sql(`SELECT CONVERT(varchar(10), MIN(DATEADD(minute,330,[Date])),120) + ' ' + CONVERT(varchar(10), MAX(DATEADD(minute,330,[Date])),120) FROM EventDate WHERE EventId='${EVENT}'`).trim().split(' ');
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const expected = dates[0].slice(0, 7) === dates[1].slice(0, 7) ? `${dates[0].slice(8, 10)} - ${dates[1].slice(8, 10)} ${mon[Number(dates[1].slice(5, 7)) - 1]} ${dates[1].slice(0, 4)}` : '';
    check('T5', 'the pass shows the whole event (first to last day), as in the database', !!expected && texts.includes(expected), `expected "${expected}", got "${texts.join(', ')}"`, 'QA', 'critical');

    // the QR: read it straight from the drawn pass
    const png = await p.evaluate(() => document.getElementById('canvasFront').toDataURL('image/png'));
    const file = path.join(OUT, 't-canvas.png'); fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
    // enlarge so the small QR is decodable
    const big = await ctx.newPage(); await big.setViewportSize({ width: 1400, height: 2200 }); await big.setContent(`<body style="margin:0;background:#fff"><img id=i src="${png}" style="width:1041px;height:1587px;image-rendering:pixelated"></body>`);
    await big.waitForSelector('#i'); const bigFile = path.join(OUT, 't-canvas-big.png'); await big.screenshot({ path: bigFile, clip: { x: 0, y: 0, width: 1041, height: 1587 } }); await big.close();
    const decoded = decodeQr(bigFile);
    let obj = null; try { obj = JSON.parse(decoded); } catch { }
    check('T6', 'the QR on the pass is the team member code (event, team member, type) - not the stand-in picture', !!obj && obj.type === 'teamMember' && String(obj.teamMemberId).toLowerCase() === tm.toLowerCase() && String(obj.eventId).toLowerCase() === EVENT.toLowerCase(), `decoded "${decoded.slice(0, 110)}"`, 'QA', 'critical');
    const ver = await ctx.request.put(`${BASE}/api/team-member-passes/verify-qr`, { headers: { 'x-facets-event-id': EVENT, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, data: { eventId: obj?.eventId, teamMemberId: obj?.teamMemberId }, failOnStatusCode: false });
    const verJson = await ver.json().catch(() => null);
    check('T7', 'scanning that QR at the gate (Pass Verification) finds the team member', ver.ok() && !!verJson?.data, `${ver.status()} ${JSON.stringify(verJson?.data || verJson).slice(0, 120)}`, 'QA', 'critical');
    await H.shotTo(p, 't1-team-pass');

    // the band: the category colour, with readable text
    const band = await p.evaluate(() => { const c = document.getElementById('canvasFront'); const ctx2 = c.getContext('2d'); const y = c.height - 30; const px = ctx2.getImageData(8, y, 1, 1).data; return [px[0], px[1], px[2]]; });
    note('T8', 'band colour at the bottom edge (rgb)', band.join(','), 'QA');
    check('T8b', 'the bottom band is drawn in a colour (not white/blank)', !(band[0] > 245 && band[1] > 245 && band[2] > 245), band.join(','), 'UX', 'medium');

    // print: one picture at the pass size, sharp
    const popupP = p.waitForEvent('popup', { timeout: 20000 }).catch(() => null);
    await p.getByRole('button', { name: /Print/ }).click();
    const pop = await popupP;
    check('T9', 'Print opens a print window with the pass', !!pop, '', 'QA', 'critical');
    if (pop) {
      await pop.evaluate(() => { window.print = () => { }; }).catch(() => { });
      await pop.waitForSelector('img', { timeout: 15000 }).catch(() => { }); await pop.waitForTimeout(1500);
      const nat = await pop.evaluate(() => { const i = document.querySelector('img'); return { w: i.naturalWidth, h: i.naturalHeight }; });
      check('T10', 'the printed picture is large (sharp), 3x the on-screen pass', nat.w >= 900 && nat.h >= 1400, JSON.stringify(nat), 'QA', 'high');
      // (the window prints itself as it opens, so the page set-up is read from the page rather than from a PDF)
      const setup = await pop.evaluate(() => { const css = document.querySelector('style')?.textContent || ''; const i = document.querySelector('img'); const r = i.getBoundingClientRect(); const mm = (px) => Math.round(px * 25.4 / 96 * 10) / 10; return { css, w: mm(r.width), h: mm(r.height) }; });
      check('T11', 'the print page is set to 92 x 140 mm with no margin, and the pass fills it', /@page\{size:9[12]\.\dmm 1(39|40)\.\dmm;margin:0\}/.test(setup.css) && Math.abs(setup.w - 92) < 1 && Math.abs(setup.h - 140) < 1, `${setup.css.slice(0, 60)} img ${setup.w} x ${setup.h} mm`, 'QA', 'critical');
      await pop.close();
    }
    const unexpected = w.failed.filter((x) => !/403 GET registrations/.test(x));
    check('T12', 'no failed API calls or script errors', unexpected.length === 0 && w.errors.length === 0, `failed=${unexpected.join(',')} errors=${w.errors.join(',')}`.slice(0, 220), 'QA', 'high');
  } catch (e) { check('T-ABORT', 'ran to the end', false, e.message.split(String.fromCharCode(10)).slice(0, 2).join(' '), 'QA', 'high'); await H.shotTo(p, 't-abort'); }
  await browser.close(); H.done();
})();
