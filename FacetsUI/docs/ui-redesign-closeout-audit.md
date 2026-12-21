# UI Redesign — Closeout Audit

Dark-luxury gem-exhibition redesign of the FACETS Angular frontend. Non-destructive:
redesigned components live alongside the legacy screens and are wired into live
routes at the admin-frame migration. This audit records the end-state after
Phases 1–7.

## 1. Bootstrap class usage (remaining)

**125 of 180 `.html` files** still contain Bootstrap-style classes — **all in
unmigrated legacy components** (the redesigned `admin/`, `register/`, `pass-ops/`
folders use the token system exclusively).

| Module | files with Bootstrap classes |
|---|---|
| modules/event (legacy configs & pass) | 35 |
| modules/visitor (registration wizard, pass-ops, pavilion, verification) | 31 |
| public (registration wizard) | 15 |
| modules/user (legacy) | 13 |
| modules/team-member (legacy) | 12 |
| shared (legacy modals) | 10 |
| modules/report | 6 |
| modules/auth | 3 |

Most frequent tokens (all `.html`): `btn` (375), `row` (237), `col-sm-12` (147),
`mt-4` (120), `container` (111), `btn-primary` (99), `form-control` (89),
`col-md-6` (84), `col-lg-6` (84), `mr-2` (63), `container-fluid` (56).

**Cleanup path:** each count sits in a legacy component reachable by swapping its
route to the redesigned equivalent. Bootstrap removal happens as those routes are
migrated, not as a separate sweep.

## 2. Lazy-load status

All **6 admin feature modules are lazy-loaded** via `loadChildren`:
dashboard, event, team-member, report, visitor, user. Eager: only the root shell
(`LayoutComponent`), auth, and the public landing page. No large eager modules.

The redesigned pass-template customiser (fabric.js) additionally ships a
`loadComponent` route config (`pass-template.routes.ts`) so fabric only downloads
when that route is opened.

## 3. Production bundle

| | Raw | Transfer |
|---|---|---|
| main | 2.25 MB | 454 kB |
| styles | 103 kB | 13.7 kB |
| polyfills | 33 kB | 10.7 kB |
| **Initial total** | **2.38 MB** | **480 kB** |

Baseline at Phase 3 completion was **2.37 MB** initial → **+~10 KB**, essentially
flat. The redesigned components are currently unrouted, so they are tree-shaken
out of the production bundle until wired at migration.

## 4. Legacy routes

The old public `/visitor/register` flow has been removed; the path now redirects
to the redesigned portal at `/register`. (The admin counter flow at
`/admin/visitor/register` is a different, unchanged screen.)

## 5. `reg-btn` / `reg-input` rename scope

Global button/input primitives (currently under the registration-era `.reg-`
namespace, reused app-wide):

- `.reg-btn` — referenced in **47** files
- `.reg-input` — referenced in **29** files

A future rename to a generic `.facets-btn` / `.facets-input` would touch these
files. Deferred to post-migration cleanup to avoid diff noise mid-redesign.

## Phase summary

- **Phase 1** — tokens, dark Material theme, Tailwind, 20-component shared library.
- **Phase 3** — public registration portal (12 components).
- **Phase 4** — pass generation / verification (6 components + app-data-table).
- **Phase 6** — admin: dashboard + shell, Users & Roles (7), Reports (4), Events
  core (4), Event configs (12), Pass customiser (5).
- **Phase 7** — Visitor Management (8), Team Members (7), app-image-lightbox.

Shared-component API additions across the redesign (all backward-compatible):
app-page-header `[page-header-title]` slot, app-select `[multiple]`,
app-date-range-picker `[singleLabel]`, app-image-lightbox (`img[appLightbox]`).
