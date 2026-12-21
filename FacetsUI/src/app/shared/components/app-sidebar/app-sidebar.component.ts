import { Component, Input } from '@angular/core';
import { AppBadgeVariant } from '../app-badge/app-badge.component';

export interface AppSidebarNavItem {
  label: string;
  /** Material icon ligature name. */
  icon: string;
  route: string;
  badge?: { count: number; variant: AppBadgeVariant };
  /** When set, a small section divider with this label renders above the item. */
  sectionLabel?: string;
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './app-sidebar.component.html',
  styleUrls: ['./app-sidebar.component.scss'],
})
export class AppSidebarComponent {
  @Input() navItems: AppSidebarNavItem[] = [];
}
