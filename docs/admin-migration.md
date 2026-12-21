# Admin portal: migration to the new design

The redesign replaced the global theme (dark Angular Material theme + design tokens) and removed Bootstrap. The ~68 admin
screens that were not rebuilt yet were written for a light Material theme + Bootstrap, so they showed pale text on white
panels and lost their grid (see the 24 Nov admin UI report, ADM-02/03/04/08/09/12). The migration is done **screen by
screen, changing templates and styles only, never the component logic or the services**, so fields, data and
behaviour stay the same.

## How it works

| Piece | What it does |
|---|---|
| `core/layout` (`LayoutComponent`) | Admin shell: event switcher, permission-filtered menu, profile/logout (logic unchanged), skinned with the design tokens |
| `.legacy-admin` scope | Compatibility layer for screens not migrated yet: restores Bootstrap (generated, scoped copy: `src/styles/legacy-bootstrap.css`), the original light Material colours and the Lexend font, **only inside the admin content area and dialogs**. Source: `src/styles/_legacy-admin.scss`, generator: `scripts/build-legacy-bootstrap.js` |
| route `data: { design: 'new' }` | Marks a migrated screen: the layout drops `.legacy-admin` for it and gives it the dark canvas |
| `src/styles/_admin-ui.scss` | Shared styles for migrated screens (`.adm`, `.adm__toolbar`, `.adm__table`, `.adm__btn`, `.adm__status`, ...) |

## Status

Migrated to the new design: login, dashboard (now with the user's permitted shortcuts, current event and registered-visitor count),
Visitors Management list, Pass Generation list, and the shell (sidebar, event switcher, user panel).
Everything else (events, teams, users, reports, the staff registration wizard, visitor/pass profile pages, pass print,
pass verification, settings) runs inside the compatibility layer and looks and behaves as before.

## Migrating the next screen

1. Rewrite the component's `.html`/`.scss` with the `adm-*` classes and tokens (`var(--color-*)`); keep every binding, handler, field and column.
2. Do not use Bootstrap classes (`row`, `col-*`, `btn`, `form-control`, ...) or the old global status classes (`s-active`, ...).
3. Add `design: 'new'` to the route's `data`.
4. Compare against the old build (below) and fix any difference.
5. When the last screen is migrated, delete `_legacy-admin.scss`, `legacy-bootstrap.css`, the generator, the `legacy-admin` class in the layout and the overlay toggle.

## Checking that nothing was lost

Run the old front end (`git archive origin/master FacetsUI`, install, `ng serve` on port 4200) and the new one against the same API
and database, drive the same screens and actions in a browser (page load: visible text, buttons, fields, columns, API calls;
interactions: search, reset, filters, paging, opening a record) and diff the recorded results. The first round compared
23 screens and 15 interactions: no text, field, column, API call or behaviour was lost; the differences are the intended ones
(shorter search placeholder, status pill colours, the dashboard additions, a persistent error banner on the pass print step).

## Still open

* ADM-05: stored NIC/mobile data is not validated or normalised (needs a decision on the accepted formats, then server-side validation and a data clean-up).
* ADM-01: pass generation could not be made to fail with test data; the print step now shows its error on screen instead of only in a short toast. The
  "Generate Pass" button needs the `passGeneration.visitor.generate` permission (the Super Admin role does not hold it).
* The dashboard has no "passes generated today" or payments figure (no endpoint exists for them yet).
