// =============================================================================
// Checkpoint B2 — self-registration KIOSK frontend contract models.
//
// These mirror the .NET kiosk DTOs (base route /api/kiosk). Property casing
// follows the JSON the API returns (camelCase). Additive — nothing here is
// shared with the admin shell or the public /register wizard.
// =============================================================================

/** GET /api/kiosk/config (anonymous): does this kiosk need provisioning, or is it open mode? */
export interface KioskConfig {
  /** True => the kiosk must be provisioned with a one-time code (device auth enforced). */
  requireDeviceAuth: boolean;
  /** Open mode only: the event/counter the server resolved. */
  eventId?: string | null;
  counterId?: string | null;
  /** Open mode only: why the event/counter could not be resolved. */
  problem?: string | null;
}

/** GET /api/kiosk/me: the identity the server resolved for this kiosk. */
export interface KioskIdentity {
  deviceId: string;
  counterId: string;
  eventId: string;
  openMode: boolean;
}

/** Result of POST /api/kiosk/provision (device provisioning, anonymous). */
export interface KioskProvisionResult {
  /** Raw device token — returned ONCE; persisted in localStorage. */
  deviceToken: string;
  deviceName: string;
  counterId: string;
  eventId: string;
}

/**
 * On-screen/print pass view returned by the kiosk once a registration is
 * finalised (mirrors the backend PassViewDto). Used to render the badge.
 */
export interface KioskPassView {
  registrationId: string;
  eventName: string;
  visitorFirstName: string;
  visitorLastName: string;
  passCategoryName: string;
  passToken: string;
  referenceNumber: string;
  eventDates: string[];
}

/** Result of POST /api/kiosk/registrations (multipart). */
export interface KioskRegistrationResult {
  registrationId: string;
  visitorId: string;
  invoiceId: string;
  amount: number;
  requiresPayment: boolean;
  /** Present only when finalised inline (zero-fee); otherwise null. */
  pass?: KioskPassView | null;
}

/** Result of POST /api/kiosk/registrations/{invoiceId}/terminal/start. */
export interface KioskTerminalSession {
  sessionId: string;
  invoiceId: string;
  amount: number;
}

/** Card-terminal lifecycle statuses returned by the status poll. */
export type KioskTerminalStatusValue =
  | 'Pending'
  | 'Approved'
  | 'Declined'
  | 'TimedOut'
  | 'Cancelled';

/** Result of GET …/terminal/{sessionId}/status. */
export interface KioskTerminalStatus {
  status: KioskTerminalStatusValue;
  registrationFinalised: boolean;
  /** Present once the status poll finalises the registration (Approved); else null. */
  pass?: KioskPassView | null;
}

/** Body for POST …/staff-assist-payment. */
export interface KioskStaffAssistPaymentModel {
  referenceNumber: string;
  lastFourDigitsOfCard?: string | null;
  /** A staff member must sign in to record a payment by hand; the server checks the account and permission. */
  staffUserName: string;
  staffPassword: string;
}

/** Result of POST …/staff-assist-payment (always finalises). */
export interface KioskStaffAssistResult {
  pass?: KioskPassView | null;
}

/**
 * A selectable visitor type shown on the kiosk Type step. Built from a public
 * pass category (GET /api/public/events/{eventId}/pass-categories) — the same
 * contract the /register wizard consumes.
 */
export interface KioskVisitorType {
  /** Backend pass-category id (GUID). */
  id: string;
  name: string;
  description: string;
  /** Short access tag, e.g. "Common Pass". */
  tag: string;
  /** Display fee, e.g. "LKR 5,000" or "Complimentary". */
  fee: string;
  /** Numeric rate (0 when complimentary). */
  rate: number;
  isComplimentary: boolean;
  /** Foreign - Buyer: Sri Lanka is not offered as the country (a Sri Lankan resident takes the Visitor pass). */
  foreignOnly?: boolean;
}

/** Visitor identity document type. */
export type KioskIdentityType = 'NIC' | 'Passport';

/** Collected visitor details (kiosk Details step). */
export interface KioskVisitorDetails {
  firstName: string;
  lastName: string;
  mobileNumber: string;
  companyName: string;
  email: string;
  address: string;
  /** Country id (GUID) from the countries lookup. */
  countryId: string;
}

/** Collected identity (kiosk ID step). */
export interface KioskIdentityCapture {
  identityType: KioskIdentityType;
  idNumber: string;
}

/**
 * Payment sub-states rendered on the Pay step while the fake card terminal
 * runs. `form` = ready to tap; the rest mirror the terminal status plus a
 * staff-assist reference-entry mode.
 */
export type KioskPaymentState =
  | 'form'
  | 'waiting'
  | 'approved'
  | 'declined'
  | 'timeout'
  | 'cancelled'
  | 'staff-assist';
