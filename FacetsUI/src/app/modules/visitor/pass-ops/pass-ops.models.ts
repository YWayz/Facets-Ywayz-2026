import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';

/** One selectable event date in the pass-generation date pill row. */
export interface EventDatePill {
  id: string;
  /** Short display label, e.g. "Jan 04". */
  label: string;
}

/** A visitor row in the pass-generation list. */
export interface PassGenVisitorRow {
  visitorId: string;
  attendanceScheduleId: string;
  registrationId: string;
  fullName: string;
  idNumber: string;
  mobile: string;
  passCategory: string;
  status: string;
  passGenerated: boolean;
}

/** Status → badge variant used across the pass-ops list + detail. */
export function statusVariant(status: string): AppBadgeVariant {
  switch ((status || '').toLowerCase()) {
    case 'active':
      return 'success';
    case 'cancelled':
      return 'error';
    case 'blacklisted':
      return 'muted';
    default:
      return 'info';
  }
}

/** Visitor registration detail shown before generating a pass. */
export interface VisitorRegistrationDetail {
  visitorId: string;
  attendanceScheduleId: string;
  fullName: string;
  firstName: string;
  lastName: string;
  idNumber: string;
  mobile: string;
  country: string;
  company?: string;
  email?: string;
  address?: string;
  profileImageUrl?: string;
  passCategory: string;
  passCategoryVariant: AppBadgeVariant;
  passDates: string[];
  registrationMethod: string;
  registrationDateTime: string;
  isChargeable: boolean;
  paymentMethod?: string;
  paidAmount?: string;
  idImageUrl?: string;
  otherAttachments: string[];
  passAlreadyGenerated: boolean;
  status: string;
}

/** Result returned from blacklist-dialog. */
export interface BlacklistResult {
  confirmed: true;
  option: 'all' | 'until';
  untilDate?: Date;
}

/** Structured verification result. Reasons come from the signed-QR backend
 *  once live; a generic invalid is shown until then. */
export interface PassVerificationResult {
  valid: boolean;
  fullName?: string;
  idNumber?: string;
  passCategory?: string;
  validForDate?: string;
  reason?: string;
}
