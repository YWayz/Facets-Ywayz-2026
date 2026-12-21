import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';

/**
 * The five steps of the redesigned public registration wizard.
 *
 * A4: the order follows the approved A2 backend flow — identity is collected
 * BEFORE payment (the checkout endpoint takes the identity files and creates the
 * registration first, then payment is initiated against the resulting invoice).
 */
export enum RegistrationStep {
  VisitorType = 0,
  Details = 1,
  Identity = 2,
  Payment = 3,
  Pass = 4,
}

export const REGISTRATION_STEP_LABELS = ['Visitor Type', 'Details', 'Identity', 'Payment', 'Your Pass'];

/**
 * A selectable visitor type shown in Step 1. Built from a backend pass category
 * (GET /api/public/events/{eventId}/pass-categories).
 */
export interface VisitorType {
  /** Backend pass-category id (GUID). */
  id: string;
  /** Rate per day (or per person for a flat rate) as a number; 0 when complimentary. */
  rate: number;
  name: string;
  description: string;
  /** Short access tag shown in the corner badge, e.g. "Common Pass". */
  tag: string;
  /** Display fee, e.g. "LKR 5,000" or "Complimentary". This is the RATE, not the total (see PriceQuote). */
  fee: string;
  /** What the fee is per: "per day" for a per-day rate, "per person" for a flat rate. */
  feeUnit: string;
  badgeVariant: AppBadgeVariant;
  isComplimentary: boolean;
  requiresInviteCode: boolean;
  /** Sri Lanka is not offered as the country for this pass (Foreign - Buyer). */
  foreignOnly?: boolean;
}

// ============================================================================
// Backend contract models (A1–A4). Mirror the .NET DTOs; property casing follows
// the JSON the API returns (camelCase).
// ============================================================================

/** One rate/charge row for a pass category (PassCategorySettingsDto). */
export interface PublicPassCategorySettings {
  id: string;
  passCategoryId: string;
  isChargeable: boolean;
  rate: number;
  discountedRate: number;
  applyEarlyRegistrationDiscountedRate: boolean;
  applyOnlineRegistrationDiscountedRate: boolean;
  applyEntireEventDiscountedRate: boolean;
  earlyRegistrationDiscountedRateValidUntil?: string | null;
  rateType: string;
}

/** Public pass category list item (PassCategoryDto). */
export interface PublicPassCategoryDto {
  id: string;
  eventId: string;
  name: string;
  description?: string | null;
  visitorPassCategoryType: string | number;
  color: string;
  isDefault: boolean;
  passTypeName?: string | null;
  passCategorySettings?: PublicPassCategorySettings[] | null;
  passCategoryPavilionSettings?: unknown[] | null;
  /** True for the Foreign - Buyer pass: not for visitors who live in Sri Lanka. */
  foreignOnly?: boolean;
}

/** GET public/events/{eventId}/pass-categories/{id}/quote: what the visitor would really pay now (PriceQuoteDto). */
export interface PriceQuote {
  amount: number;
  currency: string;
  /** How many event days the registration covers (days still ahead). */
  days: number;
  isComplimentary: boolean;
  /** The event days still ahead, with the ones this quote covers marked (null when the event has no dates). */
  availableDays?: QuoteDay[] | null;
  /** What the chosen pavilion sessions add (already included in amount). */
  pavilionAmount?: number;
}

/** A pavilion session a visitor can add (GET public/events/{id}/pass-categories/{id}/pavilions). */
export interface PavilionSessionOption {
  id: string;
  eventDateId: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  seatsLeft: number;
}

/** A pavilion open to the chosen pass type, with the rate that pass type pays per session. */
export interface PavilionOption {
  pavilionId: string;
  name: string;
  rate: number;
  sessions: PavilionSessionOption[];
}

export interface QuoteDay {
  id: string;
  date: string;
  selected: boolean;
}

/** GET lookups/countries/detailed item: the ISO code ties the mobile number to the country. */
export interface CountryDetail {
  id: string;
  name: string;
  isoCode: string;
}

/** Result of POST /registrations/checkout (CheckoutCreatedDto). */
export interface CheckoutResult {
  registrationId: string;
  visitorId: string;
  invoiceId: string;
  amount: number;
  requiresPayment: boolean;
  /** True when the visitor chose Pay at Event: registered, nothing paid yet, no pass until the counter takes the payment. */
  payAtEvent?: boolean;
}

/** Result of POST /registrations/checkout/{invoiceId}/pay (PaymentGatewayRedirect). */
export interface PaymentGatewayRedirect {
  redirectUrl: string;
}

/** On-screen pass view, GET /registrations/{registrationId}/pass (PassViewDto). */
export interface PassView {
  registrationId: string;
  eventName: string;
  visitorFirstName: string;
  visitorLastName: string;
  passCategoryName: string;
  passToken: string;
  referenceNumber: string;
  eventDates: string[];
  /** Visitor's country name (null if unknown). */
  countryName?: string | null;
  /** Amount actually paid in LKR; null/absent for a free pass. */
  amountPaid?: number | null;
}

/** Body for POST /otp-manager/contact/send. */
export interface GenerateContactOtpModel {
  mobileNumber: string;
  email?: string | null;
}

/** Body for POST /otp-manager/contact/verify. */
export interface VerifyContactOtpModel {
  mobileNumber: string;
  code: string;
}

/** Collected Step 2 (Details) data passed up from the details form. */
export interface RegistrationDetails {
  firstName: string;
  lastName: string;
  mobile: string;
  company: string;
  /** Optional postal address (the old online form collected it). */
  address?: string;
  email: string;
  /** Country id (GUID) selected from the countries lookup. */
  countryId: string;
  /** Mobile number in international format (+94771234567), as verified with the code. */
  mobileE164?: string;
  /** The country whose calling code was chosen in the country-code list in front of the mobile number. */
  dialCountryId?: string;
  /** Ids of the event days chosen (empty = all remaining days). */
  eventDateIds?: string[];
}
