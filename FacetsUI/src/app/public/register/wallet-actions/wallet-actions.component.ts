// =============================================================================
// Pass actions. The PDF download is wired to the real pass.pdf endpoint (via the
// shell). Apple/Google Wallet are disabled server-side (their feature flags are
// off by default and the endpoints 404), so the wallet buttons are HIDDEN unless
// `walletEnabled` is turned on. They remain stubs when shown.
// =============================================================================
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { ToasterService } from 'src/app/core/services/toaster.service';

@Component({
  selector: 'facets-wallet-actions',
  templateUrl: './wallet-actions.component.html',
  styleUrls: ['./wallet-actions.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class WalletActionsComponent {
  /** Show the Apple/Google Wallet buttons. Default OFF — wallet is disabled server-side. */
  @Input() walletEnabled = false;

  @Output() appleWalletClick = new EventEmitter<void>();
  @Output() googleWalletClick = new EventEmitter<void>();
  @Output() downloadPdfClick = new EventEmitter<void>();

  private toaster = inject(ToasterService);

  private notImplemented(): void {
    this.toaster.info('Coming soon — backend integration pending');
  }

  onApple(): void {
    this.appleWalletClick.emit();
    this.notImplemented();
  }

  onGoogle(): void {
    this.googleWalletClick.emit();
    this.notImplemented();
  }

  onDownload(): void {
    this.downloadPdfClick.emit();
  }
}
