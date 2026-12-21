/**
 * Field palette for the pass-template value panel. Mirrors the live
 * pass-template-value component exactly: two draggable images (Profile Image,
 * QR Code) plus the text fields. Visitor adds Pass Rate / Country / Company;
 * Team Member adds only Company. These are presentational chrome descriptors —
 * the drag/drop + fabric.js canvas logic is untouched and wired by the existing
 * pass-template service at integration.
 */
export interface PassField {
  id: string;
  label: string;
  kind: 'image' | 'text';
}

const IMAGE_FIELDS: PassField[] = [
  { id: 'profileImage', label: 'Profile Image', kind: 'image' },
  { id: 'qrCode', label: 'Generated QR', kind: 'image' },
];

const COMMON_TEXT: PassField[] = [
  { id: 'eventName', label: 'Event Name', kind: 'text' },
  { id: 'fullName', label: 'Full Name', kind: 'text' },
  { id: 'firstName', label: 'First Name', kind: 'text' },
  { id: 'lastName', label: 'Last Name', kind: 'text' },
  { id: 'nic', label: 'NIC / Passport Number', kind: 'text' },
  { id: 'mobile', label: 'Mobile Number', kind: 'text' },
  { id: 'passCategory', label: 'Pass Category', kind: 'text' },
  { id: 'passGeneratedAt', label: 'Pass Generated Date & Time', kind: 'text' },
  { id: 'passDate', label: 'Pass Date', kind: 'text' },
];

export function passFields(memberType: 'visitor' | 'teamMember'): PassField[] {
  const extra: PassField[] =
    memberType === 'visitor'
      ? [
          { id: 'passRate', label: 'Pass Rate', kind: 'text' },
          { id: 'country', label: 'Country', kind: 'text' },
          { id: 'company', label: 'Company', kind: 'text' },
        ]
      : [{ id: 'company', label: 'Company', kind: 'text' }];
  return [...IMAGE_FIELDS, ...COMMON_TEXT, ...extra];
}

export type TemplateSize = 'A6' | 'A7';
export const SIZE_OPTIONS = [
  { label: 'A6 · Standard (9.2 × 14 cm)', value: 'A6' as TemplateSize },
  { label: 'A7 · Compact (7.4 × 10.5 cm)', value: 'A7' as TemplateSize },
];
