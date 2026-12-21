import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * One-time device provisioning screen. Shown only when no device token is in
 * localStorage. A staff member enters the provisioning code printed for this
 * counter; `provision` is emitted with the trimmed code.
 */
@Component({
  selector: 'facets-kiosk-provisioning',
  templateUrl: './kiosk-provisioning.component.html',
  styleUrls: ['./kiosk-provisioning.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class KioskProvisioningComponent {
  /** True while the provision request is in flight (disables the button). */
  @Input() busy = false;

  @Output() provision = new EventEmitter<string>();

  code = '';
  submitted = false;

  get invalid(): boolean {
    return this.submitted && this.code.trim().length === 0;
  }

  submit(): void {
    this.submitted = true;
    const trimmed = this.code.trim();
    if (!trimmed || this.busy) {
      return;
    }
    this.provision.emit(trimmed);
  }
}
