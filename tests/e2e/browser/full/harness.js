// Shared helpers for the full browser test suites (registration, uploads, admin, security, UX).
// SAFETY: these suites register people, upload files and try hostile input. They only run against a TEST copy: the host must be
// localhost or contain "-v2"/"-test"/"-dev". The test copy must also have its notification function app stopped (or fake
// providers), otherwise OTPs go to real phones/mailboxes. OTP codes are read from the database (SQL_* env vars).
const { chromium } = require('playwright-core');
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');

const BASE = (process.env.BASE || 'https://facets-v2.azurewebsites.net').replace(/\/$/, '');
const host = new URL(BASE).host;
if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && !/-(v2|test|dev)\b/.test(host)) {
  console.error(`Refusing to run against ${host}: not a test host. (Host must be localhost or contain -v2/-test/-dev.)`);
  process.exit(2);
}
const OUT = path.resolve(process.env.OUT || path.join(__dirname, 'out')); fs.mkdirSync(OUT, { recursive: true });
const FINDINGS = path.join(OUT, 'findings.jsonl');

let passN = 0, failN = 0;
const SUITE = process.env.SUITE || path.basename(process.argv[1] || 'suite', '.js');

/** Record a pass/fail check. role: QA | Security | UX | A11y | Admin. sev (for failures): critical|high|medium|low|info. */
function check(id, name, ok, detail = '', role = 'QA', sev = 'medium') {
  (ok ? passN++ : failN++);
  console.log(`${ok ? 'PASS' : 'FAIL'} [${role}] ${id} ${name}${detail ? '  [' + String(detail).replace(/\s+/g, ' ').slice(0, 260) + ']' : ''}`);
  fs.appendFileSync(FINDINGS, JSON.stringify({ suite: SUITE, id, name, ok, role, sev: ok ? null : sev, detail: String(detail).slice(0, 600) }) + '\n');
  return ok;
}
/** Something worth reporting that is not a pass/fail assertion (observation). */
function note(id, name, detail = '', role = 'QA', sev = 'info') {
  console.log(`NOTE [${role}/${sev}] ${id} ${name}${detail ? '  [' + String(detail).replace(/\s+/g, ' ').slice(0, 260) + ']' : ''}`);
  fs.appendFileSync(FINDINGS, JSON.stringify({ suite: SUITE, id, name, ok: null, role, sev, detail: String(detail).slice(0, 600) }) + '\n');
}
function done() { console.log(`\n${SUITE}: ${passN} passed, ${failN} failed`); process.exitCode = failN ? 1 : 0; }

const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
const goodNic = () => '1995' + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(5);
const oldNic = () => String(80 + Math.floor(Math.random() * 15)) + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(4) + 'V';
const ukNumber = () => '7700900' + rnd(3);   // Ofcom drama range: never a real subscriber
const slNumber = () => '077' + rnd(7);

// ---------- database (read-only helpers) ----------
// SQL_TRUSTED=1: a local SQL Server (Windows sign-in, no SQL_ADMIN/SQL_PASSWORD), for a run on a developer machine
const sqlOk = () => !!(process.env.SQL_SERVER && process.env.SQL_DB && ((process.env.SQL_ADMIN && process.env.SQL_PASSWORD) || process.env.SQL_TRUSTED));
function sql(q) {
  const auth = process.env.SQL_TRUSTED ? ['-S', process.env.SQL_SERVER, '-E', '-C'] : ['-S', `tcp:${process.env.SQL_SERVER},1433`, '-U', process.env.SQL_ADMIN, '-P', process.env.SQL_PASSWORD, '-N'];
  return execFileSync('sqlcmd', ['-I', ...auth, '-d', process.env.SQL_DB, '-b', '-h', '-1', '-W', '-s', '|', '-Q', 'SET NOCOUNT ON; ' + q], { encoding: 'utf8' }).trim();
}
function otpFor(digits) {
  for (let i = 0; i < 10; i++) {
    const c = sql(`SELECT TOP 1 Code FROM OTPQueue WHERE (IdentityNumber LIKE '%${digits}' OR SentTo LIKE '%${digits}%') ORDER BY CreatedOn DESC`);
    if (c) return c;
  }
  return '';
}

// ---------- test files ----------
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function pngBytes(w = 64, h = 64, rgb = [51, 105, 175]) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** Writes the set of files the upload tests use and returns their paths. */
function makeFiles(dir = path.join(OUT, 'files')) {
  fs.mkdirSync(dir, { recursive: true });
  const w = (name, data) => { const p = path.join(dir, name); fs.writeFileSync(p, data); return p; };
  const png = pngBytes();
  return {
    png: w('ok.png', png),
    pngBig: w('big-9mb.png', Buffer.concat([png, Buffer.alloc(9 * 1024 * 1024, 7)])),   // valid header, padded past the 8 MB limit
    pngHuge: w('huge-dimensions.png', pngBytes(12000, 12000)),                          // small file, enormous decoded size (decompression bomb shape)
    jpg: w('ok.jpg', Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64')),
    exeAsPng: w('program.png', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 0x90)])),
    htmlAsJpg: w('page.jpg', Buffer.from('<html><script>alert(document.domain)</script></html>')),
    svgScript: w('evil.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(document.domain)</script></svg>')),
    svgAsPng: w('svg-as.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>')),
    polyglot: w('polyglot.png', Buffer.concat([png, Buffer.from('<script>alert(1)</script>')])),   // valid PNG followed by script
    empty: w('empty.png', Buffer.alloc(0)),
    pdf: w('ok.pdf', Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 10 10]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')),
    pdfJs: w('js.pdf', Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')),
    doubleExt: w('photo.php.png', png),
    unicodeName: w('ඡායාරූපය 写真 🙂.png', png),
    txtAsPng: w('notes.png', Buffer.from('hello, this is just text')),
  };
}


// ---------- test staff users (test DB only) ----------
const crypto = require('crypto');
const ROLE_ID = 'E24F4CD1-0759-440E-9A2B-6072880392B6';
/** Creates a staff user in the TEST database. claims: list of permission strings. Returns { id, password }. Idempotent by username (reuses and resets the password). */
function createStaffUser(username, claims, { lockout = true, eventId } = {}) {
  if (!sqlOk()) throw new Error('SQL_* env vars needed');
  if (!/-(v2|test|dev)\b|localhost|^\.\\/.test(process.env.SQL_SERVER)) throw new Error('refusing to write users to a non-test database');
  const pw = 'Qa!' + crypto.randomBytes(9).toString('base64').replace(/[+/=]/g, 'x') + '7b';
  const salt = crypto.randomBytes(16), iter = 10000, key = crypto.pbkdf2Sync(pw, salt, iter, 32, 'sha256');
  const hdr = Buffer.alloc(13); hdr[0] = 1; hdr.writeUInt32BE(1, 1); hdr.writeUInt32BE(iter, 5); hdr.writeUInt32BE(16, 9);
  const hash = Buffer.concat([hdr, salt, key]).toString('base64');
  const existing = sql(`SELECT Id FROM AspNetUsers WHERE NormalizedUserName='${username.toUpperCase()}'`);
  const id = existing || crypto.randomUUID().toUpperCase(); const stamp = crypto.randomUUID();
  let q = 'BEGIN TRAN;';
  if (existing) q += `UPDATE AspNetUsers SET PasswordHash='${hash}', AccessFailedCount=0, LockoutEnd=NULL, LockoutEnabled=${lockout ? 1 : 0}, SecurityStamp='${stamp}' WHERE Id='${id}'; DELETE FROM AspNetUserClaims WHERE UserId='${id}';`;
  else q += `INSERT INTO AspNetUsers (Id,CreatedBy,CreatedOn,IsDeleted,UserName,NormalizedUserName,Email,NormalizedEmail,EmailConfirmed,PasswordHash,SecurityStamp,ConcurrencyStamp,PhoneNumberConfirmed,TwoFactorEnabled,LockoutEnabled,AccessFailedCount)
   VALUES ('${id}','00000000-0000-0000-0000-000000000000',SYSDATETIMEOFFSET(),0,'${username}','${username.toUpperCase()}','${username}@example.test','${username.toUpperCase()}@EXAMPLE.TEST',1,'${hash}','${stamp}','${stamp}',0,0,${lockout ? 1 : 0},0);
   INSERT INTO UserProfile (Id,CreatedBy,CreatedOn,IsDeleted,FirstName,LastName,TimeZone) VALUES ('${id}','00000000-0000-0000-0000-000000000000',SYSDATETIMEOFFSET(),0,'QA','${username}','Sri Lanka Standard Time');
   INSERT INTO AspNetUserRoles (UserId,RoleId) VALUES ('${id}','${ROLE_ID}');`;
  claims.forEach((c, i) => { q += `INSERT INTO AspNetUserClaims (UserRoleClaimId,UserRoleId,UserId,ClaimType,ClaimValue) VALUES (${i + 1},'${ROLE_ID}','${id}','permission','${c}');`; });
  if (eventId && !sql(`SELECT 1 FROM UserAssignedEvent WHERE UserProfileId='${id}' AND EventId='${eventId}'`)) q += `INSERT INTO UserAssignedEvent (Id,UserProfileId,EventId) VALUES (NEWID(),'${id}','${eventId}');`;
  q += 'COMMIT;';
  sql(q);
  return { id, password: pw, username };
}

// ---------- browser ----------
async function launch(opts = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, ignoreHTTPSErrors: true, acceptDownloads: true, ...(opts.context || {}) });
  return { browser, context };
}
const shotTo = async (page, name) => { try { await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); } catch { } };

/** Tracks failed API calls, script errors and console errors on a page. */
function watch(page) {
  const st = { failed: [], errors: [], consoleErrors: [], calls: [] };
  page.on('response', (r) => { const u = r.url(); if (u.includes('/api/')) { st.calls.push(`${r.request().method()} ${r.status()} ${u.split('/api/')[1].split('?')[0]}`); if (r.status() >= 400) st.failed.push(`${r.status()} ${r.request().method()} ${u.split('/api/')[1].split('?')[0]}`); } });
  page.on('pageerror', (e) => st.errors.push(e.message.slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') st.consoleErrors.push(m.text().slice(0, 160)); });
  return st;
}

/** Logs into the admin with the given credentials. Returns { ok, url, toast }. */
async function adminLogin(page, user, password) {
  // The API now allows 10 sign-in attempts a minute per address (HTTP 429): wait out the window and try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    let throttled = false;
    const onResp = (r) => { if (r.url().includes('security/authenticate') && r.status() === 429) throttled = true; };
    page.on('response', onResp);
    await page.goto(BASE + '/login', { waitUntil: 'networkidle' });
    await page.locator('input').first().fill(user); await page.locator('input[type=password]').fill(password);
    await page.getByRole('button', { name: /^login$/i }).click();
    await page.waitForTimeout(3500);
    page.off('response', onResp);
    if (!throttled) break;
    await page.waitForTimeout(65000);
  }
  return { ok: new URL(page.url()).pathname.startsWith('/admin'), url: page.url() };
}

/** POST /api/security/authenticate that waits out the per-address limit (HTTP 429) instead of failing. */
async function loginRetry(callFn, email, password) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await callFn('POST', 'security/authenticate', { json: { email, password } });
    if (r.status !== 429) return r;
    await new Promise((res) => setTimeout(res, 65000));
  }
  return callFn('POST', 'security/authenticate', { json: { email, password } });
}

const WEIRD_NAME = 'a"b;c--<img src=x onerror=alert(1)>.png';   // not creatable on Windows: upload it as an in-memory file with this name
module.exports = { createStaffUser, WEIRD_NAME, BASE, OUT, check, note, done, rnd, goodNic, oldNic, ukNumber, slNumber, sql, sqlOk, otpFor, makeFiles, pngBytes, launch, shotTo, watch, adminLogin, loginRetry, SUITE };
