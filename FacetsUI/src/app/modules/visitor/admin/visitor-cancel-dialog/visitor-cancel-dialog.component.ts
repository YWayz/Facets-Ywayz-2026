import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { CancelSchedule, SAMPLE_CANCEL_SCHEDULES } from '../visitor-admin.data';

export interface VisitorCancelData {
  visitorName: string;
}

interface SelectableSchedule extends CancelSchedule {
  selected: boolean;
}

/**
 * Restyled VisitorCancelRegistrationComponent. Checkbox list of attendance
 * schedules; a schedule whose pass has already been generated can't be cancelled
 * (disabled — preserves the live rule). Container calls
 * VisitorRegistrationService.cancelAttendenceSchedule(regId, { scheduleIds }).
 */
@Component({
  selector: 'facets-admin-visitor-cancel-dialog',
  templateUrl: './visitor-cancel-dialog.component.html',
  styleUrls: ['./visitor-cancel-dialog.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class VisitorCancelDialogComponent {
  schedules: SelectableSchedule[] = SAMPLE_CANCEL_SCHEDULES.map((s) => ({ ...s, selected: false }));

  constructor(
    private dialogRef: MatDialogRef<VisitorCancelDialogComponent, string[]>,
    @Inject(MAT_DIALOG_DATA) public data: VisitorCancelData
  ) {}

  get selectedIds(): string[] {
    return this.schedules.filter((s) => s.selected && !s.passGenerated).map((s) => s.id);
  }

  confirm(): void {
    if (this.selectedIds.length === 0) {
      return;
    }
    this.dialogRef.close(this.selectedIds);
  }

  cancel(): void {
    this.dialogRef.close();
  }
}
