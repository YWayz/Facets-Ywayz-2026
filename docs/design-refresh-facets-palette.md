# Design refresh: Facets website palette (26 Nov 2026)

The admin portal, public booking site, kiosk and gate screens moved from a black-and-gold theme to the colours of
facetssrilanka.com. The admin keeps its own typefaces and layout (Cormorant Garamond headings, Jost text, DM Mono figures);
only colour changed, plus a few key-screen details described below. Reason: dark surfaces with small grey text were hard to
read, especially for screen readers and low-vision users.

## Palette

| Role | Value | Notes |
|---|---|---|
| Page | `#f8f8f8` | same as the website |
| Surfaces / cards | `#ffffff`, tables and inputs `#f1f4f8` | |
| Text | `#1c1c1c` (primary), `#5e5e5e` (secondary) | 15.6:1 and 6.1:1 on the page |
| Accent (buttons, links) | `#3369af`, hover `#2a5894` | the website's button blue; white on it is 5.9:1 |
| Navigation (sidebar, header, kiosk and site top bars) | `#0b2a5e` / `#0f367a`, accent `#8fc0e6` | deep blue of the website hero |
| Hero band | `linear-gradient(105deg, #0a2759, #133f84 60%, #25609e)` | booking page |
| Success / warning / error | `#17623b` / `#7a5200` / `#9b1c1c` on pale tints | each above 6:1 on its tint |
| Input border | `#7f93ad` | at least 3:1 against white, so field edges are visible |

## How it is wired

* `FacetsUI/src/styles/tokens.scss` is the single source. The `--color-gold*` tokens kept their names so no component had to
  change; they now hold the brand blue. `--color-bg-*` are light surfaces. New tokens: `--color-nav-*`, `--gradient-hero`,
  `--color-control-border`.
* `angular-material-theme.scss` now uses Material's light theme with the brand blue (dialogs, menus, paginator, tabs, datepicker).
* The sidebar, top header and user panel re-scope the tokens locally to navy (`layout.component.scss`, end of file), so every
  rule that already read `--color-text-primary` etc. works unchanged on navy. The same trick is used for the public header,
  the kiosk bars and the booking hero.
* Older screens that hard-coded the previous bright blue (`#0177FB` and friends, 24 files) now use the brand blue.

## Key screens

* **Booking (`/register`)**: navy header, full-width sapphire hero with the event title, dates pill, stepper, white cards.
* **Kiosk (`/kiosk`)**: navy top bar, larger start button (88px), bold title; the flow bar is navy; form fields no longer overlap
  (inputs were `content-box`).
* **Gate verification (event and pavilion)**: the result is a large verdict panel with an icon and words as well as colour:
  green "Valid · Admit", amber "Not valid today / Wrong day" (a genuine pass on the wrong date), red "Do not admit". Button reads
  "Scan next pass". The amber state comes from the server status `NotValidToday`.

## Other defects found and fixed while testing the new look

* **QR scanner button** (gate screens): the camera button was an image loaded from a third-party website with no label, so it was
  blank without internet and unnamed for screen readers. It is now a local icon with the text "Start camera" / "Stop camera", the
  big QR icon that opens the scanner is a real button (keyboard and screen reader), and the camera and encoding selects are labelled.
* **Phones**: the admin sidebar was always 260px wide and squeezed the screens (gate staff use phones). It now starts as the icon
  rail below 900px. The visitor and pass-generation lists no longer push the page sideways (toolbar columns could not shrink; wide
  tables now scroll inside their card).
* **Kiosk and booking forms**: inputs and the country select were `content-box`, so fields overlapped neighbours (kiosk) or were
  49px wider than their column (booking on a phone). Input borders are now visible (3:1).
* Old rules that hard-coded colours without enough contrast (required-field asterisk, off-toggle label, grey icons) were darkened.

## Tests

* `tests/e2e/browser/visual-tour.js` (read-only): opens the admin screens, the booking steps, kiosk and `/forbidden`, and fails on
  horizontal overflow, failed API calls, script errors or text below WCAG AA contrast. Needs `STAFF_USER` / `STAFF_PASSWORD`.
* `tests/e2e/browser/kiosk.js` now accepts `KIOSK_MOBILE`, `KIOSK_COUNTRY`, `KIOSK_EMAIL` so it can run on a copy with real SMS/email.
* The scanner path was checked with a fake camera showing a real signed pass QR and a tampered copy (see the run notes in the
  commit message); a "Valid" result needs a pass scanned on an event day, which can only be reproduced during the event dates or
  with the event dates moved.

## Known gaps

* About 60 legacy admin screens are restyled through the shared tokens and the old-colour mapping, not redesigned one by one.
* Component budgets: several component stylesheets already exceeded Angular's 2 kB warning budget; the shell stylesheet grew by about
  1 kB. These are warnings, not errors.
* The Angular unit-test project still does not compile for unrelated, existing reasons, so no spec files were run.
