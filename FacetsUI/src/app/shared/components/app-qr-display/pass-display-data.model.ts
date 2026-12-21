/**
 * The display-layer view of a generated pass. Deliberately knows nothing about
 * signing or verification — the backend produces `qrPayload` (the raw signed
 * JWT string) already formed; this component only renders it.
 */
export interface PassDisplayData {
  ref: string;
  visitorName: string;
  organisation?: string;
  passCategory: string;
  eventName: string;
  eventDates: string;
  venue: string;
  country: string;
  validDates: string[];
  zoneAccess: string[];
  qrPayload: string;
  isPaid: boolean;
  paymentMethod?: string;
  amountPaid?: string;
  isComplimentary: boolean;
}
