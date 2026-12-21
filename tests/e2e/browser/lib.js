const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');

const HEADLESS = process.env.HEADLESS === '1';
const PACE = parseInt(process.env.PACE || (HEADLESS ? '0' : '900'), 10); // ms pause after each action
const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

let shotNo = 0;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function launch() {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: HEADLESS,
    slowMo: HEADLESS ? 0 : 250,
    args: ['--window-size=1440,960', '--window-position=40,20', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext({
    viewport: HEADLESS ? { width: 1440, height: 900 } : null,
    ignoreHTTPSErrors: true,
    acceptDownloads: true,
    permissions: ['camera'],
  });
  // Narration banner that survives navigations (re-rendered from sessionStorage on each document load).
  await context.addInitScript(() => {
    const render = () => {
      let t = null;
      try { t = sessionStorage.getItem('__wt'); } catch { }
      let el = document.getElementById('__wt');
      if (!t) { if (el) el.remove(); return; }
      if (!el) {
        el = document.createElement('div');
        el.id = '__wt';
        el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;' +
          'background:rgba(20,20,28,.92);color:#fff;font:600 17px system-ui,sans-serif;padding:12px 22px;border-radius:12px;' +
          'box-shadow:0 6px 24px rgba(0,0,0,.4);border:1px solid #d4af37;max-width:80vw;text-align:center;pointer-events:none';
        (document.body || document.documentElement).appendChild(el);
      }
      el.textContent = t;
    };
    document.addEventListener('DOMContentLoaded', render);
    window.addEventListener('load', render);
    setInterval(render, 700);
  });
  return { browser, context };
}

async function caption(page, text) {
  log('>>', text);
  try { await page.evaluate((t) => { sessionStorage.setItem('__wt', t); }, text); } catch { }
}

async function shot(page, name) {
  const file = path.join(OUT, `${String(++shotNo).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

const pause = (page, ms) => page.waitForTimeout(ms ?? PACE);

// Makes a believable test image (selfie / ID card stand-in) by rendering HTML and screenshotting it.
async function makeImage(browser, file, title, color) {
  const p = await browser.newPage({ viewport: { width: 480, height: 320 } });
  await p.setContent(`<body style="margin:0;background:linear-gradient(135deg,${color},#222);color:#fff;font:700 34px system-ui;display:flex;align-items:center;justify-content:center;height:320px;text-align:center">${title}</body>`);
  await p.screenshot({ path: file });
  await p.close();
  return file;
}

module.exports = { launch, caption, shot, pause, makeImage, log, OUT, HEADLESS, PACE };
