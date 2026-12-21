import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { PavilionRow, PavilionSession, SAMPLE_PAVILION_SESSIONS } from '../settings-admin.data';

export interface PavilionFormData {
  isEdit: boolean;
  pavilion?: PavilionRow;
  eventDates: { id: string; label: string; iso: string }[];
}

interface EditableSession extends PavilionSession {
  _new?: boolean;
}

/**
 * Create / edit a pavilion and its sessions. Mirrors the live dialog's rules:
 * name is required; a pavilion must keep at least one session; sessions carry a
 * date + start/end time + allowed visitor count; end must be after start; a
 * session that already has registrations (isVisitorRegistered) can't have its
 * times changed. (Time-overlap validation is enforced by the backend/container.)
 */
@Component({
  selector: 'facets-pavilion-form',
  templateUrl: './pavilion-form.component.html',
  styleUrls: ['./pavilion-form.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PavilionFormComponent {
  name = '';
  submitted = false;
  sessions: EditableSession[] = [];
  sessionError = '';

  // Add-session draft
  draftDateId: string | null = null;
  draftStart = '09:00';
  draftEnd = '12:00';
  draftCount: number | null = null;

  readonly isEdit: boolean;
  readonly dateOptions: AppSelectOption[];

  constructor(
    private dialogRef: MatDialogRef<PavilionFormComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: PavilionFormData
  ) {
    this.isEdit = data.isEdit;
    this.dateOptions = data.eventDates.map((d) => ({ label: d.label, value: d.id }));
    if (data.pavilion) {
      this.name = data.pavilion.name;
      this.sessions = SAMPLE_PAVILION_SESSIONS.map((s) => ({ ...s }));
    }
  }

  get title(): string {
    return this.isEdit ? 'Edit Pavilion' : 'New Pavilion';
  }

  get nameInvalid(): boolean {
    return this.submitted && !this.name.trim();
  }

  dateLabel(iso: string): string {
    return this.data.eventDates.find((d) => d.iso === iso)?.label ?? iso;
  }

  addSession(): void {
    this.sessionError = '';
    const date = this.data.eventDates.find((d) => d.id === this.draftDateId);
    if (!date) {
      this.sessionError = 'Select an event date for the session.';
      return;
    }
    if (!this.draftCount || this.draftCount <= 0) {
      this.sessionError = 'Allowed visitor count must be greater than zero.';
      return;
    }
    if (this.draftEnd <= this.draftStart) {
      this.sessionError = 'End time must be after start time.';
      return;
    }
    this.sessions = [
      ...this.sessions,
      { id: `new-${this.sessions.length}`, date: date.iso, startTime: this.draftStart, endTime: this.draftEnd, allowedVisitorCount: this.draftCount, isVisitorRegistered: false, _new: true },
    ];
    this.draftCount = null;
  }

  removeSession(session: EditableSession): void {
    if (this.sessions.length === 1) {
      this.sessionError = 'A pavilion must contain at least one session.';
      return;
    }
    this.sessions = this.sessions.filter((s) => s !== session);
  }

  save(): void {
    this.submitted = true;
    if (this.nameInvalid) {
      return;
    }
    if (this.sessions.length === 0) {
      this.sessionError = 'Add at least one session.';
      return;
    }
    // Container calls PavilionService + PavilionSessionService.
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
