# Tester findings: status after the fix round

The external test report was run against commit `63d20d9`, which is the commit before this round of
fixes, so every finding was real. This page says what was found, what was changed, how it was checked,
and what is still open.

Each fix below was checked against the running system (local API + the local `Facets` database +
real browser), not only by reading the code. The checks are repeatable: they are listed at the end.

## Critical / high

| # | Finding | Status | What was done |
|---|---|---|---|
| 1 | Public users could pick staff passes (Organizer, Security, Exhibitor …) | Fixed | Only visitor pass types can be listed or registered on the public site and kiosk (`PublicPassCategoryRules`). Enforced in the checkout, the kiosk and the shared registration store (which the older public registration endpoint also uses), and the public category list/quote no longer include staff categories. The free Member pass now needs a real association membership. |
| 2 | OnePay webhook recorded the payment but never confirmed the registration | Fixed | The webhook now uses the same finaliser as the other payment paths: invoice becomes Paid, registration is Confirmed, the signed pass is issued and the pass email/SMS is sent. Repeat notifications are ignored instead of failing. A failed payment gives no pass. |
| 3 | UI showed LKR 3,000, backend charged LKR 9,000 | Fixed | The pass card now shows the rate "per day", and the payment screen shows the real total from a new quote endpoint that uses the same calculation as the invoice, so the figure shown is the figure charged. The Pay button stays disabled until the total is known. |
| 4 | Visitor tokens accepted by some staff endpoints | Fixed | A guard (`PublicTokenScopeMiddleware`) confines visitor tokens to the public routes. Staff tokens are unaffected. Checked on user profile, change-password, registration sessions and event list: all return 403 for a visitor token. |
| 5 | Pass endpoints did not check the visitor owns the pass | Fixed | Pass view, PDF and wallet endpoints, invoice status and "start payment" check the visitor's verified identity against the registration/invoice. The older public endpoints that return visitor records, ID documents and registrations by id got the same check, and "list all registrations" is refused. |
| 6 | Kiosk staff-assist payment had no staff login | Fixed | Recording a payment by hand needs a staff sign-in (an account with the on-site registration permission); who authorised it is stored in the payment reference. Still disabled outright in open mode outside Development. |
| 7 | No OTP rate limiting or attempt limit | Fixed (per number) | A code is dead after 5 wrong guesses, and at most 5 codes can be requested per number/ID in 15 minutes. Needs one database column (migration `AddOtpFailedAttempts`). See "Still open" for per-IP limits. |

## Other

| Finding | Status | What was done |
|---|---|---|
| Registration form loses data on Back | Fixed | Details, the identity entries (and chosen files) are kept; a verified mobile number stays verified, an unverified draft still needs its code. |
| Identity validation gaps | Fixed | ID type is required; NIC (9 digits + V/X or 12 digits) and passport format are checked; both selfie and ID photo are required; file type and size (8 MB) are checked; "Driver's licence" was removed because it was sent as a passport number. The server enforces the same rules. |
| Returning visitors could not register at the kiosk | Fixed | The kiosk reuses an existing visitor and picks up an unfinished earlier attempt; a paid registration gives a clean "already registered". |
| 401 responses had CORS problems | Fixed | CORS now runs before authentication, so 401/403 answers carry the CORS header and the browser shows "please sign in" instead of a CORS error. |
| Checkout not fully transactional | Mitigated | If anything fails after the registration is created, it is put back to hidden/Pending so the visitor is not left "registered" without paying, and a retry resumes it. A single database transaction was not used because the flow also writes files and sends notifications that cannot be rolled back. |
| Main Register button opens the older flow | Fixed | The landing page's "Register Today" now opens the new flow (`/register`). The older `/visitor/register` flow has since been removed; that address redirects to `/register`. |

## Also changed

- Admin/staff login now locks an account for a few minutes after repeated wrong passwords (it never did before).
- A visitor who registers part-way through a multi-day event is registered, and charged, for the days still ahead.

## Still open

- **No per-IP rate limit.** OTP limits are per phone number/ID. A per-IP limit is easy to add but needs the
  proxy settings (forwarded headers) checked on Azure first, otherwise every visitor would share one address.
- **Older public endpoints are still anonymous in places.** Registering a visitor, uploading documents for a
  visitor id, the ID availability check and visitor search accept anonymous callers (they run before the
  visitor can have a token in the older flow).
- **Older OTP send returns the full phone/email** of the registered visitor for any ID number. The older UI
  uses that value to decide SMS vs email, so masking it needs a matching UI change.
- **OnePay notifications are not signature-checked.** Only the Function key protects the webhook. Add OnePay's
  verification if they provide one. Also confirm `PaymentGateway:Provider` is **not** `Fake` in Azure (the fake
  callback has no signature).
- **Real card payments, real SMS/email delivery and the physical badge printer** were not tested (no credentials or hardware here).

## Deploy notes for these changes

1. Run the idempotent SQL (`docs/sql/registration-migrations.sql`) on the target database first. It now also adds
   `OTPQueue.FailedAttempts`. Without it the OTP step fails.
2. The **Functions app** now finalises paid registrations itself, so it must have `PassTokenConfig__SigningKey`,
   `PassTokenConfig__Issuer`, `PassTokenConfig__Audience` and `PublicSite__BaseUrl` (same values as the API).
   If the signing key is missing, the webhook returns an error instead of confirming the registration.
3. Deploy API, front end and Functions app together.

## How it was checked

The repeatable suite lives in [tests/e2e](../tests/e2e/README.md) (API checks, browser runs for the online flow, the
kiosk and the emailed pass link, plus a read-only smoke test that is safe on UAT). It was run against a separate Azure
test copy with mock payments (51/51 API checks, all browser runs passing) and the smoke test against UAT (26/26).
The earlier local runs reported:

- 36 API checks: staff categories, quote vs invoice, ownership, visitor token on staff endpoints, CORS on 401/403, OTP lock, identity validation, kiosk staff-assist: all passed.
- OnePay webhook: the real webhook function was called with a success, a repeat and a failure notification (8 checks): all passed.
- Kiosk retry / returning visitor / already registered (4 checks): all passed.
- Real browser: online wizard (per-day card, details and identity kept on Back, Pay button shows the real total, payment, pass) and the kiosk flow: passed.
