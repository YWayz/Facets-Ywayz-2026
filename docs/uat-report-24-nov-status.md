# UAT regression report (24 Nov 2026): what was fixed and how it was checked

Status of every item in the report on `/register`, the pass-verification gate and the stored data. "Checked" means it was run
against the local stack (API in Development with the mock gateway, Angular dev server); nothing here has been deployed yet.

## Before you deploy

1. **Apply the migration** `20261125100908_AddMultiDayMaximumTotal` (adds the nullable `PassCategorySettings.MultiDayMaximumTotal`;
   included in [sql/registration-migrations.sql](sql/registration-migrations.sql)). Existing rows get NULL = no limit, so nothing
   changes in pricing until the rule below is configured.
2. **Configure the price rule** in the admin portal: Event, Registration Settings, Pass Rates, edit the Visitor row:
   *Standard Rate* **3,000** and *Most a visitor pays for 2 or more days* **5,000**. That gives 1 day = LKR 3,000,
   2 days = 5,000, 3 days = 5,000. The 5,000 is the report's stated rule, taken as the specification. If the business meant
   something else, only these two numbers change.
3. The OTP SMS/email path is unchanged, so the real SMS and email settings still apply on `facets-v2`.

## Items

| Report item | Result | Where |
|---|---|---|
| **FLOW-02** price / day selection | Fixed. The visitor picks the days on the details step; the total comes from the server for exactly those days and the invoice is the same number. Multi-day cap shared across days, so a 2-day pass is 5,000, not 6,000. Checkout registers the chosen days. | `PriceQuoteService`, `EventDateLineItemHandler.CapAmounts`, `registration-details-form`, `registration-shell` |
| **M1** mobile validation | Fixed on both sides. "abcxyz", short numbers and Sri Lankan landlines are refused with a message; the SMS provider is no longer called for them (it used to be retried five times). | `ContactValidation.cs`, `contact-validation.ts`, `OTPStore`, kiosk and legacy validators |
| **M2** blank step 1, no loader | Fixed. A loading state while the pass types and countries load; a "Try again" button if they fail; a message when registration is not open. | `registration-shell` |
| **M3** mobile not tied to the country | Fixed. Sri Lanka is preselected, the dial code (+94) sits in front of the box, the number is read for the chosen country and sent in international form (+94771234567). A number with another country's code is refused. | details form, `GET lookups/countries/detailed` |
| **M4** country list not searchable | Fixed. Search box in the country list (shared `app-select` option). | `app-select` |
| **M5 / M6** field overlap, sideways scroll on a phone | Fixed (grid columns could not shrink). Checked at 390 px: no horizontal overflow on steps 1 to 3, no overlapping fields. | form and shell styles |
| **M7** "Invalid OTP" toast covers Continue, step 2 not in view | Fixed. Toasts go to the top while the wizard is open; the wrong-code message also shows under the code box; each step scrolls so the stepper is in view. | `_registration-forms.scss`, shell |
| **FLOW-04** NIC / ID overlap, silent disabled button, `000000000V` accepted | Fixed. The button is no longer silently disabled: pressing it lists what is missing. The NIC is checked structurally (9 digits + V/X or 12 digits, birth-day part 001-366 / 501-866, birth year), on the form and in the API. A Back button was added to this step. | identity step, `ContactValidation` |
| **FLOW-05** browser Back loses data | Fixed. Browser Back/Forward steps through the wizard; entries on every step (including the identity files) are kept. After the pass is issued, Back does not reopen the payment step. | shell |
| **N1** slow OTP | Partly ours. The time on our side is 12 to 38 s; most of the delay is the SMS provider. The form now says where the code goes and that it can take a minute. | details form |
| **N2** card details collected on the site, "PayHere" labels | Fixed. The card fields were never sent anywhere; they are gone. The payment step explains that card details are entered on the gateway (OnePay). No "PayHere" wording remains. | payment-method-selector |
| **N3** `a@b` accepted as email | Fixed on both sides (needs a domain with a dot and a top-level domain). | `ContactValidation`, `contact-validation.ts` |
| **N4** accessibility names, `aria-pressed` | Fixed. Every field takes its name from its label, error messages are announced, the type cards and day buttons report pressed state. | `app-field`, `app-select`, type selector |
| **NAV-01** "Register Today" goes to `/register` | Deliberate; no change. | |
| **ADM-05** stored NIC / mobile not validated | New entries are validated everywhere (public form, kiosk, admin registration and onsite update). Rows saved earlier are not changed: [sql/review-existing-contact-data.sql](sql/review-existing-contact-data.sql) lists them (read-only) for the help desk to correct. | |
| **SCOPE-01 / ADM-01** | Not reproducible; no change. | |
| **BE-06** empty or unknown ids | Already answered with 4xx (checked). | |
| **BE-07** registration window | Was not enforced. Online checkout now refuses before the start date and after the end date with a clear message (checked). | `RegistrationCheckoutService` |
| Gate (gap found while fixing the above) | The staff Pass Verification and "Scan QR" screens could not read the new signed-token QR. They now do; a genuine pass used on a day it is not valid for reports "not valid today" instead of "not found". Checked through the API with real passes; the camera scan itself was not exercised. | `visitor-pass-verification`, `VisitorPassesController` |

## Bugs found while checking (not in the report)

- Checkout could not bind the selected days (`EventDateIDs[0]=...`): the DTO lists were arrays behind `IEnumerable`. Without this fix the day selection would have failed at payment.
- My first old-format NIC check wanted 8 digits instead of 9 and would have refused real NICs such as `901234567V`; caught by the browser check and fixed on both sides.
- A failed request with no response body (offline, server down) crashed the toast service instead of showing a message.
- The admin pass-rate list did not show the new maximum, although the edit dialog did.

## Tests

- `tests/e2e/browser/uat-regression.js` (`npm run test:uat-regression`): 51 checks for the items above, desktop and a 390 px phone. All pass locally, including reading the saved visitor and invoice back from the database.
- `tests/e2e/browser/register.js` and `api-checks.js` updated for the new rules (valid NIC digits, no card form, configurable expected total). Locally `register.js` passes and `api-checks.js` passes except the two OTP lock-out and throttle checks, which cannot pass while the Development OTP bypass is on; they passed on the earlier Azure copy.
- The Angular unit-test project does not compile independently of this change (a misspelt class in `visitor-registration-pavilion.component.ts` and a type error in `app-date-range-picker.component.spec.ts`), so its specs were not run.

## Not done

- The camera scan on the gate screens, the kiosk screens (they get the server-side checks, but no dial-code or country UI), and real SMS delivery were not tested.
- Staff screens other than the pass-rate dialog are unchanged by this work.

## Staff (admin) side re-tested on facets-v2, 26 Nov

Logged in as a test staff user and walked the New Registration wizard (counter, NIC check, profile, attachments, pass, cash payment, generate pass) and Pass Generation in Chromium. The public-site fixes did not cover these old screens, and three problems were found and fixed:

| Problem | Effect | Fix |
|---|---|---|
| Staff pass step multiplied the per-day rate by the days (3 days = 9,000) | The server invoices the capped 5,000, so cash payment failed with "Invoice total does not tally with paying amount": staff could not take payment for 2 or 3 days | `visitor-registration-pass` and `visitor-pay-later` apply the same cap as the server; the pass step also shows "Total for N days" |
| Old email pattern in `rejex-pattern.ts` | Refused ordinary addresses such as `first-last@example.com` or `a.b.c@gmail.com` on every staff form that uses it | Replaced with the public-site rule (needs a dot and a top-level domain; `a@b` still rejected) |
| Staff NIC box (`verify-nic-passport`) accepted `12345`, `000000000V`, letters | Opened the profile form for an invalid NIC | Same NIC rule as the public form when "NIC" is selected |

Still open on the staff side: mobile number is not tied to the selected country there (M3), the counter pop-up on Pass Generation still uses unstyled browser controls, and Pass Generation shows "No Records" until an event date is chosen. Counters are locked per user, so a staff user needs an unlocked counter of type RegistrationAndPayment; a user created outside the admin UI needs the individual permission claims plus an event assignment (the "all" claim only works for the built-in super admin).
