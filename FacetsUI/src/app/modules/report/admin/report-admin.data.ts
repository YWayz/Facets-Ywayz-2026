import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';

/**
 * Representative sample data for the redesigned Reports screens. Presentational
 * only — containers replace these with ReportService + LookupsService data and
 * wire Excel export through core ExcelService at integration. Shapes mirror the
 * real DTOs: VisitorReportModel / AttendanceReportModel (visitor rows) and
 * CollectionReportModel (card/cash breakdown — the live model, not the
 * commented-out date-wise matrix).
 */

export interface VisitorReportRow {
  [key: string]: unknown;
  fullName: string;
  identification: string;
  country: string;
  passCategory: string;
  mobileNo: string;
  email: string;
  company: string;
  status: string; // 'Active' | 'BlackListed'
}

export interface CollectionRow {
  description: string;
  cardCount: number;
  cardAmount: number;
  cashCount: number;
  cashAmount: number;
  totalCount: number;
  amount: number;
  isTotal?: boolean;
}

export interface EventDateChip {
  id: string;
  label: string; // e.g. "25 Jul"
  selected: boolean;
}

export const SAMPLE_EVENT_DATES: EventDateChip[] = [
  { id: 'd1', label: '25 Jul', selected: true },
  { id: 'd2', label: '26 Jul', selected: true },
];

export const COUNTRY_OPTIONS: AppSelectOption[] = [
  { label: 'Sri Lanka', value: 'LK' },
  { label: 'India', value: 'IN' },
  { label: 'Thailand', value: 'TH' },
  { label: 'United Arab Emirates', value: 'AE' },
  { label: 'United States', value: 'US' },
];

export const PASS_CATEGORY_OPTIONS: AppSelectOption[] = [
  { label: 'Local Visitor', value: 'pc1' },
  { label: 'Foreign Visitor', value: 'pc2' },
  { label: 'Local Buyer', value: 'pc3' },
  { label: 'Foreign Buyer', value: 'pc4' },
  { label: 'Assocify Member', value: 'pc5' },
];

export const STATUS_OPTIONS: AppSelectOption[] = [
  { label: 'Active', value: 'Active' },
  { label: 'Blacklisted', value: 'BlackListed' },
];

export const COUNTER_OPTIONS: AppSelectOption[] = [
  { label: 'Main Entrance', value: 'c1' },
  { label: 'Hall B Desk', value: 'c2' },
  { label: 'VIP Lounge', value: 'c3' },
];

export const REGISTRATION_USER_OPTIONS: AppSelectOption[] = [
  { label: 'Nethmi Fernando', value: 'u3' },
  { label: 'Kasun Jayasuriya', value: 'u4' },
];

export const PERIOD_OPTIONS: AppSelectOption[] = [
  { label: 'All', value: 'all' },
  { label: 'Specific date', value: 'specific' },
  { label: 'Date range', value: 'range' },
];

// Collection period is on payment date — Specific / Range only (no "All").
export const COLLECTION_PERIOD_OPTIONS: AppSelectOption[] = [
  { label: 'Specific date', value: 'specific' },
  { label: 'Date range', value: 'range' },
];

export const SAMPLE_VISITORS: VisitorReportRow[] = [
  { fullName: 'Amara Wickramasinghe', identification: '199034500789', country: 'Sri Lanka', passCategory: 'Local Buyer', mobileNo: '+94 77 123 4567', email: 'amara@gem.lk', company: 'Ceylon Gems Ltd', status: 'Active' },
  { fullName: 'Rajesh Kumar', identification: 'M4587213', country: 'India', passCategory: 'Foreign Buyer', mobileNo: '+91 98 7654 3210', email: 'rajesh@kumargems.in', company: 'Kumar Gems', status: 'Active' },
  { fullName: 'Somchai Prasit', identification: 'AA9921034', country: 'Thailand', passCategory: 'Foreign Visitor', mobileNo: '+66 81 234 5678', email: 'somchai@example.th', company: 'Bangkok Jewels', status: 'Active' },
  { fullName: 'Fatima Al-Nuaimi', identification: 'UAE7788221', country: 'United Arab Emirates', passCategory: 'Foreign Buyer', mobileNo: '+971 50 112 2334', email: 'fatima@dubaigems.ae', company: 'Dubai Gem House', status: 'BlackListed' },
  { fullName: 'Nimali Perera', identification: '198845600123', country: 'Sri Lanka', passCategory: 'Local Visitor', mobileNo: '+94 71 998 7766', email: 'nimali@example.lk', company: '—', status: 'Active' },
];

export const SAMPLE_COLLECTION: CollectionRow[] = [
  { description: 'Online registrations', cardCount: 42, cardAmount: 294000, cashCount: 0, cashAmount: 0, totalCount: 42, amount: 294000 },
  { description: 'Live — Main Entrance', cardCount: 18, cardAmount: 90000, cashCount: 26, cashAmount: 130000, totalCount: 44, amount: 220000 },
  { description: 'Live — Hall B Desk', cardCount: 9, cardAmount: 45000, cashCount: 12, cashAmount: 60000, totalCount: 21, amount: 105000 },
  { description: 'Total Registrations', cardCount: 69, cardAmount: 429000, cashCount: 38, cashAmount: 190000, totalCount: 107, amount: 619000, isTotal: true },
];
