import { InjectionToken } from '@angular/core';

/**
 * Base path the redesigned admin components navigate under.
 *
 * Defaults to the real admin tree (`/admin`). The parallel live-preview route
 * (admin-preview.routes.ts) overrides it to `/admin-redesign` via a route-level
 * provider, so the very same standalone components resolve their navigation
 * within whichever tree they are mounted in — without hard-coding either path.
 */
export const ADMIN_BASE = new InjectionToken<string>('ADMIN_BASE', {
  providedIn: 'root',
  factory: () => '/admin',
});
