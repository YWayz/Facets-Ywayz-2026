import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { KioskPaymentState, KioskStaffAssistPaymentModel } from '../../models/kiosk.models';

/**
 * Kiosk Pay step. Presentational — the shell owns the HTTP (terminal start /
 * status poll / cancel / staff-assist) and feeds the current `state` in. This
 * component renders each payment state and raises intent events.
 *
 * Invariant: success is NEVER shown from here. The shell only advances to the
 * success screen once the backend reports an Approved + finalised payment (or
 * a zero-fee registration), so a declined/timed-out/cancelled tap always
 * lands back on the Pay step with a retry.
 */
@Component({
  selector: 'facets-kiosk-payment',
  templateUrl: './kiosk-payment.component.html',
  styleUrls: ['./kiosk-payment.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class KioskPaymentComponent {
  /** Display amount, e.g. "LKR 5,000". */
  @Input() amountLabel = '';
  @Input() visitorTypeLabel = '';
  /** The days registered for, for example "Wed 5 Jan, Thu 6 Jan" ('' when the event has one day or none were chosen). */
  @Input() daysLabel = '';
  @Input() state: KioskPaymentState = 'form';
  /** True while the staff-assist submit is in flight. */
  @Input() staffBusy = false;
  /** Why the registration could not be created (shown on screen: a toast in the corner is easy to miss on a kiosk). */
  @Input() errorMessage = '';
  /** Label of the button that takes the visitor back to the step that has to be corrected ('' when there is none). */
  @Input() fixLabel = '';

  @Output() pay = new EventEmitter<void>();
  @Output() cancel = new EventEmitter<void>();
  @Output() retry = new EventEmitter<void>();
  @Output() fix = new EventEmitter<void>();
  @Output() startOver = new EventEmitter<void>();
  @Output() enterStaffAssist = new EventEmitter<void>();
  @Output() exitStaffAssist = new EventEmitter<void>();
  @Output() staffAssistSubmit = new EventEmitter<KioskStaffAssistPaymentModel>();

  referenceNumber = '';
  lastFourDigits = '';
  staffUserName = '';
  staffPassword = '';
  staffSubmitted = false;

  get isFailure(): boolean {
    return this.state === 'declined' || this.state === 'timeout' || this.state === 'cancelled';
  }

  get failureMessage(): string {
    switch (this.state) {
      case 'declined':
        return 'The card was declined. Please try again or ask a staff member for assistance.';
      case 'timeout':
        return 'The payment timed out. Please try tapping your card again.';
      case 'cancelled':
        return 'The payment was cancelled. You can try again when ready.';
      default:
        return '';
    }
  }

  get referenceInvalid(): boolean {
    return this.staffSubmitted && this.referenceNumber.trim().length === 0;
  }

  get staffCredentialsInvalid(): boolean {
    return this.staffSubmitted && (this.staffUserName.trim().length === 0 || this.staffPassword.length === 0);
  }

  submitStaffAssist(): void {
    this.staffSubmitted = true;
    const ref = this.referenceNumber.trim();
    if (!ref || !this.staffUserName.trim() || !this.staffPassword || this.staffBusy) {
      return;
    }
    this.staffAssistSubmit.emit({
      referenceNumber: ref,
      lastFourDigitsOfCard: this.lastFourDigits.trim() || null,
      staffUserName: this.staffUserName.trim(),
      staffPassword: this.staffPassword,
    });
    // Never keep a password in the page after it has been sent.
    this.staffPassword = '';
  }

  openStaffAssist(): void {
    this.referenceNumber = '';
    this.lastFourDigits = '';
    this.staffUserName = '';
    this.staffPassword = '';
    this.staffSubmitted = false;
    this.enterStaffAssist.emit();
  }
}
