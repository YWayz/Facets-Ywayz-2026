import { Component, Inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppTabBarItem } from 'src/app/shared/components/app-tab-bar/app-tab-bar.component';
import { SAMPLE_EVENT_NAME } from '../settings-admin.data';

/**
 * Event settings frame. The legacy registration-settings is a single component
 * with an internal mat-tab-group; the redesign normalises it to app-tab-bar +
 * router-outlet (consistent with reports-shell). The Pass Templates tab links to
 * the Batch 5 route rather than rendering content here.
 */
@Component({
  selector: 'facets-registration-settings-shell',
  templateUrl: './registration-settings-shell.component.html',
  styleUrls: ['./registration-settings-shell.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class RegistrationSettingsShellComponent {
  eventName = SAMPLE_EVENT_NAME;

  readonly tabs: AppTabBarItem[] = [
    { label: 'Pass Categories', value: 'pass-categories' },
    { label: 'Pass Rates', value: 'pass-rates' },
    { label: 'Counters', value: 'counters' },
    { label: 'Pavilions', value: 'pavilions' },
    { label: 'Payment Settings', value: 'payment' },
    { label: 'Pass Templates', value: 'pass-templates' },
  ];

  constructor(private router: Router, private route: ActivatedRoute, @Inject(ADMIN_BASE) public base: string) {}

  get eventId(): string {
    return this.route.snapshot.paramMap.get('id') ?? '';
  }

  get activeTab(): string {
    const seg = this.router.url.split('?')[0].split('/').pop() ?? '';
    return this.tabs.some((t) => t.value === seg) ? seg : 'pass-categories';
  }

  onTabChange(value: string): void {
    if (value === 'pass-templates') {
      // Batch 5 — the pass-template customiser lives on its own route.
      this.router.navigate([this.base, 'event', this.eventId, 'configuration', 'event-pass']);
      return;
    }
    this.router.navigate([this.base, 'event', this.eventId, 'settings', value]);
  }

  back(): void {
    this.router.navigate([this.base, 'event']);
  }
}
