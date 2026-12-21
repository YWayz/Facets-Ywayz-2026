import { Component, Inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { BlacklistResult } from '../pass-ops.models';

export interface BlacklistDialogData {
  visitorName: string;
}

@Component({
  selector: 'facets-blacklist-dialog',
  templateUrl: './blacklist-dialog.component.html',
  styleUrls: ['./blacklist-dialog.component.scss'],
  standalone: true,
  imports: [SharedModule, FormsModule],
})
export class BlacklistDialogComponent {
  option: 'all' | 'until' = 'all';
  untilDate = '';
  submitted = false;

  /** Earliest allowed until-date = tomorrow (must be a future date). */
  readonly minDate: string;

  constructor(
    public dialogRef: MatDialogRef<BlacklistDialogComponent, BlacklistResult | null>,
    @Inject(MAT_DIALOG_DATA) public data: BlacklistDialogData
  ) {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    this.minDate = t.toISOString().slice(0, 10);
  }

  get untilInvalid(): boolean {
    return this.submitted && this.option === 'until' && !this.isFutureDate(this.untilDate);
  }

  private isFutureDate(value: string): boolean {
    if (!value) {
      return false;
    }
    return new Date(value) >= new Date(this.minDate);
  }

  confirm(): void {
    this.submitted = true;
    if (this.option === 'until' && !this.isFutureDate(this.untilDate)) {
      return;
    }
    this.dialogRef.close({
      confirmed: true,
      option: this.option,
      untilDate: this.option === 'until' ? new Date(this.untilDate) : undefined,
    });
  }

  cancel(): void {
    this.dialogRef.close(null);
  }
}
