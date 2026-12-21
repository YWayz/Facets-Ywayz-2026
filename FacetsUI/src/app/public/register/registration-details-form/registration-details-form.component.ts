import { Component, EventEmitter, Input, OnDestroy, Output, inject } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Subscription, interval } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { PublicSiteService } from '../../services/public-site.service';
import { appConstant } from 'src/app/core/extensions/app-constants';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { PublicUserAuthenticatedModel } from '../../models/public-user-authenticated.model';
import { CountryDetail, QuoteDay, RegistrationDetails } from '../models/registration.models';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { checkMobile, dialCodeFor, emailValidator } from '../validators/contact-validation';

const OTP_RESEND_SECONDS = 5 * 60;

/** A name: 2 to 100 characters with at least one letter, no angle brackets, not just spaces or digits. */
function nameValidator(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  if (value === '') { return { required: true }; }
  if (value.length < 2) { return { name: 'Enter at least 2 characters' }; }
  if (value.length > 100) { return { name: 'Enter at most 100 characters' }; }
  if (!/\p{L}/u.test(value)) { return { name: 'A name must contain letters' }; }
  if (/[<>]/.test(value)) { return { name: 'Remove the < and > characters' }; }
  return null;
}

@Component({
  selector: 'facets-registration-details-form',
  templateUrl: './registration-details-form.component.html',
  styleUrls: ['./registration-details-form.component.scss'],
  standalone: true,
  imports: [SharedModule, ReactiveFormsModule],
})
export class RegistrationDetailsFormComponent implements OnDestroy {
  /** Show the company field (true for trade/buyer visitor types). */
  @Input() showCompany = false;
  /**
   * Countries with their ISO codes. The selected country decides how the mobile number is read and checked,
   * and Sri Lanka is chosen to begin with.
   */
  @Input() set countryDetails(value: CountryDetail[]) {
    this._countryDetails = value ?? [];
    this.applyCountries();
  }

  /**
   * True for the Foreign - Buyer pass: Sri Lanka is not offered as the country (a Sri Lankan resident takes the Visitor pass) and no country is
   * chosen to begin with. The server refuses the combination too.
   */
  @Input() set excludeSriLanka(value: boolean) {
    this._excludeSriLanka = !!value;
    this.applyCountries();
  }
  private _excludeSriLanka = false;

  private applyCountries(): void {
    const lk = this._countryDetails.find((c) => c.isoCode.toUpperCase() === 'LK');
    const offered = this._excludeSriLanka ? this._countryDetails.filter((c) => c.isoCode.toUpperCase() !== 'LK') : this._countryDetails;

    this.countryOptions = offered.map((c) => ({ label: c.name, value: c.id }));
    // The country-code list: "Sri Lanka (+94)", every country that has a calling code.
    this.dialOptions = this._countryDetails
      .map((c) => ({ c, code: dialCodeFor(c.isoCode) }))
      .filter((x) => x.code !== '')
      .map((x) => ({ label: `${x.c.name} (+${x.code})`, value: x.c.id }));

    const current = this.form.get('country')?.value;

    if (this._excludeSriLanka) {
      // Sri Lanka may already be chosen (the visitor started on another pass): take it back.
      if (lk && current === lk.id) {
        this.form.get('country')?.setValue('', { emitEvent: false });
        if (this.form.get('dialCountry')?.value === lk.id) {
          this.form.get('dialCountry')?.setValue('', { emitEvent: false });
        }
      }
    } else if (!current && lk) {
      this.form.get('country')?.setValue(lk.id, { emitEvent: false });
    }
    // The code follows the country until the visitor picks a code of their own.
    if (!this.form.get('dialCountry')?.value) {
      this.form.get('dialCountry')?.setValue(this.form.get('country')?.value ?? '', { emitEvent: false });
    }
    this.form.get('mobile')?.updateValueAndValidity({ emitEvent: false });
  }
  private _countryDetails: CountryDetail[] = [];
  private initialApplied = false;
  countryOptions: AppSelectOption[] = [];
  /** The country-code list in front of the mobile number: "Country (+code)". */
  dialOptions: AppSelectOption[] = [];
  /** True once the visitor has picked a country code themselves: it then stops following the country. */
  private dialChosen = false;

  /** The event days the visitor can still choose (from the price quote), the ids chosen, and the quote line to show. */
  @Input() availableDays: QuoteDay[] = [];
  @Input() selectedDayIds: string[] = [];
  @Input() quoteLoading = false;
  @Input() quoteText = '';
  @Output() daysChange = new EventEmitter<string[]>();

  /**
   * Details the visitor already entered (and verified). The shell throws this form away when the visitor
   * goes Back, so it hands the values back in: nothing has to be retyped and a verified mobile number stays verified.
   */
  @Input() set initial(value: RegistrationDetails | null) {
    // Applied once: the shell hands back every keystroke as a draft, which must not overwrite the form again.
    if (!value || this.initialApplied) {
      return;
    }
    this.initialApplied = true;
    this.form.patchValue({
      firstName: value.firstName,
      lastName: value.lastName,
      mobile: value.mobile,
      company: value.company,
      address: value.address,
      email: value.email,
      country: value.countryId,
      dialCountry: value.dialCountryId || value.countryId,
    }, { emitEvent: false });
    this.dialChosen = !!value.dialCountryId && value.dialCountryId !== value.countryId;
    this.form.get('mobile')?.updateValueAndValidity({ emitEvent: false });
    this.restoredMobile = value.mobileE164 ?? '';
  }

  /**
   * True when the restored values were already verified with a code (they were submitted before). A draft that was
   * only typed and left with Back is NOT verified: it still needs its code.
   */
  @Input() restoredIsVerified = false;

  @Output() detailsSubmitted = new EventEmitter<RegistrationDetails>();
  /** Raised on Back with whatever has been typed so far, so the shell can hand it back (nothing is lost). */
  @Output() back = new EventEmitter<RegistrationDetails>();
  /** Raised as the visitor types, so the shell keeps the entries even when the browser Back button is used. */
  @Output() draftChange = new EventEmitter<RegistrationDetails>();

  private fb = inject(FormBuilder);
  private publicSite = inject(PublicSiteService);
  private toaster = inject(ToasterService);

  isSubmitted = false;
  otpSent = false;
  otpVerified = false;
  resendCountdown = 0;

  private countdownSub?: Subscription;

  // The mobile number verified with a code in this visit to the step.
  private verifiedMobile = '';
  // The mobile number in the values handed back by the shell.
  private restoredMobile = '';

  /** True while the mobile in the form is still the one that was verified: no second code is needed. */
  get alreadyVerified(): boolean {
    const current = this.mobileCheck.e164;
    if (!current) {
      return false;
    }
    const verifiedNow = !!this.verifiedMobile && current === this.verifiedMobile;
    const verifiedBefore = this.restoredIsVerified && !!this.restoredMobile && current === this.restoredMobile;
    return verifiedNow || verifiedBefore;
  }

  private get selectedCountry(): CountryDetail | undefined {
    const id = this.form.get('country')?.value;
    return this._countryDetails.find((c) => c.id === id);
  }

  /** The country whose calling code is chosen in the list in front of the mobile number (the selected country until one is picked). */
  private get dialCountry(): CountryDetail | undefined {
    const id = this.form.get('dialCountry')?.value || this.form.get('country')?.value;
    return this._countryDetails.find((c) => c.id === id);
  }

  /** The mobile as typed, read with the chosen country code (international form when valid). */
  get mobileCheck() {
    return checkMobile(this.form.get('mobile')?.value, this.dialCountry?.isoCode);
  }

  /** "+94" for Sri Lanka etc. */
  get dialCode(): string {
    const code = dialCodeFor(this.dialCountry?.isoCode);
    return code ? '+' + code : '';
  }

  get isSriLankanNumber(): boolean {
    return this.mobileCheck.e164.startsWith('+94');
  }

  get mobilePlaceholder(): string {
    return this.dialCountry?.isoCode?.toUpperCase() === 'LK' ? '77 123 4567' : 'Mobile number';
  }

  /** Tells the visitor where the code will go, before and after asking for it. */
  get otpHint(): string {
    if (this.otpSent) {
      return this.isSriLankanNumber
        ? 'We sent a 6-digit code by SMS. It usually arrives within a minute.'
        : this.otpSentTo
          ? `We sent a 6-digit code to ${this.otpSentTo}. It usually arrives within a minute.`
          : 'We sent a 6-digit code to your email address. It usually arrives within a minute.';
    }
    return this.isSriLankanNumber || !this.mobileCheck.valid
      ? 'We will text a 6-digit code to your mobile number.'
      : 'We will email a 6-digit code (SMS is only used for Sri Lankan numbers). If this number is already registered, the code goes to the email address we have on file for it.';
  }

  private mobileValidator = (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').toString();
    if (raw.trim() === '') {
      return { required: true };
    }
    const check = checkMobile(raw, this.dialCountry?.isoCode);
    return check.valid ? null : { mobile: check.error };
  };

  /** The reason the mobile number was refused, in words. */
  get mobileError(): string {
    const errors = this.form.get('mobile')?.errors;
    return (errors?.['mobile'] as string) || 'Mobile number is required';
  }

  get emailError(): string {
    const errors = this.form.get('email')?.errors;
    return (errors?.['email'] as string) || 'Email address is required';
  }

  form: FormGroup = this.fb.group({
    firstName: ['', nameValidator],
    lastName: ['', nameValidator],
    mobile: ['', this.mobileValidator],
    dialCountry: [''],
    company: [''],
    address: [''],
    email: ['', [Validators.required, emailValidator]],
    country: ['', Validators.required],
    otp: [''],
  });

  /** Shown under the code box when the code was wrong (the toast alone can hide behind the buttons on a phone). */
  otpError = '';
  otpSentTo = '';

  constructor() {
    // The country code follows the country until the visitor picks one; the same digits mean different numbers with a different code,
    // so the mobile number is checked again whenever either changes.
    this.form.get('country')?.valueChanges.subscribe(() => {
      if (!this.dialChosen) {
        this.form.get('dialCountry')?.setValue(this.form.get('country')?.value ?? '', { emitEvent: false });
      }
      this.form.get('mobile')?.updateValueAndValidity();
    });
    this.form.get('dialCountry')?.valueChanges.subscribe(() => {
      this.dialChosen = true;
      this.form.get('mobile')?.updateValueAndValidity();
    });
    // A number typed in full ("+91 98290 06604" or "0091...") picks its own country code in the list and keeps only the national number.
    this.form.get('mobile')?.valueChanges.subscribe((raw) => this.adoptTypedCountryCode(raw));
    this.form.valueChanges.subscribe(() => this.draftChange.emit(this.currentValues()));
  }

  private adoptTypedCountryCode(raw: string | null): void {
    let text = (raw ?? '').trim();

    if (text.startsWith('00')) {
      text = '+' + text.slice(2);
    }
    if (!text.startsWith('+')) {
      return;
    }

    const phone = parsePhoneNumberFromString(text);

    if (!phone) {
      return;
    }

    // Prefer the country the number belongs to; shared codes fall back to the first country with that code. +44 is shared with
    // Guernsey, Jersey and the Isle of Man, which the library sometimes guesses for an ordinary UK mobile: show United Kingdom.
    const preferred = phone.countryCallingCode === '44' ? 'GB' : (phone.country ?? '');
    const owner = this._countryDetails.find((c) => c.isoCode.toUpperCase() === preferred)
      ?? this._countryDetails.find((c) => dialCodeFor(c.isoCode) === phone.countryCallingCode);

    if (!owner) {
      return;
    }

    this.dialChosen = true;
    this.form.get('dialCountry')?.setValue(owner.id, { emitEvent: false });
    this.form.get('mobile')?.setValue(phone.nationalNumber, { emitEvent: false });
    this.form.get('mobile')?.updateValueAndValidity({ emitEvent: false });
  }

  private currentValues(): RegistrationDetails {
    const v = this.form.value;
    return {
      firstName: v.firstName ?? '',
      lastName: v.lastName ?? '',
      mobile: v.mobile ?? '',
      company: v.company ?? '',
      address: v.address ?? '',
      email: v.email ?? '',
      countryId: v.country ?? '',
      mobileE164: this.mobileCheck.e164,
      dialCountryId: v.dialCountry ?? '',
    };
  }

  isDaySelected(id: string): boolean {
    return this.selectedDayIds.includes(id);
  }

  /** Chooses or drops a day. At least one day stays selected. */
  toggleDay(id: string): void {
    const next = this.isDaySelected(id) ? this.selectedDayIds.filter((d) => d !== id) : [...this.selectedDayIds, id];
    if (next.length === 0) {
      return;
    }
    // Keep them in event order so the quote and the checkout see the same list.
    const order = this.availableDays.map((d) => d.id);
    this.daysChange.emit(next.sort((a, b) => order.indexOf(a) - order.indexOf(b)));
  }

  dayLabel(day: QuoteDay): string {
    return new Date(day.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  nameError(control: string, label: string): string {
    const errors = this.form.get(control)?.errors;
    return (errors?.['name'] as string) || `${label} is required`;
  }

  invalid(control: string): boolean {
    const c = this.form.get(control);
    return !!c && c.invalid && (c.touched || this.isSubmitted);
  }

  get canSendOtp(): boolean {
    const email = this.form.get('email');
    // The code costs an SMS or an email, so nothing is sent until the whole form is fit to submit.
    if (!this.form.get('firstName')?.valid || !this.form.get('lastName')?.valid) { return false; }
    const mobile = this.form.get('mobile');
    return !!email?.valid && !!mobile?.valid && !!this.form.get('country')?.valid;
  }

  /** What is still missing before Continue can work. Empty when the step is ready. Continue is off until then, like Send code. */
  get continueProblems(): string[] {
    const list: string[] = [];
    const ok = (name: string) => !!this.form.get(name)?.valid;
    if (!ok('firstName') || !ok('lastName')) { list.push('enter your first and last name'); }
    if (!ok('country')) { list.push('choose your country'); }
    if (!ok('mobile')) { list.push('enter a valid mobile number'); }
    if (!ok('email')) { list.push('enter a valid email address'); }
    if (list.length === 0 && !this.alreadyVerified) {
      if (!this.otpSent) { list.push('press "Send code"'); }
      else if (!ok('otp')) { list.push('enter the 6-digit code'); }
    }
    if (list.length === 0 && this.form.invalid) { list.push('complete the fields marked in red'); }
    return list;
  }

  sendOtp(resend = false): void {
    if (!this.canSendOtp) {
      this.form.get('firstName')?.markAsTouched();
      this.form.get('lastName')?.markAsTouched();
      this.form.get('email')?.markAsTouched();
      this.form.get('mobile')?.markAsTouched();
      this.form.get('country')?.markAsTouched();
      return;
    }
    // A4: the redesigned flow uses the NEW contact-OTP endpoints — the code is
    // sent to the mobile number and (optionally) the email supplied here.
    this.otpError = '';
    this.publicSite.sendContactOtp({ mobileNumber: this.mobileCheck.e164, email: this.form.value.email.trim() }).subscribe({
      next: (res: ResponseResult<string>) => {
        this.otpSentTo = this.isSriLankanNumber ? '' : (res?.data ?? '');
        this.otpSent = true;
        this.otpVerified = false;
        this.form.get('otp')?.setValidators([Validators.required, Validators.minLength(6)]);
        this.form.get('otp')?.updateValueAndValidity();
        this.startResendCountdown();
        this.toaster.success(resend ? 'A new code has been sent.' : 'Verification code sent.');
      },
      error: (err: ErrorResponse) => this.toaster.error(err),
    });
  }

  private startResendCountdown(): void {
    this.countdownSub?.unsubscribe();
    this.resendCountdown = OTP_RESEND_SECONDS;
    this.countdownSub = interval(1000).subscribe(() => {
      if (this.resendCountdown > 0) {
        this.resendCountdown--;
      } else {
        this.countdownSub?.unsubscribe();
      }
    });
  }

  get countdownLabel(): string {
    const m = Math.floor(this.resendCountdown / 60);
    const s = this.resendCountdown % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  submit(): void {
    this.isSubmitted = true;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    if (this.alreadyVerified) {
      // Coming back to this step: the number was verified already (and the session token is still stored).
      this.emitDetails();
      return;
    }
    if (!this.otpSent) {
      this.otpError = 'Press "Send code" and enter the code we send you before continuing.';
      return;
    }
    this.otpError = '';

    this.publicSite
      .verifyContactOtp({ mobileNumber: this.mobileCheck.e164, code: this.form.value.otp })
      .subscribe({
        next: (res: ResponseResult<PublicUserAuthenticatedModel>) => {
          this.otpVerified = true;
          this.otpError = '';
          // Store the returned authToken as the public-site bearer — the token
          // interceptor reads it (via AuthService) for the subsequent authed
          // checkout/pass calls. Same mechanism the legacy OTP verify uses.
          localStorage.setItem(
            appConstant.jwtTokenName,
            JSON.stringify({ bearerToken: res.data.authToken })
          );
          this.verifiedMobile = this.mobileCheck.e164;
          this.emitDetails();
        },
        error: (err: ErrorResponse) => {
          this.otpError = err.errors?.[0]?.value?.[0] || 'That code was not accepted. Check it and try again.';
          this.toaster.error(err);
        },
      });
  }

  private emitDetails(): void {
    const v = this.form.value;
    this.detailsSubmitted.emit({
      firstName: v.firstName,
      lastName: v.lastName,
      mobile: v.mobile.trim(),
      mobileE164: this.mobileCheck.e164,
      company: v.company,
      address: (v.address ?? '').trim(),
      email: v.email.trim(),
      countryId: v.country,
    });
  }

  /** Back: keep what has been typed (not verified yet - only details that were submitted count as verified). */
  onBack(): void {
    const v = this.form.value;
    this.back.emit({
      firstName: v.firstName ?? '',
      lastName: v.lastName ?? '',
      mobile: v.mobile ?? '',
      company: v.company ?? '',
      address: v.address ?? '',
      email: v.email ?? '',
      countryId: v.country ?? '',
      mobileE164: this.mobileCheck.e164,
    });
  }

  ngOnDestroy(): void {
    this.countdownSub?.unsubscribe();
  }
}
