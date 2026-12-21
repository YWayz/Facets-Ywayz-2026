# Facets end-to-end tests

Automated checks for the public registration flow, payments and the security findings from the external test report
(see [docs/tester-findings-status.md](../../docs/tester-findings-status.md)). They talk to a deployed environment over
HTTP and drive a real Chrome browser. No secrets are stored here; everything comes from environment variables.

## Setup

```
cd tests/e2e
npm install            # playwright-core only; uses the installed Google Chrome
```

Node 18+ and `sqlcmd` (only needed when the OTP is read from the database) must be on the PATH.

> **Real SMS and email.** `api-checks.js`, `browser/register.js`, `browser/kiosk.js` and `browser/pass-link.js` register test
> visitors with randomly generated phone numbers and send OTP codes. On an environment whose Functions app has real SMS/email
> credentials (TextIt, Twilio, SMTP) that would text strangers. Only run them where those credentials are **not** configured
> (a local setup, or a copy with the SMS/email settings removed), or edit the scripts to use numbers and addresses you own.
> Note that `https://facets-v2.azurewebsites.net` now has the real production SMS/email settings, so do not point these at it.

## Which suite where

| Script | Creates data / sends SMS? | Where to run it |
|---|---|---|
| `npm run test:smoke` ([smoke-readonly.js](smoke-readonly.js)) | No. Read-only, never sends an OTP | Any environment, including UAT and production |
| `npm run test:api` ([api-checks.js](api-checks.js)) | Yes: test visitors, registrations, OTP codes | Test environments only, with the **mock** gateway |
| `npm run test:register` ([browser/register.js](browser/register.js)) | Yes | Test environments only, mock gateway |
| `npm run test:uat-regression` ([browser/uat-regression.js](browser/uat-regression.js)) | Yes (registers a visitor, sends OTP codes) | Test environments only. Covers the 24 Nov UAT report: pricing by days, mobile/email/NIC checks, country search, phone layout, loader, browser Back, no card form on the site |
| `npm run test:kiosk` ([browser/kiosk.js](browser/kiosk.js)) | Yes | Test environments only, kiosk open mode + mock terminal |
| `npm run test:pass-link` ([browser/pass-link.js](browser/pass-link.js)) | Yes | Test environments only, mock gateway |

A "test environment" has `PaymentGateway__Provider=Fake` and `PaymentGateway__AllowFake=true` (outside Development the
mock gateway needs that explicit opt-in), `KioskTerminal__Provider=Fake`, and `KioskSecurity__EventId` / `KioskSecurity__CounterId`
set for the kiosk. Never set `AllowFake` on a real environment: the mock callback has no signature check.

## Environment variables

Common: `BASE` (site URL, e.g. `https://facets-v2.azurewebsites.net`), `API` (same as `BASE` when the site serves the API),
`EVENT`, `VISITOR_CAT` (a public visitor pass category id), `ORGANIZER_CAT` (a staff category id that must be refused),
`COUNTRY` (Sri Lanka's id), `CORS_ORIGIN` (default `http://localhost:4200`), `HEADLESS=1` for the browser runs.

OTP (suites that register a visitor): either `OTP_CODE` (dev bypass, `000000`, only works when the API runs in Development)
or `SQL_SERVER`, `SQL_DB`, `SQL_ADMIN`, `SQL_PASSWORD` so the script reads the code from `OTPQueue`.

Kiosk (`browser/kiosk.js`): `KIOSK_MOBILE`, `KIOSK_COUNTRY`, `KIOSK_EMAIL` replace the default random Sri Lankan mobile, "Sri Lanka" and
`qa-kiosk@example.test`. On a copy with real SMS/email settings use values that cannot deliver, for example
`KIOSK_COUNTRY="United Kingdom" KIOSK_MOBILE=07700900123 KIOSK_EMAIL=qa-kiosk@example.com`.

OnePay webhook checks (`api-checks.js`): `FUNC_URL` (e.g. `https://facets-v2-func.azurewebsites.net`) and `FUNC_KEY` (a function key).

## Example (Azure test copy)

```
export BASE=https://facets-v2.azurewebsites.net API=$BASE FUNC_URL=https://facets-v2-func.azurewebsites.net
export EVENT=<event id> VISITOR_CAT=<visitor category id> ORGANIZER_CAT=<staff category id> COUNTRY=<Sri Lanka id>
export SQL_SERVER=<server>.database.windows.net SQL_DB=<db> SQL_ADMIN=<user> SQL_PASSWORD=<password> FUNC_KEY=<function key>
export HEADLESS=1
npm run test:api && npm run test:register && npm run test:kiosk && npm run test:pass-link
```

Smoke test against UAT (safe):

```
BASE=https://facets-uat.azurewebsites.net FUNC_URL=https://facets-uat-func-cp.azurewebsites.net \
EVENT=<event id> VISITOR_CAT=<id> ORGANIZER_CAT=<id> npm run test:smoke
```

Screenshots are written to `browser/shots/` (git-ignored). Exit code is non-zero when any check fails.
