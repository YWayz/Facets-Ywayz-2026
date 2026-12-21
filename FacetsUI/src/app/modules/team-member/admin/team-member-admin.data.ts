import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';

/**
 * Sample data for the redesigned team-member screens. Presentational only —
 * containers wire EventTeamMemberService / TeamMemberService / LookupsService at
 * integration. Status strings match the live DTOs.
 */
export type TeamMemberStatus = 'Active' | 'Cancelled' | 'BlackListed';

export interface TeamMemberRow {
  [key: string]: unknown;
  id: string;
  fullName: string;
  idNumber: string;
  passCategory: string;
  status: TeamMemberStatus;
}

export interface TeamMemberProfile {
  id: string;
  title: string;
  firstName: string;
  lastName: string;
  passCategory: string;
  idNumber: string;
  country: string;
  mobile: string;
  email: string;
  address: string;
  status: TeamMemberStatus;
  profileImageUrl: string | null;
}

export interface TmAttachment {
  id: string;
  url: string | null;
  docType: string;
  uploadedDate: string;
}

export type TmActivityType = 'registration' | 'cancellation' | 'pass';
export interface TmActivity {
  type: TmActivityType;
  label: string;
  timestamp: string;
}

export const TITLE_OPTIONS: AppSelectOption[] = ['Mr', 'Mrs', 'Ms', 'Miss', 'Dr'].map((t) => ({ label: t, value: t }));
export const ID_TYPE_OPTIONS: AppSelectOption[] = [
  { label: 'NIC', value: 'nic' },
  { label: 'Passport', value: 'passport' },
];
export const TM_STATUS_OPTIONS: AppSelectOption[] = [
  { label: 'Active', value: 'Active' },
  { label: 'Cancelled', value: 'Cancelled' },
];
export const TM_PASS_CATEGORY_OPTIONS: AppSelectOption[] = [
  { label: 'Organising Committee', value: 'tc1' },
  { label: 'Security', value: 'tc2' },
  { label: 'Hospitality', value: 'tc3' },
  { label: 'Media', value: 'tc4' },
];
export const TM_COUNTRY_OPTIONS: AppSelectOption[] = [
  'Sri Lanka', 'India', 'United Arab Emirates', 'Singapore',
].map((c) => ({ label: c, value: c }));

export const SAMPLE_TEAM_MEMBERS: TeamMemberRow[] = [
  { id: 't1', fullName: 'Dinesh Rathnayake', idNumber: '198512300456', passCategory: 'Organising Committee', status: 'Active' },
  { id: 't2', fullName: 'Priya Sharma', idNumber: 'N8823145', passCategory: 'Media', status: 'Active' },
  { id: 't3', fullName: 'Ahmed Hassan', idNumber: 'UAE5566778', passCategory: 'Security', status: 'Cancelled' },
  { id: 't4', fullName: 'Kavya Menon', idNumber: '199745600891', passCategory: 'Hospitality', status: 'Active' },
];

export const SAMPLE_TM_PROFILE: TeamMemberProfile = {
  id: 't1',
  title: 'Mr',
  firstName: 'Dinesh',
  lastName: 'Rathnayake',
  passCategory: 'Organising Committee',
  idNumber: '198512300456',
  country: 'Sri Lanka',
  mobile: '+94 77 555 1212',
  email: 'dinesh@facets.lk',
  address: '18 Temple Road, Kandy',
  status: 'Active',
  profileImageUrl: null,
};

export const SAMPLE_TM_ID_ATTACHMENTS: TmAttachment[] = [
  { id: 'ta1', url: null, docType: 'NIC — front', uploadedDate: '2026-06-10' },
];
export const SAMPLE_TM_OTHER_ATTACHMENTS: TmAttachment[] = [
  { id: 'ta2', url: null, docType: 'Appointment letter', uploadedDate: '2026-06-10' },
];

export const SAMPLE_TM_ACTIVITIES: TmActivity[] = [
  { type: 'registration', label: 'Assigned to FACETS Sri Lanka 2026 (Organising Committee)', timestamp: '2026-06-10T11:00:00' },
  { type: 'pass', label: 'Pass generated', timestamp: '2026-07-24T09:30:00' },
  { type: 'cancellation', label: 'Removed from FACETS Colombo Preview 2026', timestamp: '2026-07-01T16:20:00' },
];
