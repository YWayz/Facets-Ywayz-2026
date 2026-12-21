# Old flow removed and test findings fixed: 28 Nov 2026

Built on the 27 Nov findings in `full-test-report-27-nov-2026.md`. Everything here is in the working tree (not committed) and deployed to the **facets-v2 test copy only**. The live site (`facets-uat`, exhibition.facetssrilanka.com) was not touched and still runs the old code.

## 1. Old flow removed

**Deleted (UI)**: the whole `public/visitor-registration` folder (9 screens with their specs), the old OnePay service and public models, 16 old methods in `public-site.service.ts`, and the `visitor/payment/status` route. `/visitor/register` now redirects to the new `/register` wizard so old bookmarks still work.

**Deleted (API)**: the public visitors, registrations, payments and pavilions controllers; `otp-manager/send` and `verify`; the old `api/onepay/request-payment`; `public/events/{id}/pass-categories/{id}`; the code behind them (OTP generate/verify by ID, public search, availability check, online registration update and cancel, online payment, the "visitor created" OTP handler); and the legacy visitor JSON QR (`visitor-passes/verify-qr`, `verification-details`, the `PassVerification` setting). About 5,400 lines net.

One side effect found while removing: the old "visitor created" handler also fired for **new online buyers in the new flow** and sent them a second, unused code by SMS or email. That stopped.

**Kept on purpose, because nothing replaces them**: the admin counter registration (`/admin/visitor/register`) and every other `modules/visitor` screen, pavilion-session scanning (`verify-qr/pavilion-session`, still JSON QR only), team-member JSON QR scanning, the kiosk, the fake gateway callback used by the test copy.

## 2. Findings fixed

| # | Status | What was done |
|---|---|---|
| S1 look-alike phone takeover | **Fixed** | Numbers are compared in full international form (`ContactValidation.CanonicalMobile`), not by their last 9 digits. For a non-Sri-Lankan number that already belongs to a visitor, the code now goes to the email **on record**, not one the caller types. The response is masked (`q***@e***.test`). |
| S2, S3, S4 (old lookup, OTP echo, anonymous upload) | **Fixed by removal** | The endpoints no longer exist (404). |
| S5 ID documents public by URL | **Fixed** | Containers are private (only event logos stay public). Every file link in API responses carries a 60-minute read token (`FileUrlSigner`, `SignedFileUrlJsonConverter`). A bare stored address now returns 404. |
| S6 low-privilege staff reads | **Fixed** | Profile endpoints are own-record only unless the user has user permissions. Visitor lookup, records, documents and the attendance report need a visitor or report permission. Reading a visitor's documents with `visitor.view` is allowed by design. |
| S9 legacy QR, kiosk fake terminal | **Fixed** | Legacy visitor JSON QR removed. The fake kiosk card terminal is refused outside Development unless `AllowFake` is set. |
| S10, S11 upload limits and 500s | **Fixed** | JPG or PNG only, 5 MB, 25 megapixels, checked on the file header. A bad file gets a clear 400. Checkout validates files before it creates anything. Request body limit 30 MB. |
| S12 login hardening | **Fixed** | One identical login failure message, control characters refused, rate limits (login 30, codes 40, checkout 60 a minute per address). |
| S13 headers | **Fixed** | nosniff, frame, referrer and permissions headers on every response, no `Server` header, Swagger only when enabled, unknown `/api` addresses return 404. The Content-Security-Policy is **report-only** for now. |
| S14 route guards | **Fixed** | Reports and team-member create now need their permission (verified in the browser). |
| Q1 team member edits and photo | **Fixed** | Save on the create screen now updates the details and the new photo and assigns to the event, with a banner explaining it. Verified end to end. |
| Q2 PDF offered but fails | **Fixed** | The form says JPG or PNG only. |
| Q3 62-second decline wait | **Fixed** | A declined return is shown at once when the gateway reports it. Otherwise the wait is about 30 s with a clearer message. |
| Q4, Q5, Q6 | **Fixed** | Empty files refused. Names must be 2 to 100 characters with a letter and no angle brackets (form and server), and the code is not sent until the form is valid. The "too many codes" message now says why. |
| Accessibility | **Partly fixed** | Hint text contrast, registration and login landmarks, error pages explain themselves, kiosk nested control, admin menu markup, "Active" chip contrast, tap sizes. |

## 3. Not fixed, and why

- **S7 TLS key in git history.** Needs a decision: rotate the key first, then rewrite history for everyone. Not done.
- **S8 payment webhook has no verification.** There is no OnePay "check this payment" client in the code, so a proper fix needs OnePay's specification or a sandbox. Not done.
- **Q7 (refresh loses the form), Q8 (shared mobile), S15 (JWT header name).** Left as is, by choice.
- **Admin accessibility.** The older admin pages still have no `<h1>`, some unlabeled controls and list markup errors (the Users page has 10 unnamed buttons).
- **First login to the admin** sends one dashboard request before the event is chosen and gets a 403. It was there before and is harmless, but it shows in the tests.
- **Kiosk open mode** (`KioskSecurity:RequireDeviceAuth` off) still lets anyone register through the kiosk API. It is a setting, not code.

## 4. Test evidence (facets-v2, final build)

| Suite | Passed | Failed | What the remaining failures are |
|---|---|---|---|
| Login | 86 | 4 | JWT header name (S15), first-login 403, and two test-side checks |
| Registration (all buyer types) | 67 | 2 | one timing flake (Sinhala name check); the decline-payment timing failed in this run but passes on a rerun of that section (11 of 11) |
| Uploads | 82 | 0 | none |
| Admin | 45 | 7 | photo-box message wording, and two tests that expected a table layout |
| Security | 47 | 0 | none |
| Accessibility and UX | 161 | 25 | older admin pages; single-button pages flagged as "focus trap" |
| Verify | 28 | 3 | first-login 403, a polyglot PNG that is accepted but re-encoded clean, one test form missing fields |
| Crafted API | 36 | 0 | none |

The security suite and the crafted-API suite pass in full. The old test expectations were updated where behaviour changed on purpose (removed endpoints now answer 404, PDFs are refused, storage is private).

## 5. Before this goes to the live site

The live site has not had any of this. A rollout needs: the database migration `20261125100908_AddMultiDayMaximumTotal` and the 3,000 per day / 5,000 cap pricing rule set in admin; OnePay return addresses checked (the old `/visitor/payment/status` page no longer exists); the container permissions switched to private (done by the code on first use); and a look at the CSP report in the browser console before it is made enforcing.

## 6. Re-run of every browser test on facets-v2 (28 Nov, after the commit)

Run against the committed build on the v2 test copy (function app stopped for the run, queues cleared afterwards, nothing sent). Live was not touched.

| Suite | Passed | Failed | Notes |
|---|---|---|---|
| Registration, all buyer types (s2) | 69 | 0 | the earlier timing flake did not recur |
| Kiosk walk-through | n/a | n/a | full journey ran: pass, details, ID, selfie, terminal payment, badge printed with signed QR |
| Pass link (emailed pass) | 9 | 0 | |
| Online registration walk-through (`register.js`) | n/a | n/a | runs to the payment redirect; helper fixed for the canonical `+94` number format |
| 24 Nov UAT regression | 32 | 2 | the two failures are the script's built-in dev code `000000`, which v2 correctly refuses; the full OTP journey is covered by s2 |
| **Counter registration and gate (s9, new)** | 34 | 2 | see below |
| Verify (s7) | 28 | 3 | same three as before |
| Admin (s4) | 46 | 6 | 2 photo-preview checks, 4 weak-password form checks (the server refuses all of them with 400: minimum 14 characters) |
| Login (s1) | 86 | 4 | same four as before |
| Uploads (s3) | 82 | 0 | |
| Security (s5) | 47 | 0 | |
| Crafted API (s8) | 36 | 0 | one run failed on a random UK number that had already used its 5 codes; passed on rerun |
| UX and accessibility (s6) | 163 | 23 | older admin pages only |

**New suite `s9-counter-gate.js`.** A staff user registers a new visitor at the counter in the admin UI (NIC check, profile, photo, ID attachment, pass type and day, cash payment, success). The invoice is stored as Paid at LKR 3,000, the ID picture is stored and staff document links are signed. The gate checks cover a valid scan, a duplicate entry warning, an exit, an exit with no entry, a tampered token, an empty token, a missing gate name, no sign-in (401), a user without the permission (403), the counts and recent-scans views, the Entry / Exit Scan screen and the live Pass Verification API. Today is temporarily made an event day on the test database and put back afterwards.

**Finding: the Gate Scan screen is not in the live admin.** It works (the screen and `api/gate/*` pass every check), but it is only routed at `/admin-redesign/gate`. `/admin/gate` is "Page not found" and the live admin menu has no Gate Scan item. Gate staff can use "Pass Verification" (camera scan, no entry/exit log) until it is wired in. Not fixed yet.

## 7. Gate Scan wired into the live admin, and the 23 accessibility errors fixed (28 Nov, later)

Deployed to the **facets-v2 test copy only**. The live site (`facets-uat`) was not touched.

**Gate Scan in the live admin.** The Entry / Exit Scan screen is now routed at `/admin/gate` and has a "Gate Scan" item in the admin menu. It uses the same permission as Pass Verification (the API checks that claim), so gate staff see it with no new permission setup. The screen's right-hand panel is now called "Entry / exit log" and shows the latest 25 scans (was 10) for the chosen gate; changing the gate name reloads the counts and the log straight away.

**The 23 errors from the UX and accessibility suite (s6), all in screens that still exist:**

| Problem | Fix |
|---|---|
| No page heading on Staff register, Pass verification (event and pavilion), Team members, Create team member, Reports, Users | the page title is now a real `<h1>` (same look as before) |
| Pass-verification sub-headings skipped from h1 to h3; user dialogs used h5 | now h2 |
| Unlabeled inputs: user create form (9), team member search and create form, NIC / passport search | labels added; password show/hide buttons now say Show or Hide correctly |
| Users page: 10 unnamed "more" buttons | each is named "Actions for <person>"; search box and clear button named |
| `/admin/report` had no page of its own (not found) | opens the Visitor Detail report |
| Registration identity step: tick boxes 24 px on a phone | 40 px on a phone |
| Three "focus trap" reports on single-button pages (kiosk start, forbidden, not found) | test corrected: a page with one control is not a trap. Tab order is unchanged |
| Users page tab-scroll arrows flagged as unnamed buttons | test corrected: they are disabled and hidden from screen readers (axe passes) |

**Also fixed (from the admin suite):** the user form now refuses a password under 14 characters before sending it (same rule as the server), and the photo box on the team member form refuses a non-JPG/PNG, a file over 5 MB, or a file that is not a real picture, with a message, instead of replacing the preview.

**Results on v2 after the fixes:**

| Suite | Passed | Failed |
|---|---|---|
| UX and accessibility (s6) | 185 | 0 (was 163 / 23) |
| Counter registration and gate (s9) | 37 | 0 (was 34 / 2; now checks `/admin/gate`, the menu item and the log) |
| Admin (s4) | 54 | 0 (was 46 / 6) |
| Registration, all buyer types (s2) | 69 | 0 |
| Uploads (s3) | 82 | 0 |
| Security (s5) | 47 | 0 |
| Kiosk walk-through, pass link | pass | none |
| Verify (s7) | 28 | 3, unchanged (first-login 403, polyglot PNG re-encoded clean, one test form missing fields) |
