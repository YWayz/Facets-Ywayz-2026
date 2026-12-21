import { Component, Input } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

@Component({
  selector: 'facets-payment-summary-card',
  templateUrl: './payment-summary-card.component.html',
  styleUrls: ['./payment-summary-card.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PaymentSummaryCardComponent {
  @Input() visitorType = '';
  @Input() days = '';
  @Input() amount = '';
}
