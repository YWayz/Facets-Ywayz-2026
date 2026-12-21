import { Component, Inject } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSidebarNavItem } from 'src/app/shared/components/app-sidebar/app-sidebar.component';
import { appConstant } from 'src/app/core/extensions/app-constants';
import { ADMIN_BASE } from './admin-base.token';

interface SwitcherEvent {
  id: string;
  name: string;
}

/**
 * Redesigned admin frame: app-shell composing app-topbar (top row) + app-sidebar
 * (col 1) around a <router-outlet> main area — the redesigned replacement for
 * core/layout/LayoutComponent (built non-destructively; the legacy layout still
 * hosts the live /admin routes until the admin redesign is wired in).
 *
 * Event switcher: app-topbar owns no event list (it only displays currentEvent),
 * so the shell owns the switcher panel + the change logic, mirroring the legacy
 * LayoutComponent.changeEvent — write localStorage[SelectedEventId] then
 * navigate to /admin so the whole admin context reloads for the new event. The
 * `events` list comes from LookupsService.getActiveAssignedEvents() (active +
 * assigned only) at integration; `selectedEventId` seeds from localStorage.
 */
@Component({
  selector: 'facets-admin-shell',
  templateUrl: './admin-shell.component.html',
  styleUrls: ['./admin-shell.component.scss'],
  standalone: true,
  imports: [SharedModule, RouterModule],
})
export class AdminShellComponent {
  userName = 'admin';
  userRole = 'Super Admin';
  notificationCount = 3;

  // Container feeds these from LookupsService + localStorage at integration.
  events: SwitcherEvent[] = [
    { id: 'e1', name: 'FACETS Sri Lanka 2026' },
    { id: 'e2', name: 'FACETS Colombo Preview 2026' },
  ];
  selectedEventId = 'e1';
  switcherOpen = false;

  // Built ONCE in the constructor (stable reference). A getter returning a new
  // array every change-detection cycle, bound to app-sidebar's routerLinkActive
  // links, prevents CD from stabilising and freezes the main thread in a prod
  // build (dev would surface it as NG0100).
  readonly navItems: AppSidebarNavItem[];

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {
    this.navItems = [
      { label: 'Dashboard', icon: 'dashboard', route: `${base}/dashboard` },
      { label: 'Events', icon: 'event', route: `${base}/event`, sectionLabel: 'Manage' },
      { label: 'Visitors', icon: 'group', route: `${base}/visitor` },
      { label: 'Team Members', icon: 'badge', route: `${base}/team-member` },
      { label: 'Pass Generation', icon: 'qr_code_2', route: `${base}/visitor/pass-generation`, sectionLabel: 'Operations' },
      { label: 'Pass Verification', icon: 'verified_user', route: `${base}/visitor/pass-verification` },
      { label: 'Gate Scan', icon: 'qr_code_scanner', route: `${base}/gate` },
      { label: 'Reports', icon: 'bar_chart', route: `${base}/report`, sectionLabel: 'Insights' },
      { label: 'User Management', icon: 'manage_accounts', route: `${base}/user`, sectionLabel: 'System' },
    ];
  }

  get currentEvent(): string {
    return this.events.find((e) => e.id === this.selectedEventId)?.name ?? 'No active exhibition';
  }

  toggleSwitcher(): void {
    this.switcherOpen = !this.switcherOpen;
  }

  changeEvent(event: SwitcherEvent): void {
    this.selectedEventId = event.id;
    this.switcherOpen = false;
    // Real mechanism (mirrors LayoutComponent.changeEvent): persist the choice,
    // then reload the admin context for the newly-selected event.
    localStorage.setItem(appConstant.selectedEventId, event.id);
    this.router.navigate([this.base]);
  }
}
