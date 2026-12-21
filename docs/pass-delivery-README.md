# Pass delivery: QR code, email and counter badge — what to do before go-live

Every pass QR in FACETS is now the **signed pass token** (a JWT). That is the only thing the gate
(`POST /gate/scan`) accepts. This file lists what changed and what must be done to use it.

## What changed

| Path | QR on the pass / in the email |
|---|---|
| Online registration | Signed token. Email has the QR as a PNG attachment plus one "View or download your pass" link. |
| Kiosk | Signed token printed on a landscape CR80 badge (85.6 × 54 mm, 40 mm QR). The email is also sent if the visitor entered an email address. |
| Counter / admin | Badge now prints the signed token (it printed the old plain-JSON QR before, which the gate rejects). The email, if the visitor has an email address, carries the same token. |

- There is **no plain-JSON fallback** any more. If a token cannot be issued, no pass email is sent and an error is logged.
- The QR is a PNG attachment (`facets-pass-qr.png`), not SVG, because Gmail, Outlook and iOS Mail do not preview SVG.
- The PDF is not attached: the email queue rejects messages over 64 KB and the PDF is built after the payment is saved. The email links to `{PublicSite__BaseUrl}/registration/pass?t=<signed pass token>`, a public page with the pass and a "Download pass PDF" button.
- That link works on any device with no login, because the signed pass token in it is the credential (`POST /api/public/pass-links/view` and `/pdf`, anonymous). The token is the same secret as the QR in the same email; it expires after the last event day, can be revoked, and a bad/expired/revoked token gets one generic "can't be opened" page. The old links (`/registration/payment-success?invoiceId=…` and `/api/public/registrations/{id}/pass.pdf`) only worked on the device and login that made the registration, so they were dead for anyone opening the email on a phone.
- A visitor who registers part-way through a multi-day event is registered for the remaining days only (past days are skipped, and the invoice covers only those days).
- A mail or queue failure can no longer abort a payment (the email handler runs before the save and now catches errors).

## 1. Settings to add (required)

The registration-complete email is built in **two hosts**: the API, and the Azure Functions app
(the OnePay payment webhook runs there). Both need the same values.

| Setting | API (`Facets.Api`) | Functions app (`Facets.FunctionApp.CP`) |
|---|---|---|
| `PublicSite__BaseUrl` | `https://facetssrilanka.com` | `https://facetssrilanka.com` |
| `PassTokenConfig__SigningKey` | already set | **add — must be identical to the API's** |
| `PassTokenConfig__Issuer` | `facets` (appsettings) | **add — `facets`** |
| `PassTokenConfig__Audience` | `facets-pass` (appsettings) | **add — `facets-pass`** |

Notes:
- Use `__` (double underscore) for environment variables and Azure app settings; in `appsettings.json` it is nested JSON (`"PublicSite": { "BaseUrl": "…" }`).
- `PublicSite__BaseUrl` must be the address of the **front-end site** (the Angular app), not the API.
- If `PublicSite__BaseUrl` is empty, the email is still sent but **without the pass link**. It never links to an internal hostname.
- If the Functions app lacks the signing key, legacy OnePay payments still complete, but their email has **no QR** and an error is logged ("Could not issue a signed pass token").
- Never commit the signing key. Use environment variables / user-secrets.

## 2. Deploy

1. Set the app settings above on the API and the Functions app, then deploy both. No database migration is needed.
2. Deploy the front end (the counter pass screen changed).

## 3. Test before the event (use a real mailbox)

Register once through each path with an email address you can read, then check:

1. **Online (free and paid):** email arrives with `facets-pass-qr.png` and the pass button. Open the button **on a phone that did not register** (no login): it must show the pass, and "Download pass PDF" must download a PDF.
2. **Kiosk:** badge prints; scan it at Gate Scan.
3. **Counter / admin:** register a visitor at a counter, open Pass Generation, print the badge, scan it at Gate Scan.
4. For every QR above, open **Admin > Gate Scan** and confirm it shows the visitor's photo and "valid". Also scan the QR from the PNG on a phone screen.

## 4. Known gaps and things to watch

- **Kiosk badge (checked in software, not on paper).** The print layout is one landscape CR80 page (verified: 1 page, 85.6 × 54 mm, QR 40 mm ≈ 0.4 mm per square) and the QR decodes from a render at 150–600 dpi. The real card printer and handheld scanner are still untested; set the printer's paper size to CR80 and print one.
- **The SMTP step is untested.** Locally the API queues the email correctly (recipient, QR attachment, link, receipt) and the QR in the attachment equals the registration's token, but delivery by the Functions app needs `Smtp_From` / `Smtp_Password` and was not run.
- **Counter badge print size is untested.** The token QR is denser (85–101 squares per side) than the old JSON QR. The hidden QR is now rendered at 320 px, but whether the badge template scales it correctly must be checked on paper. Make sure it prints at least about 3.5 cm square, then scan it with the real handheld scanner.
- **Old verify screens cannot read tokens.** The legacy admin verify screens (`visitor-pass-verification`, `visitor-pass-qr-scan`) parse the QR as JSON. Use **Gate Scan**. This was already true for online and kiosk passes and now also applies to counter badges.
- **Kiosk and counter emails.** They are sent when the visitor typed an email address. If you do not want that, skip the email in `VisitorRegistrationCompleteMessageSendingEventHandler` for those channels.
- **No QR on SMS.** SMS is unchanged and has no link. Add the pass link to the SMS if SMS-only visitors need it.
- **Email logo** still points at the UAT storage account (`facetsuatstrcacc`) in `VisitorRegistrationSuccessEmailTemplate.html`.
- **PDF layout** has not been reviewed visually in this change.
- **Rotate credentials.** `Facets.FunctionApp.CP/local.settings.json` (git-ignored) contains a commented-out storage account key; rotate it, along with the other credentials listed in the handover document.

## Where the code is

- Email handler: `Facets.Core/Payments/EventHandlers/VisitorRegistrationCompleteMessageSendingEventHandler.cs`
- QR to PNG: `Facets.Core/Passes/Services/QrPngRenderer.cs`
- Email builder and template: `Facets.Core/Common/EmailBuilder.cs`, `Facets.Core/EmailTemplates/VisitorRegistrationSuccessEmailTemplate.html`
- Public site setting: `Facets.Core/Common/PublicSiteConfig.cs`
- Counter token endpoint: `GET /api/visitor-passes/pass-token/by-schedule/{attendanceScheduleId}`
- Counter pass screen: `FacetsUI/src/app/modules/visitor/visitor-pass/visitor-pass-generation/`
