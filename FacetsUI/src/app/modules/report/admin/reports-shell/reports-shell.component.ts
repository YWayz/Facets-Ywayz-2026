import { Component, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppTabBarItem } from 'src/app/shared/components/app-tab-bar/app-tab-bar.component';

/**
 * Reports frame: page header + tab bar over a <router-outlet> that hosts the
 * three report screens as child routes (/admin/report/visitor|collection|
 * attendance). The active tab is derived from the current URL; a tab click
 * navigates. No data of its own.
 */
@Component({
  selector: 'facets-reports-shell',
  templateUrl: './reports-shell.component.html',
  styleUrls: ['./reports-shell.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class ReportsShellComponent {
  readonly tabs: AppTabBarItem[] = [
    { label: 'Visitors', value: 'visitor' },
    { label: 'Collection', value: 'collection' },
    { label: 'Attendance', value: 'attendance' },
  ];

  constructor(private router: Router, @Inject(ADMIN_BASE) public base: string) {}

  get activeTab(): string {
    const seg = this.router.url.split('?')[0].split('/').pop() ?? '';
    return this.tabs.some((t) => t.value === seg) ? seg : 'visitor';
  }

  onTabChange(value: string): void {
    this.router.navigate([this.base, 'report', value]);
  }
}
