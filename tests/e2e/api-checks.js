// API checks for the registration / payment / security findings. Creates test visitors and registrations, so run it only
// against a TEST environment (never production). Never prints secrets.
// env: API, EVENT, VISITOR_CAT, ORGANIZER_CAT (a staff category), COUNTRY, FUNC_URL, FUNC_KEY (OnePay webhook function),
//      OTP: either OTP_CODE (dev bypass, e.g. 000000) or SQL_SERVER, SQL_DB, SQL_ADMIN, SQL_PASSWORD to read the code from OTPQueue.
//      CORS_ORIGIN (default http://localhost:4200). The environment must run the MOCK gateway (PaymentGateway__Provider=Fake + AllowFake).
const { execFileSync } = require('child_process');

const BASE = process.env.API;
const EVENT = process.env.EVENT;
const VISITOR_CAT = process.env.VISITOR_CAT;
const ORGANIZER_CAT = process.env.ORGANIZER_CAT;
const COUNTRY = process.env.COUNTRY;
const ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4200';
const rnd = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
// A new-format NIC the API accepts: year + day-of-year (001-366) + 5 digits. Random digits would often fail the day-of-year check.
const nic = () => '19' + rnd(2) + String(1 + Math.floor(Math.random() * 366)).padStart(3, '0') + rnd(5);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -> ' + extra : ''}`); };
const msg = (j) => JSON.stringify(j?.errors ?? j).slice(0, 160);

function sql(query) {
  return execFileSync('sqlcmd', ['-I', '-S', `tcp:${process.env.SQL_SERVER},1433`, '-d', process.env.SQL_DB, '-U', process.env.SQL_ADMIN,
    '-P', process.env.SQL_PASSWORD, '-N', '-h', '-1', '-W', '-b', '-Q', `SET NOCOUNT ON; ${query}`], { encoding: 'utf8' }).trim();
}
const lastOtp = (mobile) => process.env.OTP_CODE || sql(`SELECT TOP 1 Code FROM OTPQueue WHERE (IdentityNumber='${mobile}' OR SentTo='${mobile}') AND Verified=0 ORDER BY CreatedOn DESC`);

async function call(method, path, { token, body, form, headers = {} } = {}) {
  const h = { 'x-facets-event-id': EVENT, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let b;
  if (form) b = form; else if (body) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
  const r = await fetch(BASE + path, { method, headers: h, body: b });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json, text, headers: r.headers };
}

async function visitorToken(mobile) {
  const s = await call('POST', '/api/public/otp-manager/contact/send', { body: { mobileNumber: mobile, email: `qa${rnd(6)}@example.test` } });
  if (s.status >= 300) return { err: `send HTTP ${s.status} ${msg(s.json)}` };
  const code = lastOtp(mobile);
  const r = await call('POST', '/api/public/otp-manager/contact/verify', { body: { mobileNumber: mobile, code } });
  return { token: r.json?.data?.authToken, err: r.json?.data?.authToken ? null : `verify HTTP ${r.status} ${msg(r.json)}` };
}

function checkoutForm({ nic, mobile, cat, files = true, idType = 'NIC', first = 'Sec', last = 'Tester' }) {
  const f = new FormData();
  f.append('VisitorIdentityType', idType);
  f.append(idType === 'NIC' ? 'NICNumber' : 'PassportNumber', nic);
  f.append('CountryId', COUNTRY); f.append('FirstName', first); f.append('LastName', last);
  f.append('MobileNumber', mobile); f.append('Email', `qa${rnd(6)}@example.test`); f.append('PassCategoryId', cat);
  if (files) {
    f.append('Files[0].Key', 'ProfileImage'); f.append('Files[0].Value', new Blob([PNG], { type: 'image/png' }), 'selfie.png');
    f.append('Files[1].Key', 'NIC'); f.append('Files[1].Value', new Blob([PNG], { type: 'image/png' }), 'id.png');
  }
  return f;
}

async function webhook(invoiceId, status) {
  const body = {
    transaction_id: 'AZ-WEBHOOK-' + Date.now() + rnd(3), pl_ref_no: 'PL1', status, status_message: status === 1 ? 'SUCCESS' : 'FAILED',
    additional_data: `invoiceId:${invoiceId};referenceNumber:X`, dt: new Date().toISOString(),
  };
  const r = await fetch(`${process.env.FUNC_URL}/api/onepay/notify-payment-update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-functions-key': process.env.FUNC_KEY }, body: JSON.stringify(body),
  });
  return { status: r.status, text: (await r.text()).slice(0, 200) };
}

async function paidCheckout(label) {
  const mobile = '077' + rnd(7);
  const t = await visitorToken(mobile);
  if (!t.token) return { err: t.err };
  const r = await call('POST', '/api/public/registrations/checkout', { token: t.token, form: checkoutForm({ nic: nic(), mobile, cat: VISITOR_CAT, first: label }) });
  return { token: t.token, mobile, status: r.status, ...(r.json?.data ?? {}), err: r.status === 201 ? null : `checkout HTTP ${r.status} ${msg(r.json)}` };
}

(async () => {
  console.log(`Target: ${BASE}`);
  console.log('== #1 Staff categories on the public site');
  let r = await call('GET', `/api/public/events/${EVENT}/pass-categories`);
  const names = (r.json?.data ?? []).map((c) => c.name);
  check('public category list has no staff categories', r.status === 200 && !names.includes('Organizer') && !names.includes('Security'), names.join(', '));
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${ORGANIZER_CAT}`);
  check('public category-by-id for a staff category is hidden', r.status === 404, `HTTP ${r.status}`);

  const A_MOBILE = '077' + rnd(7), B_MOBILE = '071' + rnd(7);
  const A = await visitorToken(A_MOBILE), B = await visitorToken(B_MOBILE);
  const tokA = A.token, tokB = B.token;
  check('got visitor tokens (real OTP read from the copy DB)', !!tokA && !!tokB, A.err || B.err || '');
  if (!tokA || !tokB) { console.log('cannot continue without tokens'); process.exit(2); }

  r = await call('POST', '/api/public/registrations/checkout', { token: tokA, form: checkoutForm({ nic: nic(), mobile: A_MOBILE, cat: ORGANIZER_CAT }) });
  check('crafted checkout for a staff (Organizer) pass is refused', r.status === 400, msg(r.json));

  console.log('== #3 Payment amount');
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${VISITOR_CAT}/quote`);
  const q = r.json?.data;
  check('quote endpoint answers with a real total', r.status === 200 && q && q.amount > 0, q ? `LKR ${q.amount} for ${q.days} day(s)` : msg(r.json));
  r = await call('GET', `/api/public/events/${EVENT}/pass-categories/${ORGANIZER_CAT}/quote`);
  check('no quote for a staff category', r.status === 404, `HTTP ${r.status}`);

  console.log('== Checkout validation (identity gaps)');
  r = await call('POST', '/api/public/registrations/checkout', { token: tokA, form: checkoutForm({ nic: '123', mobile: A_MOBILE, cat: VISITOR_CAT }) });
  check('malformed NIC refused', r.status === 400, msg(r.json));
  r = await call('POST', '/api/public/registrations/checkout', { token: tokA, form: checkoutForm({ nic: nic(), mobile: A_MOBILE, cat: VISITOR_CAT, files: false }) });
  check('missing selfie/ID photos refused', r.status === 400, msg(r.json));

  console.log('== Real checkout as visitor A; amount equals the quote; mock gateway');
  r = await call('POST', '/api/public/registrations/checkout', { token: tokA, form: checkoutForm({ nic: nic(), mobile: A_MOBILE, cat: VISITOR_CAT }) });
  const c = r.json?.data;
  check('checkout created', r.status === 201 && c?.invoiceId, msg(r.json));
  check('invoice total == quoted total', c && q && Number(c.amount) === Number(q.amount), c ? `invoice ${c.amount} vs quote ${q?.amount}` : '');

  if (c?.invoiceId) {
    console.log('== Ownership');
    r = await call('POST', `/api/public/registrations/checkout/${c.invoiceId}/pay`, { token: tokB, body: {} });
    check("B cannot start payment for A's invoice", r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations/checkout/${c.invoiceId}/status`, { token: tokB });
    check("B cannot read A's invoice status", r.status === 404, `HTTP ${r.status}`);
    r = await call('POST', `/api/public/registrations/checkout/${c.invoiceId}/pay`, { token: tokA, body: {} });
    const redirect = r.json?.data?.redirectUrl;
    check('A can start own payment (mock gateway redirect)', r.status === 200 && !!redirect, `HTTP ${r.status} ${redirect ?? ''}`.slice(0, 160));
    if (redirect) {
      const fg = await fetch(redirect.startsWith('http') ? redirect : BASE + redirect);
      const html = await fg.text();
      check('mock gateway page is served on the Azure copy (AllowFake)', fg.status === 200 && /Fake Payment Gateway/.test(html), `HTTP ${fg.status}`);
    }

    r = await call('POST', '/api/public/payments/gateway-callback', { body: { invoiceId: c.invoiceId, gatewayReference: 'AZ-' + Date.now(), success: true } });
    check('mock payment confirmation finalises the registration', r.status === 200, `HTTP ${r.status}`);

    r = await call('GET', `/api/public/registrations/${c.registrationId}/pass`, { token: tokA });
    check('A can open own pass', r.status === 200 && !!r.json?.data?.passToken, `HTTP ${r.status}`);
    const passTok = r.json?.data?.passToken;
    r = await call('GET', `/api/public/registrations/${c.registrationId}/pass`, { token: tokB });
    check("B cannot open A's pass", r.status === 404 && !r.text.includes('passToken'), `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations/${c.registrationId}/pass.pdf`, { token: tokB });
    check("B cannot download A's pass PDF", r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations/${c.registrationId}/pass.pdf`, { token: tokA });
    check('A can download own pass PDF', r.status === 200, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations?visitorId=${c.visitorId}`, { token: tokB });
    check("B cannot list A's registrations", r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations`, { token: tokB });
    check('listing all registrations (no visitorId) is refused', r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/visitors/${c.visitorId}`, { token: tokB });
    check("B cannot read A's visitor record", r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/visitors/${c.visitorId}/documents`, { token: tokB });
    check("B cannot read A's ID documents", r.status === 404, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/visitors/${c.visitorId}`, { token: tokA });
    check('A can read own visitor record', r.status === 200, `HTTP ${r.status}`);
    if (passTok) {
      r = await call('POST', '/api/public/pass-links/view', { body: { token: passTok } });
      check('pass-link (email link) view works with the signed token', r.status === 200, `HTTP ${r.status}`);
      r = await call('POST', '/api/public/pass-links/view', { body: { token: passTok + 'x' } });
      check('pass-link refuses a tampered token', r.status >= 400 && r.status < 500, `HTTP ${r.status}`);
    }
  }

  console.log('== Visitor token on staff endpoints + CORS on errors');
  r = await call('GET', '/api/security/users/00000000-0000-0000-0000-000000000001/profile', { token: tokA });
  check('visitor token refused on a staff endpoint (user profile)', r.status === 403, `HTTP ${r.status}`);
  r = await call('PUT', '/api/security/users/00000000-0000-0000-0000-000000000001/profile/change-password', { token: tokA, body: { currentPassword: 'x', newPassword: 'y' } });
  check('visitor token refused on change-password', r.status === 403, `HTTP ${r.status}`);
  r = await call('GET', '/api/registrations/00000000-0000-0000-0000-000000000001/pavilion-sessions', { token: tokA });
  check('visitor token refused on registration pavilion sessions', r.status === 403, `HTTP ${r.status}`);
  r = await call('GET', '/api/events', { token: tokA });
  check('visitor token refused on staff event list', r.status === 403, `HTTP ${r.status}`);
  r = await call('GET', '/api/lookups/countries');
  check('lookups still reachable', r.status === 200, `HTTP ${r.status}`);
  r = await call('GET', '/api/gate/counts?gate=Main%20Gate', { headers: { Origin: ORIGIN } });
  check('401 response carries CORS header', r.status === 401 && r.headers.get('access-control-allow-origin') === ORIGIN, `HTTP ${r.status}, ACAO=${r.headers.get('access-control-allow-origin')}`);
  r = await call('GET', '/api/security/users/00000000-0000-0000-0000-000000000001/profile', { token: tokA, headers: { Origin: ORIGIN } });
  check('403 response carries CORS header', r.status === 403 && r.headers.get('access-control-allow-origin') === ORIGIN, `ACAO=${r.headers.get('access-control-allow-origin')}`);

  console.log('== OTP brute force');
  const C_MOBILE = '075' + rnd(7);
  await call('POST', '/api/public/otp-manager/contact/send', { body: { mobileNumber: C_MOBILE, email: `qa${rnd(6)}@example.test` } });
  const real = lastOtp(C_MOBILE);
  const results = [];
  for (let i = 0; i < 7; i++) {
    let guess = String(111111 + i); if (guess === real) guess = String(222222 + i);
    const v = await call('POST', '/api/public/otp-manager/contact/verify', { body: { mobileNumber: C_MOBILE, code: guess } });
    results.push(JSON.stringify(v.json?.errors ?? '').match(/Too many[^"]*|Invalid OTP/)?.[0] ?? `HTTP ${v.status}`);
  }
  check('wrong codes are counted, then the code is locked', results.slice(0, 5).every((x) => x === 'Invalid OTP') && /Too many/.test(results[5]), results.join(' | '));
  const lockedReal = await call('POST', '/api/public/otp-manager/contact/verify', { body: { mobileNumber: C_MOBILE, code: real } });
  check('even the correct code is refused once locked', lockedReal.status >= 400, `HTTP ${lockedReal.status}`);

  console.log('== Send throttle');
  const D_MOBILE = '076' + rnd(7); const sends = [];
  for (let i = 0; i < 7; i++) { const s = await call('POST', '/api/public/otp-manager/contact/send', { body: { mobileNumber: D_MOBILE, email: `qa${rnd(6)}@example.test` } }); sends.push(s.status); }
  check('OTP send is throttled after 5 requests', sends.slice(0, 5).every((x) => x < 300) && sends.slice(5).some((x) => x >= 400), sends.join(','));

  console.log('== OnePay webhook through the DEPLOYED function (real HTTP, function key)');
  const a = await paidCheckout('Hook');
  check('webhook test checkout created', !!a.invoiceId, a.err || `amount ${a.amount}`);
  if (a.invoiceId) {
    r = await call('GET', `/api/public/registrations/${a.registrationId}/pass`, { token: a.token });
    check('BEFORE the webhook there is no pass', r.status === 404, `HTTP ${r.status}`);
    let w = await webhook(a.invoiceId, 1);
    check('webhook accepted a success notification', w.status >= 200 && w.status < 300, `HTTP ${w.status} ${w.text}`);
    r = await call('GET', `/api/public/registrations/${a.registrationId}/pass`, { token: a.token });
    check('AFTER the webhook the visitor has a signed pass', r.status === 200 && !!r.json?.data?.passToken, `HTTP ${r.status}`);
    r = await call('GET', `/api/public/registrations/checkout/${a.invoiceId}/status`, { token: a.token });
    check('invoice reads as paid', r.status === 200 && JSON.stringify(r.json).toLowerCase().includes('paid'), JSON.stringify(r.json?.data));
    w = await webhook(a.invoiceId, 1);
    check('a repeated success notification is harmless', w.status >= 200 && w.status < 300, `HTTP ${w.status} ${w.text}`);
    const wNoKey = await fetch(`${process.env.FUNC_URL}/api/onepay/notify-payment-update`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    check('webhook without the function key is rejected', wNoKey.status === 401, `HTTP ${wNoKey.status}`);
  }
  const b = await paidCheckout('HookFail');
  if (b.invoiceId) {
    const w = await webhook(b.invoiceId, 0);
    check('webhook handled a failure notification', w.status >= 200 && w.status < 300, `HTTP ${w.status} ${w.text}`);
    r = await call('GET', `/api/public/registrations/${b.registrationId}/pass`, { token: b.token });
    check('a failed payment gives NO pass', r.status === 404, `HTTP ${r.status}`);
  } else check('webhook failure-case checkout created', false, b.err);

  console.log('== Kiosk (open mode, mock terminal)');
  const KNIC = nic();
  r = await call('GET', '/api/kiosk/config');
  check('kiosk config resolves an event/counter', r.status === 200 && !r.json?.data?.problem, msg(r.json?.data ?? r.json));
  r = await call('POST', '/api/kiosk/registrations', { form: checkoutForm({ nic: KNIC, mobile: '0772' + rnd(6), cat: VISITOR_CAT }) });
  const k = r.json?.data;
  check('kiosk registration created (paid, pending)', r.status === 201 && k?.requiresPayment === true, msg(r.json));
  r = await call('POST', '/api/kiosk/registrations', { form: checkoutForm({ nic: nic(), mobile: '0772' + rnd(6), cat: ORGANIZER_CAT }) });
  check('crafted KIOSK registration for a staff pass is refused', r.status === 400, msg(r.json));
  if (k?.invoiceId) {
    const path = `/api/kiosk/registrations/${k.invoiceId}/staff-assist-payment`;
    r = await call('POST', path, { body: { referenceNumber: 'REF123' } });
    check('staff-assist without a staff sign-in is refused (400, or 404 when the feature is off in open mode)', r.status === 400 || r.status === 404, msg(r.json));
    r = await call('POST', path, { body: { referenceNumber: 'REF123', staffUserName: 'nobody-' + rnd(4), staffPassword: 'wrong-password' } });
    check('staff-assist with wrong staff credentials is refused (400, or 404 when the feature is off in open mode)', r.status === 400 || r.status === 404, msg(r.json));
    const again = await call('POST', '/api/kiosk/registrations', { form: checkoutForm({ nic: KNIC, mobile: '0772' + rnd(6), cat: VISITOR_CAT }) });
    check('same person at the kiosk again: picked up, not refused', again.status === 201 && again.json?.data?.registrationId === k.registrationId, `HTTP ${again.status} ${again.status !== 201 ? msg(again.json) : ''}`);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(2); });
