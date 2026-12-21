import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';

export interface VisitorBlacklistData {
  visitorName: string;
}

/**
 * Restyled VisitorBlacklistComponent — the visitor-management blacklist dialog.
 * Preserves the existing contract: a required reason + a future until-date.
 * Container calls VisitorsService.markAsBlacklisted(id, { reason, blackListUntil }).
 */
@Component({
  selector: 'facets-admin-visitor-blacklist-dialog',
  templateUrl: './visitor-blacklist-dialog.component.html',
  styleUrls: ['./visitor-blacklist-dialog.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class VisitorBlacklistDialogComponent {
  reason = '';
  untilDate: Date | null = null;
  submitted = false;
  private readonly today = new Date(new Date().toDateString());

  constructor(
    private dialogRef: MatDialogRef<VisitorBlacklistDialogComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: VisitorBlacklistData
  ) {}

  get reasonInvalid(): boolean {
    return this.submitted && !this.reason.trim();
  }

  get dateInvalid(): boolean {
    return this.submitted && (!this.untilDate || this.untilDate <= this.today);
  }

  confirm(): void {
    this.submitted = true;
    if (this.reasonInvalid || this.dateInvalid) {
      return;
    }
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
