import { AbstractControl, ValidationErrors } from '@angular/forms';
import { getCountryCallingCode, parsePhoneNumberFromString, CountryCode } from 'libphonenumber-js';

/**
 * Contact-detail checks for the registration form. They mirror the API (Facets.SharedKernal ContactValidation):
 * the form only saves a round trip, the API is the rule, so keep the two in step.
 */

// A domain with a dot and a top-level domain: "a@b" is not an email address.
const EMAIL_PATTERN =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

export const EMAIL_ERROR = 'Enter a valid email address, for example name@example.com';

export function isValidEmail(value: string | null | undefined): boolean {
  const v = (value ?? '').trim();
  return v.length > 0 && v.length <= 254 && !v.includes('..') && EMAIL_PATTERN.test(v);
}

export function emailValidator(control: AbstractControl): ValidationErrors | null {
  const v = (control.value ?? '').toString().trim();
  return v === '' || isValidEmail(v) ? null : { email: EMAIL_ERROR };
}

export interface MobileCheck {
  valid: boolean;
  /** International format, e.g. +94771234567 (only when valid). */
  e164: string;
  error: string;
}

/** The country calling code of an ISO country ("LK" -> "94"), or '' when unknown. */
export function dialCodeFor(iso: string | null | undefined): string {
  try {
    return iso ? getCountryCallingCode(iso.toUpperCase() as CountryCode) : '';
  } catch {
    return '';
  }
}

/**
 * Checks what the visitor typed as a mobile number. Numbers without a "+" are read as national numbers of the country whose code
 * is chosen in the country-code list (Sri Lanka when none is chosen yet). The code is the visitor's own choice: a buyer may live in
 * one country and use a number from another.
 */
export function checkMobile(raw: string | null | undefined, iso: string | null | undefined): MobileCheck {
  const fail = (error: string): MobileCheck => ({ valid: false, e164: '', error });
  let text = (raw ?? '').trim();

  if (text === '') {
    return fail('Mobile number is required');
  }
  if (/[^0-9+\s\-().]/.test(text)) {
    return fail('Enter a valid mobile number using digits only');
  }
  if (text.startsWith('00')) {
    text = '+' + text.slice(2);
  }

  const region = (iso ? iso.toUpperCase() : 'LK') as CountryCode;
  const phone = parsePhoneNumberFromString(text, text.startsWith('+') ? undefined : region);

  if (!phone || !phone.isPossible()) {
    return fail('Enter a valid mobile number for the chosen country code');
  }
  // Codes are sent by SMS to Sri Lankan numbers, so these have to be mobile numbers (07X XXX XXXX).
  if (phone.countryCallingCode === '94' && !/^7\d{8}$/.test(phone.nationalNumber)) {
    return fail('Enter a valid Sri Lankan mobile number, for example 077 123 4567');
  }
  return { valid: true, e164: phone.number, error: '' };
}

/** Sri Lankan NIC structure: old format YY + day-of-year + 4 digits + V/X; new format YYYY + day-of-year + 5 digits. */
export function sriLankanNicError(value: string): string {
  const nic = value.trim();
  const old = /^(\d{2})(\d{3})\d{4}[VvXx]$/.exec(nic);
  const current = /^(\d{4})(\d{3})\d{5}$/.exec(nic);
  const match = old ?? current;

  if (!match) {
    return 'Enter a valid NIC: 9 digits followed by V or X, or 12 digits';
  }
  const day = parseInt(match[2], 10);
  // 001-366 for men, 501-866 for women: anything else (for example 000000000V) is not an NIC.
  if (!((day >= 1 && day <= 366) || (day >= 501 && day <= 866))) {
    return 'This NIC number is not valid (check the digits after the birth year)';
  }
  if (current) {
    const year = parseInt(current[1], 10);
    if (year < 1900 || year > new Date().getFullYear()) {
      return 'This NIC number is not valid (check the birth year)';
    }
  }
  return '';
}
