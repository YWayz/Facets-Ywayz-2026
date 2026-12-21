import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppTabBarItem } from 'src/app/shared/components/app-tab-bar/app-tab-bar.component';
import { PassVerificationResult } from '../pass-ops.models';

const AUTO_RESET_MS = 8000;

@Component({
  selector: 'facets-pass-verification-screen',
  templateUrl: './pass-verification-screen.component.html',
  styleUrls: ['./pass-verification-screen.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassVerificationScreenComponent implements OnChanges, OnDestroy {
  /**
   * The verification outcome, set by the route container after it calls
   * VisitorPassService.update (verify-qr) or the ID lookup. Structured reasons
   * come from the signed-QR backend once live; a generic "Invalid" shows until
   * then.
   */
  @Input() result: PassVerificationResult | null = null;

  @Output() verifyQr = new EventEmitter<string>();
  @Output() verifyId = new EventEmitter<string>();
  /** Emitted when the result auto-clears, so the container can reset its state. */
  @Output() reset = new EventEmitter<void>();

  readonly tabs: AppTabBarItem[] = [
    { label: 'Scan QR', value: 'scan' },
    { label: 'Enter ID', value: 'id' },
  ];
  activeTab = 'scan';
  idValue = '';

  displayResult: PassVerificationResult | null = null;
  private resetTimer?: ReturnType<typeof setTimeout>;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['result']) {
      this.displayResult = this.result;
      if (this.result) {
        this.startAutoReset();
      }
    }
  }

  onTab(value: string): void {
    this.activeTab = value;
  }

  onQrResult(qr: string): void {
    if (qr) {
      this.verifyQr.emit(qr);
    }
  }

  submitId(): void {
    if (this.idValue.trim()) {
      this.verifyId.emit(this.idValue.trim());
    }
  }

  clearNow(): void {
    this.clearTimer();
    this.displayResult = null;
    this.idValue = '';
    this.reset.emit();
  }

  private startAutoReset(): void {
    this.clearTimer();
    this.resetTimer = setTimeout(() => this.clearNow(), AUTO_RESET_MS);
  }

  private clearTimer(): void {
    if (this.resetTimer) {
      clearTimeout(this.resetTimer);
      this.resetTimer = undefined;
    }
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }
}
