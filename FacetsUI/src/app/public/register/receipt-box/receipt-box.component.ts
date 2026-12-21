// =============================================================================
// NEW FEATURE — not part of UI redesign baseline
// Requires signed JWT QR backend (Feature 1) to be functional.
// Renders gracefully with placeholder data until that backend is live.
// =============================================================================
import { Component, Input } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

export type ReceiptMethod = 'online' | 'complimentary';

const METHOD_LABEL: Record<ReceiptMethod, string> = {
  online: 'Online payment (card / Lanka QR)',
  complimentary: 'Complimentary',
};

@Component({
  selector: 'facets-receipt-box',
  templateUrl: './receipt-box.component.html',
  styleUrls: ['./receipt-box.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class ReceiptBoxComponent {
  @Input() visitorType = '';
  @Input() amount = '';
  @Input() method: ReceiptMethod = 'online';
  @Input() transactionRef = '';
  @Input() registrationRef = '';
  @Input() email = '';
  @Input() timestamp = '';
  @Input() isComplimentary = false;

  get methodLabel(): string {
    return METHOD_LABEL[this.method] ?? this.method;
  }
}
