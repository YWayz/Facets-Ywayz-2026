import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-panel',
  templateUrl: './app-panel.component.html',
  styleUrls: ['./app-panel.component.scss'],
})
export class AppPanelComponent {
  /** Header title text. Header row (and its optional action slot) only renders when this is set. */
  @Input() title?: string;
  /** 3px gold accent on the left edge — for highlighting/emphasising a specific panel. */
  @Input() accent = false;
}
