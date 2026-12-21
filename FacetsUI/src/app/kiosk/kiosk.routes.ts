import { Routes } from '@angular/router';

/**
 * Checkpoint B2 — self-registration KIOSK routes.
 *
 * Standalone, lazy-loaded, and deliberately NOT nested under the admin
 * LayoutComponent: the kiosk is its own full-screen appliance shell. Additive —
 * registered at /kiosk in app-routing.module.ts.
 */
export const KIOSK_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./kiosk-shell/kiosk-shell.component').then((m) => m.KioskShellComponent),
  },
  {
    // Camera set-up for the technician fitting a kiosk (staff open this address on the kiosk). Visitors never reach it.
    path: 'camera',
    loadComponent: () =>
      import('./components/kiosk-camera-setup/kiosk-camera-setup.component').then((m) => m.KioskCameraSetupComponent),
  },
];
