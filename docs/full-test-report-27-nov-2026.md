# Full browser, API, security and UX test of Facets v2: 27 Nov 2026

> Follow-up: the old public flow was removed and these findings were fixed on 28 Nov. See `fix-report-28-nov-2026.md`.

Target: `https://facets-v2.azurewebsites.net` (test copy, build of commit `79557f97`). Live was not touched.
Method: Chromium (headless, installed Chrome) plus direct HTTP calls, about 700 automated checks in 8 suites
(`tests/e2e/browser/full/`), plus a read-only static security review of the code by a separate reviewer.
Roles covered: QA engineer, security architect, UX architect, accessibility specialist.

Safety: the notification function app on v2 was stopped for the whole run and its SMS and email queues were cleared before it was restarted, so no real message went out.
OTP codes were read from the test database. Test people use `qa-*@example.test` addresses and UK Ofcom drama numbers (`+44 7700 900xxx`) or random numbers that never received a message.

Findings are marked **Confirmed** (reproduced against v2), **Code-only** (seen in the source by the reviewer, not exercised), or **Test fix** (my first test was wrong and was corrected).
Because v2 runs the same API code as live, the **Confirmed** security findings apply to live unless live has been patched since.

## 1. Fix first: security (confirmed)

| # | Severity | Finding | Evidence | Fix |
|---|---|---|---|---|
| S1 | **Critical** | **Record takeover through a look-alike phone number.** The public token is issued for a phone number. Ownership checks compare only the last 9 digits, and for a non-Sri-Lankan number the OTP is sent to an email the caller types. | A `+12` number ending in the victim's last 9 digits obtained a token that returned the visitor record **and their ID documents** (S5g, 200). | Compare the full international number. Send the code to the number itself, or tie it to a verified email held on the record. |
| S2 | **Critical** | **Anyone can look up any person's name, email, mobile and ID type by NIC/passport.** | `GET /api/public/visitors/search?searchValue=<id>` with any public token returned name, email and mobile (S4a). NICs are structured and guessable. | Return only `exists` plus a masked contact, and only for the identity in the caller's own token. Rate-limit. |
| S3 | **High** | **The old OTP flow reveals contact details and enumerates IDs.** This is the cause of the 2025 buyer report (OTP shown for an email that is not theirs). | The anonymous `otp-manager/send` echoes the full email or phone it used (S4d), works from an unrelated token (S4e), and answers differently for known and unknown IDs (V5d). The anonymous `availability-check` reveals existence and status (S4c). | Mask contact details. Return identical answers for known and unknown IDs. Let a person with a changed email use a different path. |
| S4 | **High** | **Anonymous upload of documents to any visitor.** | `POST /api/public/visitors/{id}/documents` with no token returned 201 (S5b). | Require the public token plus ownership. |
| S5 | **High** | **ID documents are publicly downloadable by URL.** Containers are created with public blob access. | A visitor document URL downloads with no credentials (S7a). Names are random GUIDs, so this is not guessable, but any leaked link is permanent. | Make containers private and serve files through an authorised endpoint or short-lived links. |
| S6 | **High** | **A staff user with only `visitor.view` can read data they should not.** | Read another user's profile (including the super admin's) 200, read a visitor's ID documents 200, attendance report 200 (P7). | Add explicit permission policies. Compare `userId` with the caller on the profile endpoints. |
| S7 | **High (code-only)** | **TLS certificate and private key committed to git** (`Documents/CRT AND PRIVATE KEY/Certificate & Private Key.txt`, commit `2b86b987`, 6 Dec 2023). | Certificate is for `exhibition.facetssrilanka.com` and **expired 1 Dec 2024**. | Remove from history. Never reuse that key when renewing. Store certificates in Key Vault. |
| S8 | **High (code-only)** | **Payment webhook has no signature or amount check.** Whoever holds the notify URL and key can mark any invoice paid. | Static review of `PaymentStatusUpdateHTTPTrigger`. | Verify OnePay's hash or re-query OnePay server to server. Compare amount and currency. |
| S9 | **High (code-only)** | Old pass QR codes (`verify-qr`, unsigned JSON) are accepted by default; the endpoint has no permission policy. Kiosk with `Provider` unset falls back to the Fake terminal. `AllowFake` is only a setting. | Static review. | Turn the legacy QR off. Fail closed when the kiosk terminal is not configured. Refuse `AllowFake` in Production. |
| S10 | Medium | **No server-side file size or pixel limit.** | A 9 MB file was accepted on the public checkout and the team photo upload. A 9000x9000 pixel image (253 KB on the wire) was decoded and stored (P9b). | Check size and pixel count before decoding. Set a request size limit. |
| S11 | Medium | **Wrong file content gives HTTP 500, not 400.** The server crashes on a file that is not really an image. | `.exe`/`.txt`/`.html` renamed `.png` returned 500 on the public checkout, team photo and visitor documents (U3, P5, P6). The checkout may leave a half-created visitor behind. | Validate the file before processing and return 400 with a message. |
| S12 | Medium | **Login hardening.** No request throttle on `/api/security/authenticate` (40 rapid attempts all processed). A username with a trailing NUL byte logs in as the real user. The two failure messages differ ("Invalid user name/email…" vs "Invalid username/email…"), which reveals whether an account exists. | V2b, V2c, V2f. Account lock-out itself works. | Add a per-IP throttle. Normalise and reject control characters. Use one identical message. |
| S13 | Medium | **No security headers.** No Content-Security-Policy, X-Content-Type-Options, X-Frame-Options, Referrer-Policy or Permissions-Policy. The `Server: Kestrel` header is sent. **Swagger UI is public.** | S1, L5c. | Add the headers. Serve Swagger only in Development. |
| S14 | Low | **Route guards missing for two admin screens.** A user without permission can open Reports and Team Member Create (the data calls are still refused). | V4. | Add route guards. |
| S15 | Low | The staff JWT header uses the XML algorithm URI (`…hmac-sha256`) rather than `HS256`; 10-hour lifetime. | V1. | Interop only; consider `HS256`. |

**Checked and held up**
- Price is calculated on the server and a client-sent amount is ignored (P1b).
- Staff-only pass categories and the Member pass cannot be bought online (P2a, P2b).
- The mobile number must be the one verified by OTP (P2c). Made-up event days are refused (P2d). NIC and email formats are enforced on the server (P3).
- Someone else's passport number cannot be registered with a different phone, even in lower case (P4a, P4b, R2b, R2e).
- A duplicate registration is refused with a clear message (R2a). Double-clicking Pay creates one invoice (R5d).
- OTP guesses lock out. Contact codes are capped at 5 per window. Account lock-out works. Password policy is 14 characters (pw check).
- Forged, unsigned, expired or edited tokens are rejected (L6a to L6f). Polyglot PNG files are re-encoded and the stored copy has no script left (U4, P5).
- Uploaded file names never reach the stored URL (U4n). Event separation held when the header was changed (P8).
- No script ran from any text field, URL, name or stored record (R3, A4e, A4f, S8a). Note that HTML in names **is accepted and stored**, so output encoding must stay.

## 2. Fix next: functional and UX defects (confirmed)

| # | Severity | Defect | Evidence |
|---|---|---|---|
| Q1 | **High** | **Admin: editing a previous-year team member on the create screen silently discards the edits and the new photo**, and says "assigned successfully". Nothing tells the user this person is already registered. The profile **Edit** path does save. | A3a to A3h. This is the live issue reported on 26 Nov. |
| Q2 | High | **PDF ID documents are offered ("JPG, PNG or PDF") but fail at Pay** with "Unsupported image type". | U3, P6. |
| Q3 | Medium | **A declined payment leaves the buyer on "Confirming your payment…" for about 62 seconds** before "Payment not completed". | R5e2. |
| Q4 | Medium | An empty (0 byte) file is accepted by the upload box and only fails later at Pay ("A selfie photo is required"). | U1, U3. |
| Q5 | Medium | Names: whitespace-only, 1 character and digits-only names are accepted, and an **empty last name shows an error but still sends the code** (an SMS or email costs money). HTML text and 500 characters pass the form; the server stores HTML names and returns a 500 for a 5,000 character name. | V6, P3. |
| Q6 | Low | The "too many codes" cap answers with a generic "Failed to generate OTP". | V5a. |
| Q7 | Low | A page refresh in the middle of registration returns to step 1 (typed details are lost). | R5b. |
| Q8 | Low | Two different people can register with one shared mobile number (allowed, may be intended). | R2c. |

## 3. Accessibility and UX (axe-core plus keyboard checks)

- **No `<main>` landmark and no single `<h1>`** on login, booking, kiosk, error pages and most admin screens.
- **Contrast** below AA: registration hint text `#9c9c9c` (2.58:1), kiosk hint `#848484` (3.52:1), the team list "Active" chip (2.3:1). The registration and kiosk hints are in the new design, so I'll fix those.
- **Kiosk start area** has nested interactive controls (serious).
- **Admin**: list markup errors on every admin screen, unlabeled inputs (9 on Users, 1 on Team pages), unnamed buttons (Users page, critical).
- **Touch targets** smaller than 40px on a phone: inputs (39px), checkboxes (16px), "Send code", "Forgot password?", "Go back home".
- **404 and Forbidden pages** are only a "GO BACK HOME" button with no explanation.
- After a failed submit the keyboard focus does not move to the first problem. Validation messages are announced to screen readers (pass).
- **Passed**: 200% zoom reflow on every screen, no sideways scrolling on phone, forced-colours and reduced-motion modes, the visitor-type cards are keyboard operable.

## 4. Buyer journeys that worked end to end

New buyers reached a pass and a correct invoice (5,000 for 2 days; complimentary for Foreign - Buyer) for: UK passport, Sri Lankan new-format NIC, Sri Lankan old-format NIC, India (+91), Australia (+61), and a "Foreign - Buyer". Mobiles were stored in international format and passes showed the buyer's name.
Back button, direct URLs to later steps and a double-click on Pay all behaved. All 15 admin screens loaded without errors, list searches handled quotes, scripts and long text, and staff NIC validation gave clear messages.

## 5. Test fixes (not product defects)

Wrong login path, missing event header, the service worker hiding requests from the route rewrite, wrong country filter ("India" matched "British Indian Ocean Territory"), the registration being created at Pay rather than at Generate, old NIC length, and toasts disappearing before capture. Each was corrected and re-run.

## 6. Not covered

Gate scanning of a valid pass on an event day, real SMS and email delivery, the real OnePay gateway (v2 uses a mock), load and performance, Safari and Firefox, and a real screen reader. The payment webhook, legacy QR and kiosk findings (S8, S9) are from code reading only.

## 7. Re-running

```
cd tests/e2e && npm i --no-save axe-core
# stop the test copy's function app first, then:
BASE=https://<test host> SQL_SERVER=... SQL_DB=... SQL_ADMIN=... SQL_PASSWORD=... \
QA_ADMIN_USER=... QA_ADMIN_PASSWORD=... node browser/full/s2-registration.js     # also s1, s3 to s8
node browser/full/report.js <out dir> > report.md
```
The harness refuses any host that is not localhost or does not contain `-v2`, `-test` or `-dev`.
