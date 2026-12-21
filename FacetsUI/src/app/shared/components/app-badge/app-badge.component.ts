import { Component, Input } from '@angular/core';

export type AppBadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'gold' | 'muted';

@Component({
  selector: 'app-badge',
  templateUrl: './app-badge.component.html',
  styleUrls: ['./app-badge.component.scss'],
})
export class AppBadgeComponent {
  @Input() variant: AppBadgeVariant = 'muted';
  @Input() dot = true;
}
