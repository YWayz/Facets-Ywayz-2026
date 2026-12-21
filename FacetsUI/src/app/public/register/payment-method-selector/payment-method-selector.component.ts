import { Component } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * Explains how payment works. Card details are NOT collected on this site: the visitor is redirected to the
 * payment gateway, which collects and handles them (an earlier version showed card fields that were never sent
 * anywhere, which only asked visitors to type their card into a page that did nothing with it).
 */
@Component({
  selector: 'facets-payment-method-selector',
  templateUrl: './payment-method-selector.component.html',
  styleUrls: ['./payment-method-selector.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PaymentMethodSelectorComponent {}
