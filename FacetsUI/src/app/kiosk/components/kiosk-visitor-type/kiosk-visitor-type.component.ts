import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { KioskVisitorType } from '../../models/kiosk.models';

/**
 * Kiosk Type step. Presents the event's pass categories as large touch cards.
 * Selecting a card both selects and advances (single-tap flow) via `select`.
 */
@Component({
  selector: 'facets-kiosk-visitor-type',
  templateUrl: './kiosk-visitor-type.component.html',
  styleUrls: ['./kiosk-visitor-type.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class KioskVisitorTypeComponent {
  @Input() types: KioskVisitorType[] = [];
  @Input() loading = false;

  @Output() select = new EventEmitter<KioskVisitorType>();
}
