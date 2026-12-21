import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';

/**
 * Sample data for the redesigned visitor-management screens. Presentational only
 * — containers replace these with VisitorRegistrationService / VisitorsService /
 * InvoiceService / LookupsService at integration. Status strings match the live
 * DTOs exactly ('Active' | 'Cancelled' | 'BlackListed').
 */
export type VisitorStatus = 'Active' | 'Cancelled' | 'BlackListed';

export interface VisitorRow {
  [key: string]: unknown;
  visitorId: string;
  registrationId: string;
  fullName: string;
  idNumber: string;
  mobile: string;
  country: string;
  status: VisitorStatus;
}

export interface VisitorProfile {
  visitorId: string;
  firstName: string;
  lastName: string;
  idNumber: string;
  mobile: string;
  country: string;
  company: string;
  email: string;
  address: string;
  status: VisitorStatus;
  profileImageUrl: string | null;
}

export interface PassSchedule {
  passCategory: string;
  method: string; // 'Online' | 'Counter — [name]'
  registrationDate: string;
  passDates: string[];
  invoicedAmount: number | null;
}

export interface VisitorAttachment {
  id: string;
  url: string | null;
  docType: string;
  uploadedDate: string;
}

export type ActivityType = 'registration' | 'cancellation' | 'blacklist' | 'blacklist-removal' | 'pass';
export interface VisitorActivity {
  type: ActivityType;
  label: string;
  timestamp: string;
}

export interface CancelSchedule {
  id: string;
  dateLabel: string;
  status: string;
  passGenerated: boolean;
}

export const VISITOR_STATUS_OPTIONS: AppSelectOption[] = [
  { label: 'Active', value: 'Active' },
  { label: 'Cancelled', value: 'Cancelled' },
  { label: 'Blacklisted', value: 'BlackListed' },
];

export const SAMPLE_COUNTRIES = [
  'Sri Lanka', 'India', 'Thailand', 'United Arab Emirates', 'United States', 'Singapore', 'China',
];

export const SAMPLE_VISITORS: VisitorRow[] = [
  { visitorId: 'v1', registrationId: 'r1', fullName: 'Amara Wickramasinghe', idNumber: '199034500789', mobile: '+94 77 123 4567', country: 'Sri Lanka', status: 'Active' },
  { visitorId: 'v2', registrationId: 'r2', fullName: 'Rajesh Kumar', idNumber: 'M4587213', mobile: '+91 98 7654 3210', country: 'India', status: 'Active' },
  { visitorId: 'v3', registrationId: 'r3', fullName: 'Somchai Prasit', idNumber: 'AA9921034', mobile: '+66 81 234 5678', country: 'Thailand', status: 'Cancelled' },
  { visitorId: 'v4', registrationId: 'r4', fullName: 'Fatima Al-Nuaimi', idNumber: 'UAE7788221', mobile: '+971 50 112 2334', country: 'United Arab Emirates', status: 'BlackListed' },
  { visitorId: 'v5', registrationId: 'r5', fullName: 'Nimali Perera', idNumber: '198845600123', mobile: '+94 71 998 7766', country: 'Sri Lanka', status: 'Active' },
];

export const SAMPLE_PROFILE: VisitorProfile = {
  visitorId: 'v1',
  firstName: 'Amara',
  lastName: 'Wickramasinghe',
  idNumber: '199034500789',
  mobile: '+94 77 123 4567',
  country: 'Sri Lanka',
  company: 'Ceylon Gems Ltd',
  email: 'amara@gem.lk',
  address: '42 Galle Road, Colombo 03',
  status: 'Active',
  profileImageUrl: null,
};

export const SAMPLE_PASSES: PassSchedule[] = [
  { passCategory: 'Local Buyer', method: 'Online', registrationDate: '2026-06-14T09:24:00', passDates: ['2026-07-25', '2026-07-26'], invoicedAmount: 5000 },
  { passCategory: 'Local Buyer', method: 'Counter — Main Entrance', registrationDate: '2026-07-25T10:02:00', passDates: ['2026-07-25'], invoicedAmount: 2500 },
];

export const SAMPLE_ID_ATTACHMENTS: VisitorAttachment[] = [
  { id: 'a1', url: null, docType: 'NIC — front', uploadedDate: '2026-06-14' },
  { id: 'a2', url: null, docType: 'NIC — back', uploadedDate: '2026-06-14' },
];
export const SAMPLE_OTHER_ATTACHMENTS: VisitorAttachment[] = [
  { id: 'a3', url: null, docType: 'Business card', uploadedDate: '2026-06-14' },
];

export const SAMPLE_ACTIVITIES: VisitorActivity[] = [
  { type: 'registration', label: 'Registered for 25 – 26 Jul 2026 (Local Buyer)', timestamp: '2026-06-14T09:24:00' },
  { type: 'pass', label: 'Pass generated for 25 Jul 2026', timestamp: '2026-07-25T10:05:00' },
  { type: 'cancellation', label: 'Registration cancelled for 26 Jul 2026', timestamp: '2026-07-25T14:40:00' },
  { type: 'blacklist', label: 'Marked as blacklisted — reason: duplicate identity', timestamp: '2026-07-26T08:15:00' },
  { type: 'blacklist-removal', label: 'Removed from blacklist', timestamp: '2026-07-26T11:00:00' },
];

export const SAMPLE_CANCEL_SCHEDULES: CancelSchedule[] = [
  { id: 's1', dateLabel: '25 Jul 2026', status: 'Pass generated', passGenerated: true },
  { id: 's2', dateLabel: '26 Jul 2026', status: 'Registered', passGenerated: false },
];
