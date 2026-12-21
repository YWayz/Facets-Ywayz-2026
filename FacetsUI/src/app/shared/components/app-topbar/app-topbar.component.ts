import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-topbar',
  templateUrl: './app-topbar.component.html',
  styleUrls: ['./app-topbar.component.scss'],
})
export class AppTopbarComponent {
  @Input() currentEvent = '';
  @Input() notificationCount = 0;
  @Input() userName = '';
  @Input() userRole = '';

  @Output() notificationClick = new EventEmitter<void>();
  @Output() userMenuClick = new EventEmitter<void>();
  /**
   * Emitted when the event-switcher pill is clicked. The parent owns the actual
   * switcher UI + event list — the same "parent handles the menu/panel" pattern
   * the spec sets for notifications and the user menu. (Named for the click, not
   * the spec's `eventChange`, because the topbar has no event list to produce a
   * changed value from — it only displays `currentEvent`.)
   */
  @Output() eventSwitchClick = new EventEmitter<void>();

  get initials(): string {
    const parts = this.userName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return '';
    }
    if (parts.length === 1) {
      return parts[0].charAt(0).toUpperCase();
    }
    return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }
}
