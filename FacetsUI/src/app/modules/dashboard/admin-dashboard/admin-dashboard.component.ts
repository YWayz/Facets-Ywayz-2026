import { Component, Inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';

interface QuickLink {
  title: string;
  subtitle: string;
  route: string;
  icon: string;
}

interface DashboardEvent {
  name: string;
  dates: string;
  registrationOpen: boolean;
  daysRemaining: number;
}

/**
 * Admin landing screen. Presentational — a container/resolver feeds the real
 * userName, stat figures and current-event data from the admin services at
 * integration; the fields below are representative placeholders for the
 * redesign preview.
 */
@Component({
  selector: 'facets-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.scss'],
  standalone: true,
  imports: [SharedModule, RouterModule],
})
export class AdminDashboardComponent {
  userName = 'Amara';

  event: DashboardEvent = {
    name: 'FACETS Sri Lanka 2026',
    dates: '25 – 26 July 2026 · BMICH, Colombo',
    registrationOpen: true,
    daysRemaining: 6,
  };

  // Built ONCE (stable reference) — see admin-shell for why a per-CD getter here
  // would freeze the app in a production build.
  readonly quickLinks: QuickLink[];

  constructor(@Inject(ADMIN_BASE) public base: string) {
    this.quickLinks = [
      { title: 'Visitor registration', subtitle: 'Register a new visitor', route: `${base}/visitor`, icon: 'person_add' },
      { title: 'Pass generation', subtitle: 'Generate & print passes', route: `${base}/visitor/pass-generation`, icon: 'qr_code_2' },
      { title: 'Reports', subtitle: 'Visitor & collection reports', route: `${base}/report`, icon: 'bar_chart' },
      { title: 'User management', subtitle: 'Users, roles & access', route: `${base}/user`, icon: 'manage_accounts' },
    ];
  }
}
