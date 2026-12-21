// Pay at Event registrations are paid at the counter: the counter takes the cash, creates the invoice, issues the pass and sends the email/SMS.
// Uses a registration left by s11 (Confirmed, no invoice, no pass). The notification function app must be stopped (the email/SMS go to the queues).
const H = require('./harness');
const { check, note, BASE, sql } = H;
const EVENT = '77D32DDB-D3E9-4EA2-C002-08DF09F52193';
(async () => {
  const { browser } = await H.launch(); const ctx = browser.contexts()[0]; const p = await ctx.newPage();
  try {
    const row = sql(`SELECT TOP 1 CAST(r.Id AS varchar(40)), CAST(r.VisitorId AS varchar(40)) FROM VisitorRegistration r JOIN Visitor v ON v.Id=r.VisitorId WHERE r.PassToken IS NULL AND r.RegisteredToEventOnsite=0 AND r.EventId='${EVENT}' AND v.NICNumber IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Invoice i WHERE i.VisitorRegistrationId=r.Id) AND r.CreatedOn > DATEADD(hour,-3,SYSUTCDATETIME()) ORDER BY r.CreatedOn DESC`).split('|');
    check('K0', 'a Pay at Event registration is waiting for payment', row.length === 2 && row[0].length > 30, row.join('|'), 'QA', 'high');
    let token = null; p.on('response', async (r) => { if (r.url().includes('security/authenticate') && r.ok()) { try { const j = await r.json(); token = j?.data?.bearerToken; } catch { } } });
    const lg = await H.adminLogin(p, process.env.QA_ADMIN_USER, process.env.QA_ADMIN_PASSWORD);
    check('K1', 'admin login works', lg.ok && !!token, String(token).slice(0, 60), 'QA', 'critical');
    const api = async (method, path, json) => { const r = await ctx.request.fetch(BASE + '/api/' + path, { method, headers: { 'x-facets-event-id': EVENT, Authorization: 'Bearer ' + token }, data: json, failOnStatusCode: false }); let j = null; try { j = await r.json(); } catch { } return { status: r.status(), json: j }; };
    // The counter charges the invoice total; try the possible totals (1, 2 or 3 days; the multi-day cap is 5,000) until it tallies.
    let pay = null;
    for (const amount of [3000, 5000, 6000, 9000]) {
      pay = await api('POST', 'payments', { registrationId: row[0], visitorId: row[1], amount, paymentMethod: 'Cash', rateType: 'PerDay' });
      note('K3', `counter payment with amount ${amount}`, `${pay.status} ${JSON.stringify(pay.json).slice(0, 200)}`, 'QA');
      if (pay.status < 300 || !/tally/i.test(JSON.stringify(pay.json))) break;
    }
    const after = sql(`SELECT (SELECT COUNT(*) FROM Invoice i WHERE i.VisitorRegistrationId='${row[0]}'), (SELECT TOP 1 CAST(PaymentStatus AS varchar(20)) FROM Invoice i WHERE i.VisitorRegistrationId='${row[0]}'), CASE WHEN r.PassToken IS NULL THEN 'none' ELSE 'issued' END FROM VisitorRegistration r WHERE r.Id='${row[0]}'`).split('|');
    check('K4', 'the counter took the payment: an invoice exists and is paid', after[0] === '1' && /paid/i.test(after[1] || ''), after.join('|'), 'QA', 'high');
    check('K5', 'the pass was issued when the payment was taken', after[2] === 'issued', after.join('|'), 'QA', 'high');
  } catch (e) { check('K-ABORT', 'suite ran to the end', false, e.message.split('\n')[0], 'QA', 'high'); }
  await browser.close(); H.done();
})();
