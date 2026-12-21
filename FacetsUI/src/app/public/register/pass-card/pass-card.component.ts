import { Component, EventEmitter, Input, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { PassDisplayData } from 'src/app/shared/components/app-qr-display/pass-display-data.model';
import { ReceiptBoxComponent, ReceiptMethod } from '../receipt-box/receipt-box.component';
import { WalletActionsComponent } from '../wallet-actions/wallet-actions.component';

@Component({
  selector: 'facets-pass-card',
  templateUrl: './pass-card.component.html',
  styleUrls: ['./pass-card.component.scss'],
  standalone: true,
  imports: [SharedModule, ReceiptBoxComponent, WalletActionsComponent],
})
export class PassCardComponent {
  @Input() passData!: PassDisplayData;
  @Input() paymentMethod: ReceiptMethod = 'online';
  @Input() transactionRef = '';
  @Input() email = '';
  /** Show the Apple/Google wallet buttons. Default OFF (wallet disabled server-side). */
  @Input() walletEnabled = false;

  @Output() appleWalletClick = new EventEmitter<void>();
  @Output() googleWalletClick = new EventEmitter<void>();
  @Output() downloadPdfClick = new EventEmitter<void>();

  get isComplimentary(): boolean {
    return this.paymentMethod === 'complimentary' || !!this.passData?.isComplimentary;
  }

  get timestamp(): string {
    const now = new Date();
    return now.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
