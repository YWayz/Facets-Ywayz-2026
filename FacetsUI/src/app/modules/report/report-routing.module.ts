import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ReportCollectionComponent } from './report-collection/report-collection.component';
import { ReportVisitorListComponent } from './report-visitor-list/report-visitor-list.component';
import { AttendanceReportComponent } from './attendance-report/attendance-report/attendance-report.component';
import { authGuard } from 'src/app/core/guards/auth.guard';
import { ReportsPermissions, SuperAdminPermissions } from 'src/app/core/extensions/permission-constants';

const routes: Routes = [
  // /admin/report on its own opens the first report.
  { path: '', redirectTo: 'visitor', pathMatch: 'full' },
  {
    path: 'visitor',
    component: ReportVisitorListComponent,
    canActivate: [authGuard],
    data: { roleClaimType: [SuperAdminPermissions.all, ReportsPermissions.visitorReport] }
  },
  {
    path: 'collection',
    component: ReportCollectionComponent,
    canActivate: [authGuard],
    data: { roleClaimType: [SuperAdminPermissions.all, ReportsPermissions.collectionReport] }
  },
  {
    path: 'attendance',
    component: AttendanceReportComponent,
    canActivate: [authGuard],
    data: { roleClaimType: [SuperAdminPermissions.all, ReportsPermissions.visitorReport, ReportsPermissions.collectionReport] }
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ReportRoutingModule { }
