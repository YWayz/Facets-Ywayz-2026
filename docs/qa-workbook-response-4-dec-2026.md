# Response to the 2 Dec QA workbook (Facets_V2_QA_With_Screenshots.xlsx)

All 19 tracked findings (MT-001 to MT-017, BUG-001, BUG-002) were reproduced on the **facets-v2 test copy** where possible, fixed, and checked again.
Retest suite: `tests/e2e/browser/full/s10-qa-retest.js`, **27 checks passed, 0 failed** (last run on v2, 5 Dec 2026). Nothing was changed on the live site.

| Finding | Reproduced? | What it was | What was done | Retest |
|---|---|---|---|---|
| **MT-001** Team pass preview HTTP 500 | Yes (2 of 14 team members) | The member's photo address pointed at another storage account (the test copy holds data copied from live). Downloading it threw an error nobody caught, so the API answered 500. | The download no longer throws. The pass is drawn with the placeholder photo. The team and visitor pass pages show the reason and keep **Print off** until a pass has loaded. | 14 of 14 previews answer 200 |
| **MT-002** Visitor pass generation unavailable | Yes | By design **Generate Pass only appears when the selected event day is today** (the event is 5-7 Jan). The visitor page button "Go to pass generation" only returned to the list. | The list explains "Passes can only be generated on the day of the event". The button now says "Back to the pass list". | Passes |
| **MT-003** Next page gives a blank screen | **No** (Chrome and Safari engine, 8 window sizes, normal and Retina) | Could not be made to happen. | A check was added. Needs the tester's browser, version and a screen recording. | Passes |
| **MT-004** Preview fails on records with photos | Yes | Same cause as MT-001. | Fixed with MT-001. | Passes |
| **MT-005** Category dropdown hides the page | **No** | As MT-003. | Check added. | Passes |
| **MT-006** Event settings menu hides the page | **No** | As MT-003. | Check added. | Passes |
| **MT-007** Expanded sidebar clips the menu | Yes | The menu list was sized to the full window height but starts below the header, so its bottom (and the space meant to clear the account footer) was off screen. | The list now fills only the space under the header, with room for the footer. It also no longer scrolls sideways. | Passes |
| **MT-008** Gate Scan camera does not start | Yes | The camera component's invisible drawing area was taller than its box and sat on top of the **Start camera** button, so the click never reached it. | The drawing area no longer takes clicks, and the button sits above it. | Camera starts (test with a fake camera) |
| **MT-009** Account menu hides the page | **No** | As MT-003. | Check added. | Passes |
| **MT-010** Collapsed sidebar | Yes (partly) | Icon-only links had no name for screen readers or hover. | Every icon link has a name and a hover title. | Passes |
| **MT-011** Member category visible publicly | n/a | By design: anyone can pick it, and the server only issues it to people on the association's membership list. | The new early identity check now refuses a non-member at the Identity step. | Requirement question left open |
| **MT-012** Selected dates hard to see | Yes | Selected and unselected days were almost the same colour. | Selected days are solid blue with a tick. Unselected stay plain. | Passes |
| **MT-013** Duplicate ID found late | Yes | The ID was only checked when the visitor pressed Pay. | A new server check runs at the end of the Identity step, with the same rules as checkout. The message appears there, before payment. | Passes |
| **MT-014** Identity buttons touch, look enabled | Yes | No gap, and the main button looked active when the form was incomplete. | 12 px gap. **Generate My Pass** is off until everything is filled in, and a line says what is missing. | Passes |
| **MT-015** OnePay pending | n/a | Not a defect: the test copy uses a stand-in gateway. | None. Real OnePay is a release prerequisite. | n/a |
| **MT-016** Kiosk field sizes | Yes | The country dropdown was shorter and used smaller lettering than the boxes beside it. | Same height (56 px) and lettering (16 px). The kiosk has no Back button **on purpose** (forward-only terminal). | Passes |
| **MT-017** Kiosk multi-day pass | n/a | By design the kiosk sells the single-day pass (LKR 3,000). | None. Whether the kiosk should sell multi-day passes is a requirement decision. | Left open |
| **BUG-001** Banner says to proceed to identity | Yes | The text told the visitor to go to a step they had already completed. | New wording: "...Press Continue to receive your QR pass." | Checked in the deployed build |
| **BUG-002** Continue looks enabled | Yes | Continue was active while the form was invalid, unlike Send code. | Continue is off until the details are complete, with a line saying what is missing. Same for every buyer type. | Passes (all 3 types) |

## Also changed

- The content-security policy now allows the camera scanner's WebAssembly, so the scanner keeps working when the policy is switched from report-only to enforced.
- Retest tests were changed where behaviour changed on purpose (buttons now disabled instead of showing errors on press).

## Still open (decisions for the product owner)

1. **MT-002** Should passes be generated before the event day? (A test copy could have an event day set to today; live must not.)
2. **MT-017** Should the kiosk sell multi-day passes?
3. **MT-011** Should the member pass be visible on the public form?
4. **MT-003, 005, 006, 009** need the tester's browser, version and a screen recording. They could not be reproduced here.
