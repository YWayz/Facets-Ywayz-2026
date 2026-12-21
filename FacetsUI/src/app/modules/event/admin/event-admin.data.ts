/**
 * Representative sample data for the redesigned core Event screens.
 * Presentational only — containers replace these with EventService
 * (getAll / getById / create / update / updateStatus / deleteEvent /
 * uploadImage) at integration. Config & pass-template screens are out of scope
 * (Batch 4 / Batch 5).
 */

export interface AdminEventRow {
  [key: string]: unknown;
  id: string;
  name: string;
  description: string;
  dateRange: string;
  active: boolean;
}

export interface EventDetail {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  eventDates: string[]; // ISO date strings
  regStart: string;
  regEnd: string;
  active: boolean;
}

/** An event in the topbar switcher — LookupsService.getActiveAssignedEvents(). */
export interface SwitcherEvent {
  id: string;
  name: string;
}

export const SAMPLE_EVENTS: AdminEventRow[] = [
  { id: 'e1', name: 'FACETS Sri Lanka 2026', description: 'The 33rd international gem & jewellery exhibition at BMICH, Colombo — buyers, exhibitors and collectors.', dateRange: '25 – 26 Jul 2026', active: true },
  { id: 'e2', name: 'FACETS Colombo Preview 2026', description: 'Invitation-only preview evening for premium buyers.', dateRange: '24 Jul 2026', active: false },
  { id: 'e3', name: 'FACETS Sri Lanka 2025', description: 'The 32nd edition — archived.', dateRange: '26 – 27 Jul 2025', active: false },
];

export const SAMPLE_EVENT_DETAIL: EventDetail = {
  id: 'e1',
  name: 'FACETS Sri Lanka 2026',
  description: 'The 33rd international gem & jewellery exhibition at BMICH, Colombo — buyers, exhibitors and collectors from across the world.',
  logoUrl: null,
  eventDates: ['2026-07-25', '2026-07-26'],
  regStart: '2026-06-01',
  regEnd: '2026-07-26',
  active: true,
};

export const SAMPLE_ACTIVE_EVENTS: SwitcherEvent[] = [
  { id: 'e1', name: 'FACETS Sri Lanka 2026' },
  { id: 'e2', name: 'FACETS Colombo Preview 2026' },
];
