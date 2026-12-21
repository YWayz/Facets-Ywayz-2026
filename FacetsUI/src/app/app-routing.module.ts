import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LayoutComponent } from './core/layout/layout/layout.component';
import { LoginComponent } from './modules/auth/login/login.component';
import { authGuard } from './core/guards/auth.guard';
import { AccessDeniedComponent } from './shared/components/access-denied/access-denied.component';
import { PageNotFoundComponent } from './shared/components/page-not-found/page-not-found.component';
import { ResetPasswordLinkComponent } from './modules/auth/reset-password-link/reset-password-link.component';
import { ResetPasswordComponent } from './modules/auth/reset-password/reset-password.component';
import { LandingPageComponent } from './public/landing-page/landing-page.component';
import { PassGenerationPermissions, SuperAdminPermissions } from './core/extensions/permission-constants';

const routes: Routes = [
  {
    path: 'admin',
    component: LayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: "full",
      },
      {
        path: 'dashboard',
        loadChildren: () => import('./modules/dashboard/dashboard.module').then(t => t.DashboardModule)
      },
      {
        path: 'event',
        loadChildren: () => import('./modules/event/event.module').then(t => t.EventModule)
      },
      {
        path: 'team-member',
        loadChildren: () => import('./modules/team-member/team-member.module').then(t => t.TeamMemberModule)
      },
      {
        path: 'report',
        loadChildren: () => import('./modules/report/report.module').then(t => t.ReportModule)
      },
      {
        path: 'visitor',
        loadChildren: () => import('./modules/visitor/visitor.module').then(t => t.VisitorModule)
      },
      {
        path: 'user-management',
        loadChildren: () => import('./modules/user/user.module').then(t => t.UserModule)
      },
      {
        // Gate entry/exit scan with the entry log. Same permission as Pass Verification (the API uses that claim).
        path: 'gate',
        canActivate: [authGuard],
        data: { roleClaimType: [SuperAdminPermissions.all, PassGenerationPermissions.verification] },
        loadComponent: () => import('./modules/visitor/pass-ops/gate-scan/gate-scan.component').then(m => m.GateScanComponent)
      },
    ]
  },
  {
    // Parallel live preview of the redesigned admin (Phases 6–7). Non-destructive:
    // separate from the live /admin (LayoutComponent + legacy modules). Sample
    // data only, no backend calls — viewable standalone for stakeholder review
    // until the redesign is wired to real services and swapped onto /admin.
    path: 'admin-redesign',
    loadChildren: () => import('./modules/admin-preview/admin-preview.routes').then(m => m.ADMIN_PREVIEW_ROUTES)
  },
  {
    path: 'login',
    component: LoginComponent,
  },
  {
    path: 'resetpassword',
    component: ResetPasswordComponent,
  },
  {
    path: 'reset-password-link',
    component: ResetPasswordLinkComponent,
  },
  {
    path: '',
    component: LandingPageComponent
  },
  {
    // Old public registration URL: send bookmarks to the registration wizard.
    path: 'visitor/register',
    redirectTo: 'register',
    pathMatch: 'full'
  },
  {
    // Public registration wizard. Lazy.
    path: 'register',
    loadComponent: () => import('./public/register/registration-shell/registration-shell.component').then(m => m.RegistrationShellComponent)
  },
  {
    // Payment-gateway return page for the redesigned flow (A4). Polls payment
    // status, then shows the pass. Lazy.
    path: 'registration/payment-success',
    loadComponent: () => import('./public/register/payment-success/payment-success.component').then(m => m.PaymentSuccessComponent)
  },
  {
    // Opens a pass from the confirmation-email link (?t=<signed pass token>); no login needed. Lazy.
    path: 'registration/pass',
    loadComponent: () => import('./public/register/pass-link/pass-link.component').then(m => m.PassLinkComponent)
  },
  {
    // Self-registration KIOSK. Standalone full-screen appliance shell,
    // lazy-loaded, NOT under the admin LayoutComponent.
    path: 'kiosk',
    loadChildren: () => import('./kiosk/kiosk.routes').then(m => m.KIOSK_ROUTES)
  },
  {
    path: 'forbidden',
    component: AccessDeniedComponent,
  },
  {
    path: '**',
    component: PageNotFoundComponent,
  }
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { bindToComponentInputs: true })],
  exports: [RouterModule]
})
export class AppRoutingModule { }
