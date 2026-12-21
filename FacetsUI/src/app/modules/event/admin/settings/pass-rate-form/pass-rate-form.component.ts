import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';
import { PassRateRow } from '../settings-admin.data';

export interface PassRateFormData {
  categoryName: string;
  isChargeable: boolean;
  rate: PassRateRow | null;
  /** Visitor registration window — bounds the early-discount valid-until date. */
  regStart: string;
  regEnd: string;
}

/**
 * Set chargeable rates for a pass category — faithful to the live pricing engine:
 *  - rateType: PerDayRate | FlatRate (currency is fixed LKR).
 *  - THREE discount criteria: early, online, all-day (all-day hidden on FlatRate).
 *  - discountedRate is editable only when ≥1 criterion is on, and must be < rate.
 *  - Early discount reveals a "valid until" date that must fall strictly after the
 *    registration start and on/before the registration end (min = start + 1 day).
 * Chargeable itself is toggled from the list — the form is only opened when a
 * category is (being made) chargeable.
 */
@Component({
  selector: 'facets-pass-rate-form',
  templateUrl: './pass-rate-form.component.html',
  styleUrls: ['./pass-rate-form.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassRateFormComponent {
  rateType: 'PerDayRate' | 'FlatRate' = 'PerDayRate';
  rate: number | null = null;
  discountedRate: number | null = null;
  applyEarly = false;
  applyOnline = false;
  applyAllDay = false;
  earlyDate: Date | null = null;
  submitted = false;

  readonly minEarly: Date;
  readonly maxEarly: Date;

  constructor(
    private dialogRef: MatDialogRef<PassRateFormComponent, boolean>,
    @Inject(MAT_DIALOG_DATA) public data: PassRateFormData
  ) {
    // Valid-until window: strictly after registration start, on/before end.
    this.minEarly = new Date(data.regStart);
    this.minEarly.setDate(this.minEarly.getDate() + 1);
    this.maxEarly = new Date(data.regEnd);

    const r = data.rate;
    if (r) {
      this.rateType = r.rateType;
      this.rate = r.rate;
      this.discountedRate = r.discountedRate;
      this.applyEarly = r.applyEarlyRegistrationDiscountedRate;
      this.applyOnline = r.applyOnlineRegistrationDiscountedRate;
      this.applyAllDay = r.applyEntireEventDiscountedRate;
    }
  }

  /** All-Day discount only applies to per-day rates (hidden on Flat). */
  get showAllDay(): boolean {
    return this.rateType !== 'FlatRate';
  }

  get hasDiscount(): boolean {
    return this.applyEarly || this.applyOnline || (this.showAllDay && this.applyAllDay);
  }

  onRateTypeChange(): void {
    if (this.rateType === 'FlatRate') {
      this.applyAllDay = false;
    }
  }

  onEarlyToggle(on: boolean): void {
    this.applyEarly = on;
    if (!on) {
      this.earlyDate = null;
    }
  }

  get rateError(): boolean {
    return this.submitted && (this.rate === null || this.rate < 0);
  }

  get discountError(): boolean {
    return (
      this.submitted &&
      this.hasDiscount &&
      (this.discountedRate === null || this.rate === null || this.discountedRate >= this.rate)
    );
  }

  private earlyDateOutOfRange(): boolean {
    if (!this.earlyDate) {
      return true;
    }
    return this.earlyDate < this.minEarly || this.earlyDate > this.maxEarly;
  }

  get earlyDateError(): boolean {
    return this.submitted && this.applyEarly && this.earlyDateOutOfRange();
  }

  save(): void {
    this.submitted = true;
    if (this.rateError || this.discountError) {
      return;
    }
    if (this.applyEarly && this.earlyDateOutOfRange()) {
      return;
    }
    // Container maps to PassCategoryRatesModel and calls PassCategorySettingsService.update().
    this.dialogRef.close(true);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
