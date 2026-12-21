/**
 * Sample data for the redesigned event-configuration screens. Presentational
 * only — containers replace these with the real services (PassCategory /
 * PassCategorySettings / RegistrationCounter / Pavilion / EventSettings) at
 * integration. Shapes and enum string values mirror the live DTOs exactly so
 * the pricing / status logic behaves identically.
 */

// ---- Pass categories (PassCategoryModel) ----
export interface PassCategoryRow {
  [key: string]: unknown;
  id: string;
  name: string;
  description: string;
  passTypeName: 'Visitor' | 'Team Member';
  /** Visitor rows only: 'CommonPass' | 'PerDayPass'. */
  visitorPassCategoryType: 'CommonPass' | 'PerDayPass' | null;
  isDefault: boolean;
  color: string;
}

export const SAMPLE_PASS_CATEGORIES: PassCategoryRow[] = [
  { id: 'pc1', name: 'Foreign Buyer', description: 'Overseas trade buyers', passTypeName: 'Visitor', visitorPassCategoryType: 'CommonPass', isDefault: true, color: '#C9A84C' },
  { id: 'pc2', name: 'Foreign Visitor', description: 'Overseas general visitors', passTypeName: 'Visitor', visitorPassCategoryType: 'PerDayPass', isDefault: true, color: '#8C9080' },
  { id: 'pc3', name: 'Local Visitor', description: 'Sri Lankan visitors', passTypeName: 'Visitor', visitorPassCategoryType: 'PerDayPass', isDefault: true, color: '#22C55E' },
  { id: 'pc4', name: 'Member', description: 'Assocify members', passTypeName: 'Visitor', visitorPassCategoryType: 'CommonPass', isDefault: true, color: '#3B82F6' },
  { id: 'pc5', name: 'VIP Guest', description: 'Invited dignitaries', passTypeName: 'Visitor', visitorPassCategoryType: 'CommonPass', isDefault: false, color: '#E8C96A' },
  { id: 'pc6', name: 'Organising Committee', description: 'Event staff', passTypeName: 'Team Member', visitorPassCategoryType: null, isDefault: false, color: '#F59E0B' },
];

// ---- Pass rates (PassCategoryRatesModel) ----
export interface PassRateRow {
  [key: string]: unknown;
  id: string;
  passCategoryId: string;
  passCategoryName: string;
  isChargeable: boolean;
  rateType: 'PerDayRate' | 'FlatRate';
  rate: number;
  discountedRate: number;
  applyEarlyRegistrationDiscountedRate: boolean;
  applyOnlineRegistrationDiscountedRate: boolean;
  applyEntireEventDiscountedRate: boolean;
}

export const SAMPLE_PASS_RATES: PassRateRow[] = [
  { id: 'r1', passCategoryId: 'pc1', passCategoryName: 'Foreign Buyer', isChargeable: true, rateType: 'FlatRate', rate: 5000, discountedRate: 3500, applyEarlyRegistrationDiscountedRate: true, applyOnlineRegistrationDiscountedRate: true, applyEntireEventDiscountedRate: false },
  { id: 'r2', passCategoryId: 'pc2', passCategoryName: 'Foreign Visitor', isChargeable: true, rateType: 'PerDayRate', rate: 2000, discountedRate: 1500, applyEarlyRegistrationDiscountedRate: false, applyOnlineRegistrationDiscountedRate: true, applyEntireEventDiscountedRate: true },
  { id: 'r3', passCategoryId: 'pc3', passCategoryName: 'Local Visitor', isChargeable: false, rateType: 'PerDayRate', rate: 0, discountedRate: 0, applyEarlyRegistrationDiscountedRate: false, applyOnlineRegistrationDiscountedRate: false, applyEntireEventDiscountedRate: false },
  { id: 'r4', passCategoryId: 'pc4', passCategoryName: 'Member', isChargeable: false, rateType: 'PerDayRate', rate: 0, discountedRate: 0, applyEarlyRegistrationDiscountedRate: false, applyOnlineRegistrationDiscountedRate: false, applyEntireEventDiscountedRate: false },
];

// ---- Registration counters (RegistrationCounterModel) ----
export type CounterType = 'RegistrationAndPayment' | 'RegistrationOnly' | 'PaymentOnly';
export const COUNTER_TYPE_LABEL: Record<CounterType, string> = {
  RegistrationAndPayment: 'Registration and Payment',
  RegistrationOnly: 'Registration Only',
  PaymentOnly: 'Payment Only',
};

export interface CounterRow {
  [key: string]: unknown;
  id: string;
  name: string;
  description: string;
  counterType: CounterType;
  isLocked: boolean;
  userName: string | null;
}

export const SAMPLE_COUNTERS: CounterRow[] = [
  { id: 'c1', name: 'Main Entrance', description: 'Ground floor lobby', counterType: 'RegistrationAndPayment', isLocked: true, userName: 'Nethmi Fernando' },
  { id: 'c2', name: 'Hall B Desk', description: 'Buyer hall registration', counterType: 'RegistrationOnly', isLocked: false, userName: null },
  { id: 'c3', name: 'Payment Kiosk', description: 'Card & cash payments', counterType: 'PaymentOnly', isLocked: false, userName: null },
];

// ---- Pavilions (PavilionModel) ----
export interface PavilionRow {
  [key: string]: unknown;
  id: string;
  name: string;
  numberOfSession: number;
  status: 'Active' | 'Inactive';
}

export const SAMPLE_PAVILIONS: PavilionRow[] = [
  { id: 'pv1', name: 'Gem Pavilion', numberOfSession: 4, status: 'Active' },
  { id: 'pv2', name: 'Jewellery Hall', numberOfSession: 2, status: 'Active' },
  { id: 'pv3', name: 'Machinery Zone', numberOfSession: 0, status: 'Inactive' },
];

// Pavilion rate grid (pass-category-pavilion-settings — Visitor categories only).
export interface PavilionRateRow {
  passCategoryId: string;
  passCategoryName: string;
  pavilionRate: number;
}
export const SAMPLE_PAVILION_RATES: PavilionRateRow[] = [
  { passCategoryId: 'pc1', passCategoryName: 'Foreign Buyer', pavilionRate: 1500 },
  { passCategoryId: 'pc2', passCategoryName: 'Foreign Visitor', pavilionRate: 1000 },
  { passCategoryId: 'pc3', passCategoryName: 'Local Visitor', pavilionRate: 500 },
  { passCategoryId: 'pc4', passCategoryName: 'Member', pavilionRate: 0 },
];

// Pavilion sessions (per event date).
export interface PavilionSession {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  allowedVisitorCount: number;
  isVisitorRegistered: boolean;
}
export const SAMPLE_PAVILION_SESSIONS: PavilionSession[] = [
  { id: 's1', date: '2026-07-25', startTime: '09:00', endTime: '12:00', allowedVisitorCount: 120, isVisitorRegistered: true },
  { id: 's2', date: '2026-07-25', startTime: '13:00', endTime: '17:00', allowedVisitorCount: 120, isVisitorRegistered: false },
];

// ---- Payment settings (PaymentSettingsModel) ----
export interface PaymentSettings {
  onSitePayingMode: 'PayAtRegistration' | 'PayAtPassGeneration';
  payLaterForOnlineRegistration: boolean;
}
export const SAMPLE_PAYMENT_SETTINGS: PaymentSettings = {
  onSitePayingMode: 'PayAtRegistration',
  payLaterForOnlineRegistration: false,
};

// ---- Counter selector (claim-a-counter; PaymentOnly + RegistrationAndPayment, unlocked) ----
export interface SelectableCounter {
  id: string;
  name: string;
  description: string;
  counterType: CounterType;
}
export const SAMPLE_SELECTABLE_COUNTERS: SelectableCounter[] = [
  { id: 'c1', name: 'Main Entrance', description: 'Ground floor lobby', counterType: 'RegistrationAndPayment' },
  { id: 'c3', name: 'Payment Kiosk', description: 'Card & cash payments', counterType: 'PaymentOnly' },
  { id: 'c4', name: 'VIP Desk', description: 'Priority guests', counterType: 'RegistrationAndPayment' },
];

export const SAMPLE_EVENT_NAME = 'FACETS Sri Lanka 2026';
