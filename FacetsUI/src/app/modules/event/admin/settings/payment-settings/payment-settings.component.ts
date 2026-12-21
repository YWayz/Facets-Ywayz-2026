import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { PaymentSettings, SAMPLE_PAYMENT_SETTINGS } from '../settings-admin.data';

/**
 * Payment settings — two controls saved together via Update (not save-on-toggle):
 *  - Live registration paying mode: PayAtRegistration | PayAtPassGeneration.
 *  - Online registration "Pay Later" toggle.
 * These two values drive whether the counter-selector appears in pass generation.
 */
@Component({
  selector: 'facets-payment-settings',
  templateUrl: './payment-settings.component.html',
  styleUrls: ['./payment-settings.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PaymentSettingsComponent {
  model: PaymentSettings = { ...SAMPLE_PAYMENT_SETTINGS };
  saved = false;

  update(): void {
    // Container calls EventSettingsService.updatePaymentSettings(model).
    this.saved = true;
  }
}
