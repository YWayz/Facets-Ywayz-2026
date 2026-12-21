import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * Idle / attract screen. Full-bleed call-to-action that invites a walk-in
 * visitor to begin. Emits `start` when the big touch target is pressed.
 */
@Component({
  selector: 'facets-kiosk-idle',
  templateUrl: './kiosk-idle.component.html',
  styleUrls: ['./kiosk-idle.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class KioskIdleComponent {
  /** Event name shown on the attract screen (from pass categories, optional). */
  @Input() eventName = 'Facets 2027';
  @Input() deviceName = '';

  @Output() start = new EventEmitter<void>();
}
