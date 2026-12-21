import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { sriLankanNicError } from 'src/app/public/register/validators/contact-validation';
import { KioskIdentityCapture, KioskIdentityType } from '../../models/kiosk.models';

/**
 * Kiosk ID step. Captures the identity document type + number (no photo of the document: the visitor's photo is taken on the next step,
 * and the document is checked by our team at the entrance). Forward-only. Emits `next` with the capture.
 */
@Component({
  selector: 'facets-kiosk-id-capture',
  templateUrl: './kiosk-id-capture.component.html',
  styleUrls: ['./kiosk-id-capture.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class KioskIdCaptureComponent implements OnInit {
  /** The visitor's earlier answers, when they come back to correct something the server refused (the document photo is taken again). */
  @Input() initial: KioskIdentityCapture | null = null;

  @Output() next = new EventEmitter<KioskIdentityCapture>();

  identityType: KioskIdentityType = 'NIC';
  idNumber = '';

  isSubmitted = false;

  ngOnInit(): void {
    if (this.initial) {
      this.identityType = this.initial.identityType;
      this.idNumber = this.initial.idNumber;
    }
  }

  setType(type: KioskIdentityType): void {
    this.identityType = type;
  }

  /** Why the document number is not acceptable ('' when it is). The API applies the same NIC rule, so catch it here, not after the payment step. */
  get idNumberError(): string {
    const number = this.idNumber.trim();
    if (number.length === 0) {
      return 'Document number is required';
    }
    return this.identityType === 'NIC' ? sriLankanNicError(number) : '';
  }

  get idNumberInvalid(): boolean {
    return this.isSubmitted && !!this.idNumberError;
  }

  submit(): void {
    this.isSubmitted = true;
    if (this.idNumberError) {
      return;
    }
    this.next.emit({
      identityType: this.identityType,
      idNumber: this.idNumber.trim(),
    });
  }
}
