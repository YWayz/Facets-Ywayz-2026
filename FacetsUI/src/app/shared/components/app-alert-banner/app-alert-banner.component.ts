import { Component, EventEmitter, Input, Output } from '@angular/core';

export type AppAlertBannerVariant = 'success' | 'warning' | 'error' | 'info';

const DEFAULT_ICONS: Record<AppAlertBannerVariant, string> = {
  success: 'check_circle',
  warning: 'warning',
  error: 'error',
  info: 'info',
};

@Component({
  selector: 'app-alert-banner',
  templateUrl: './app-alert-banner.component.html',
  styleUrls: ['./app-alert-banner.component.scss'],
})
export class AppAlertBannerComponent {
  @Input() variant: AppAlertBannerVariant = 'info';
  /** Material icon ligature name. Defaults to a sensible icon per variant. */
  @Input() icon?: string;
  /** Set true when projecting custom icon markup via the [icon] slot instead of the built-in mat-icon. */
  @Input() customIcon = false;
  @Input() dismissible = false;
  @Output() dismiss = new EventEmitter<void>();

  get resolvedIcon(): string {
    return this.icon ?? DEFAULT_ICONS[this.variant];
  }
}
