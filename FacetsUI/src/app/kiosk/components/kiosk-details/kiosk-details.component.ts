import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { checkMobile, emailValidator } from 'src/app/public/register/validators/contact-validation';
import { KioskVisitorDetails } from '../../models/kiosk.models';
import { QuoteDay } from 'src/app/public/register/models/registration.models';

/**
 * Kiosk Details step. Collects the visitor's personal details. Forward-only —
 * no back button (kiosk hardening). Emits `next` with the collected details.
 *
 * Note: there is NO contact OTP on the kiosk — the visitor is physically
 * present at a staffed counter, so identity is proven by the ID + selfie
 * capture rather than a one-time code.
 */
@Component({
  selector: 'facets-kiosk-details',
  templateUrl: './kiosk-details.component.html',
  styleUrls: ['./kiosk-details.component.scss'],
  standalone: true,
  imports: [SharedModule, ReactiveFormsModule],
})
export class KioskDetailsComponent implements OnInit {
  /** Country options supplied by the shell (countries lookup). */
  @Input() countries: AppSelectOption[] = [];
  /** Country id -> ISO code, so a mobile number typed without a country code is read as that country's number. */
  @Input() countryIsoById: Record<string, string> = {};
  /** Show the company field (trade/buyer categories). */
  @Input() showCompany = false;
  /** The visitor's earlier answers, when they come back to correct something the server refused. */
  @Input() initial: KioskVisitorDetails | null = null;

  /** The event days still ahead (days that have passed are not offered), with the price for the chosen ones. */
  @Input() availableDays: QuoteDay[] = [];
  @Input() selectedDayIds: string[] = [];
  /** "Total for 2 days: LKR 6,000" (or "Complimentary"). */
  @Input() quoteText = '';
  @Input() quoteLoading = false;

  @Output() next = new EventEmitter<KioskVisitorDetails>();
  /** The visitor chose different days: the shell asks the server for the price of exactly those. */
  @Output() daysChange = new EventEmitter<string[]>();

  private fb = inject(FormBuilder);

  isSubmitted = false;

  form: FormGroup = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    mobileNumber: ['', Validators.required],
    companyName: [''],
    email: ['', emailValidator],
    address: [''],
    countryId: ['', Validators.required],
  });

  ngOnInit(): void {
    if (this.initial) {
      this.form.patchValue(this.initial);
    }
  }

  /** Why the mobile number is not acceptable ('' when it is). The API applies the same rule, so catch it here, not after the payment step. */
  get mobileError(): string {
    const raw = this.form.get('mobileNumber')?.value as string;
    if (!raw || !raw.trim()) {
      return 'Mobile number is required';
    }
    return checkMobile(raw, this.countryIsoById[this.form.get('countryId')?.value] ?? null).error;
  }

  invalid(control: string): boolean {
    const c = this.form.get(control);
    return !!c && c.invalid && (c.touched || this.isSubmitted);
  }

  submit(): void {
    this.isSubmitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid || this.mobileError) {
      return;
    }
    const v = this.form.value;
    // Always sent in international format (+94771234567), as the public form does, so the number means the same thing everywhere.
    const mobile = checkMobile(v.mobileNumber, this.countryIsoById[v.countryId] ?? null);
    this.next.emit({
      firstName: v.firstName,
      lastName: v.lastName,
      mobileNumber: mobile.e164 || v.mobileNumber,
      companyName: v.companyName ?? '',
      email: v.email ?? '',
      address: v.address ?? '',
      countryId: v.countryId,
    });
  }

  isDaySelected(id: string): boolean {
    return this.selectedDayIds.includes(id);
  }

  /** Chooses or drops a day. At least one day stays chosen. */
  toggleDay(id: string): void {
    const next = this.isDaySelected(id) ? this.selectedDayIds.filter((d) => d !== id) : [...this.selectedDayIds, id];

    if (next.length === 0) {
      return;
    }

    const order = this.availableDays.map((d) => d.id);
    this.daysChange.emit(next.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  }

  /** All the days still ahead. */
  selectAllDays(): void {
    this.daysChange.emit(this.availableDays.map((d) => d.id));
  }

  get allDaysSelected(): boolean {
    return this.availableDays.length > 0 && this.availableDays.every((d) => this.isDaySelected(d.id));
  }

  /** "Wed 5 Jan": event days are stored as UTC midnights, so they are shown in UTC to stay on the right date. */
  dayLabel(day: QuoteDay): string {
    return new Date(day.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
}
