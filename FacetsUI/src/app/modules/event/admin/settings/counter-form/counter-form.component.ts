import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { CounterRow, CounterType } from '../settings-admin.data';

export interface CounterFormData {
  isEdit: boolean;
  counter?: CounterRow;
}

/** Create / edit a registration counter. Counter type (3 options) is editable on
 *  both create and edit, matching the live dialog. */
@Component({
  selector: 'facets-counter-form',
  templateUrl: './counter-form.component.html',
  styleUrls: ['./counter-form.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class CounterFormComponent {
  name = '';
  description = '';
  counterType: CounterType = 'RegistrationAndPayment';
  submitted = false;

  readonly isEdit: boolean;

  constructor(
    private dialogRef: MatDialogRef<CounterFormComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: CounterFormData
  ) {
    this.isEdit = data.isEdit;
    if (data.counter) {
      this.name = data.counter.name;
      this.description = data.counter.description;
      this.counterType = data.counter.counterType;
    }
  }

  get title(): string {
    return this.isEdit ? 'Edit Counter' : 'New Counter';
  }

  get nameInvalid(): boolean {
    return this.submitted && !this.name.trim();
  }

  save(): void {
    this.submitted = true;
    if (this.nameInvalid) {
      return;
    }
    // Container calls RegistrationCounterService.create()/update().
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
