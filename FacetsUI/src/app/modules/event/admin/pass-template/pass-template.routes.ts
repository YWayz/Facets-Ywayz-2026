import { Routes } from '@angular/router';

/**
 * Lazy route config for the redesigned pass-template customiser.
 *
 * The legacy route (event-routing.module.ts) mounts PassTemplateComponent
 * directly, so fabric.js bundles into the whole EventModule chunk. Here each
 * screen is loaded with loadComponent, so its chunk — and, once the existing
 * fabric editor/service is wired into visitor/member-pass-template, fabric.js
 * itself (the heaviest dependency in the app) — only downloads when the
 * customiser is actually opened.
 *
 * Wire under the redesigned admin frame at migration:
 *   {
 *     path: ':id/configuration/event-pass',
 *     loadChildren: () =>
 *       import('./modules/event/admin/pass-template/pass-template.routes')
 *         .then(m => m.PASS_TEMPLATE_ROUTES),
 *   }
 */
export const PASS_TEMPLATE_ROUTES: Routes = [
  { path: '', redirectTo: 'visitor', pathMatch: 'full' },
  {
    path: 'visitor',
    loadComponent: () =>
      import('./visitor-pass-template/visitor-pass-template.component').then(
        (m) => m.AdminVisitorPassTemplateComponent
      ),
  },
  {
    path: 'member',
    loadComponent: () =>
      import('./member-pass-template/member-pass-template.component').then(
        (m) => m.AdminMemberPassTemplateComponent
      ),
  },
];
