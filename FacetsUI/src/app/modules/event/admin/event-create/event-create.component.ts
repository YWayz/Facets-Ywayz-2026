import { Component, ViewChild, Inject } from '@angular/core';
import { Router } from '@angular/router';
import { ADMIN_BASE } from 'src/app/modules/admin-shell/admin-base.token';
import { MatCalendar } from '@angular/material/datepicker';
import { SharedModule } from 'src/app/shared/shared.module';

/** Shared create/edit logic for the event form (SRS date rules + MatCalendar
 *  multi-date selection, reused from the legacy event-create). */
export abstract class EventFormBase {
  abstract router: Router;
  // Provided by each concrete component's @Inject(ADMIN_BASE) constructor param;
  // declared here so shared methods (discard) can navigate from the base class.
  abstract base: string;

  name = '';
  description = '';
  logoFile: File | null = null;
  selectedDates: string[] = []; // 'YYYY-MM-DD'
  regStart: Date | null = null;
  regEnd: Date | null = null;
  submitted = false;

  // Set by the concrete component's @ViewChild — Angular only processes view
  // queries declared on the component class itself, not on a plain base class.
  calendar?: MatCalendar<Date>;

  private toKey(d: Date): string {
    return `${d.getFullYear()}-${`0${d.getMonth() + 1}`.slice(-2)}-${`0${d.getDate()}`.slice(-2)}`;
  }

  /** Multi-select: clicking a date toggles it (mirrors the legacy calendar). */
  onDateSelect(date: Date | null): void {
    if (!date) {
      return;
    }
    const key = this.toKey(date);
    const i = this.selectedDates.indexOf(key);
    if (i < 0) {
      this.selectedDates.push(key);
    } else {
      this.selectedDates.splice(i, 1);
    }
    this.selectedDates.sort();
    this.calendar?.updateTodaysDate(); // force dateClass re-evaluation
  }

  dateClass = (date: Date): string =>
    this.selectedDates.includes(this.toKey(date)) ? 'special-date' : '';

  onLogo(files: File[]): void {
    this.logoFile = files[0] ?? null;
  }

  private atMidnight(d: Date | string): number {
    const dt = new Date(d);
    dt.setHours(0, 0, 0, 0);
    return dt.getTime();
  }

  /** SRS date rules — surfaced above the save button once submitted. */
  get validationErrors(): string[] {
    if (!this.submitted) {
      return [];
    }
    const errs: string[] = [];
    if (!this.name.trim()) {
      errs.push('Event name is required.');
    }
    if (this.selectedDates.length === 0) {
      errs.push('At least one event date is required.');
    }
    if (!this.regStart) {
      errs.push('Visitor registration start date is required.');
    }
    if (!this.regEnd) {
      errs.push('Visitor registration end date is required.');
    }

    if (this.selectedDates.length && this.regStart) {
      const start = this.atMidnight(this.regStart);
      const eventDays = this.selectedDates.map((d) => this.atMidnight(d)).sort((a, b) => a - b);
      if (eventDays[0] < start) {
        errs.push('Registration start must be on or before the first event date.');
      }
      if (eventDays.some((d) => d < start)) {
        errs.push('Each event date must be on or after the registration start date.');
      }
      if (this.regEnd) {
        const end = this.atMidnight(this.regEnd);
        const lastEventDay = eventDays[eventDays.length - 1];
        if (end < start || end > lastEventDay) {
          errs.push('Registration end must be between the start date and the last event date.');
        }
      }
    }
    return errs;
  }

  protected valid(): boolean {
    this.submitted = true;
    return this.validationErrors.length === 0;
  }

  discard(): void {
    this.router.navigate([this.base, 'event']);
  }
}

@Component({
  selector: 'facets-admin-event-create',
  templateUrl: './event-create.component.html',
  styleUrls: ['./event-create.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class AdminEventCreateComponent extends EventFormBase {
  @ViewChild('calendar') override calendar?: MatCalendar<Date>;

  constructor(public router: Router, @Inject(ADMIN_BASE) public base: string) {
    super();
  }

  save(): void {
    if (!this.valid()) {
      return;
    }
    // Container maps to EventModel, calls EventService.create() then uploadImage().
    this.router.navigate([this.base, 'event']);
  }
}
