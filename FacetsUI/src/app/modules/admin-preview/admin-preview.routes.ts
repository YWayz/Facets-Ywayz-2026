import { Routes } from '@angular/router';
import { ADMIN_BASE } from '../admin-shell/admin-base.token';
import { AdminShellComponent } from '../admin-shell/admin-shell.component';

import { AdminDashboardComponent } from '../dashboard/admin-dashboard/admin-dashboard.component';

// Users & Roles
import { AdminUserListComponent } from '../user/admin/user-list/user-list.component';
import { AdminUserCreateComponent } from '../user/admin/user-create/user-create.component';
import { AdminUserEditComponent } from '../user/admin/user-edit/user-edit.component';
import { AdminRoleListComponent } from '../user/admin/role-list/role-list.component';
import { AdminRoleCreateComponent } from '../user/admin/role-create/role-create.component';
import { AdminRoleViewComponent } from '../user/admin/role-view/role-view.component';
import { AdminRoleEditComponent } from '../user/admin/role-edit/role-edit.component';

// Reports
import { ReportsShellComponent } from '../report/admin/reports-shell/reports-shell.component';
import { VisitorListReportComponent } from '../report/admin/visitor-list-report/visitor-list-report.component';
import { CollectionReportComponent } from '../report/admin/collection-report/collection-report.component';
import { AttendanceReportComponent } from '../report/admin/attendance-report/attendance-report.component';

// Events core
import { AdminEventListComponent } from '../event/admin/event-list/event-list.component';
import { AdminEventCreateComponent } from '../event/admin/event-create/event-create.component';
import { AdminEventEditComponent } from '../event/admin/event-edit/event-edit.component';
import { AdminEventViewComponent } from '../event/admin/event-view/event-view.component';

// Event settings
import { RegistrationSettingsShellComponent } from '../event/admin/settings/registration-settings-shell/registration-settings-shell.component';
import { PassCategoryListComponent } from '../event/admin/settings/pass-category-list/pass-category-list.component';
import { PassRateListComponent } from '../event/admin/settings/pass-rate-list/pass-rate-list.component';
import { CounterListComponent } from '../event/admin/settings/counter-list/counter-list.component';
import { PavilionListComponent } from '../event/admin/settings/pavilion-list/pavilion-list.component';
import { PaymentSettingsComponent } from '../event/admin/settings/payment-settings/payment-settings.component';

// Pass customiser (chrome)
import { AdminVisitorPassTemplateComponent } from '../event/admin/pass-template/visitor-pass-template/visitor-pass-template.component';
import { AdminMemberPassTemplateComponent } from '../event/admin/pass-template/member-pass-template/member-pass-template.component';

// Visitor management
import { AdminVisitorManageComponent } from '../visitor/admin/visitor-manage/visitor-manage.component';
import { AdminVisitorViewComponent } from '../visitor/admin/visitor-view/visitor-view.component';

// Gate control (Checkpoint C) — real backend-calling screen
import { GateScanComponent } from '../visitor/pass-ops/gate-scan/gate-scan.component';

// Team members
import { AdminTeamMemberViewComponent } from '../team-member/admin/team-member-view/team-member-view.component';
import { AdminTeamMemberCreateComponent } from '../team-member/admin/team-member-create/team-member-create.component';
import { AdminTeamMemberProfileComponent } from '../team-member/admin/team-member-profile/team-member-profile.component';
import { AdminTeamMemberPassGenerationComponent } from '../team-member/admin/team-member-pass-generation/team-member-pass-generation.component';

/**
 * Parallel live preview of the redesigned admin (Phases 6–7). Mounts
 * facets-admin-shell + every redesigned screen at /admin-redesign, entirely
 * separate from the live /admin (LayoutComponent + legacy modules). The
 * ADMIN_BASE override rebases all in-component navigation into this tree, so
 * the whole thing is clickable end-to-end. Presentational only — sample data,
 * no backend calls (works even without a session), no writes.
 */
export const ADMIN_PREVIEW_ROUTES: Routes = [
  {
    path: '',
    component: AdminShellComponent,
    providers: [{ provide: ADMIN_BASE, useValue: '/admin-redesign' }],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: AdminDashboardComponent },

      // Users & Roles
      { path: 'user', component: AdminUserListComponent },
      { path: 'user/create', component: AdminUserCreateComponent },
      { path: 'user/:id/edit', component: AdminUserEditComponent },
      { path: 'role', component: AdminRoleListComponent },
      { path: 'role/create', component: AdminRoleCreateComponent },
      { path: 'role/:id', component: AdminRoleViewComponent },
      { path: 'role/:id/edit', component: AdminRoleEditComponent },

      // Reports
      {
        path: 'report',
        component: ReportsShellComponent,
        children: [
          { path: '', redirectTo: 'visitor', pathMatch: 'full' },
          { path: 'visitor', component: VisitorListReportComponent },
          { path: 'collection', component: CollectionReportComponent },
          { path: 'attendance', component: AttendanceReportComponent },
        ],
      },

      // Events core (literal paths declared before :id)
      { path: 'event', component: AdminEventListComponent },
      { path: 'event/create', component: AdminEventCreateComponent },
      { path: 'event/configuration/event-pass/visitor', component: AdminVisitorPassTemplateComponent },
      { path: 'event/configuration/event-pass/member', component: AdminMemberPassTemplateComponent },
      { path: 'event/:id/configuration/event-pass', component: AdminVisitorPassTemplateComponent },
      {
        path: 'event/:id/settings',
        component: RegistrationSettingsShellComponent,
        children: [
          { path: '', redirectTo: 'pass-categories', pathMatch: 'full' },
          { path: 'pass-categories', component: PassCategoryListComponent },
          { path: 'pass-rates', component: PassRateListComponent },
          { path: 'counters', component: CounterListComponent },
          { path: 'pavilions', component: PavilionListComponent },
          { path: 'payment', component: PaymentSettingsComponent },
        ],
      },
      { path: 'event/:id/edit', component: AdminEventEditComponent },
      { path: 'event/:id', component: AdminEventViewComponent },

      // Visitor management
      { path: 'visitor', redirectTo: 'visitor/visitor-management', pathMatch: 'full' },
      { path: 'visitor/visitor-management', component: AdminVisitorManageComponent },
      {
        path: 'visitor/visitor-management/:visitorId/registrations/:registrationId',
        component: AdminVisitorViewComponent,
      },
      // Sidebar nav items not part of the redesign — keep them clickable.
      { path: 'visitor/pass-generation', redirectTo: 'visitor/visitor-management', pathMatch: 'full' },
      { path: 'visitor/pass-verification', redirectTo: 'visitor/visitor-management', pathMatch: 'full' },

      // Gate entry/exit scan (Checkpoint C). Unlike the rest of this preview tree,
      // this screen calls real services (api/gate/*) via the JWT bearer, so it needs
      // an authenticated session.
      { path: 'gate', component: GateScanComponent },

      // Team members
      { path: 'team-member', component: AdminTeamMemberViewComponent },
      { path: 'team-member/create', component: AdminTeamMemberCreateComponent },
      { path: 'team-member/pass-generation/print/:teamMemberId', component: AdminTeamMemberPassGenerationComponent },
      { path: 'team-member/:id', component: AdminTeamMemberProfileComponent },
    ],
  },
];
