import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface DateRange {
  start: Date | null;
  end: Date | null;
}

@Component({
  selector: 'app-date-range-picker',
  templateUrl: './app-date-range-picker.component.html',
  styleUrls: ['./app-date-range-picker.component.scss'],
})
export class AppDateRangePickerComponent {
  /** 'range' (From + To) or 'single' (one date). */
  @Input() mode: 'range' | 'single' = 'range';
  /** Override the 'single'-mode field label (defaults to 'Date'). */
  @Input() singleLabel = 'Date';

  @Input() startDate: Date | null = null;
  @Output() startDateChange = new EventEmitter<Date | null>();

  @Input() endDate: Date | null = null;
  @Output() endDateChange = new EventEmitter<Date | null>();

  @Output() rangeChange = new EventEmitter<DateRange>();

  /** True when the To date precedes the From date. */
  get rangeInvalid(): boolean {
    return (
      this.mode === 'range' &&
      !!this.startDate &&
      !!this.endDate &&
      this.endDate < this.startDate
    );
  }

  onStart(value: Date | null): void {
    this.startDate = value;
    this.startDateChange.emit(value);
    this.emitRange();
  }

  onEnd(value: Date | null): void {
    this.endDate = value;
    this.endDateChange.emit(value);
    this.emitRange();
  }

  clear(): void {
    this.startDate = null;
    this.endDate = null;
    this.startDateChange.emit(null);
    this.endDateChange.emit(null);
    this.emitRange();
  }

  private emitRange(): void {
    this.rangeChange.emit({ start: this.startDate, end: this.endDate });
  }
}
