import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';

/** Scan direction — a visitor entering (In) or leaving (Out) the gate. */
export type GateDirection = 'In' | 'Out';

/** Backend result codes for a gate scan (POST api/gate/scan → result). */
export type GateScanResult =
  | 'Valid'
  | 'Expired'
  | 'Tampered'
  | 'Revoked'
  | 'NotFound'
  | 'NotValidToday'
  | 'DuplicateEntryWarning'
  | 'ExitWithoutEntryWarning';

/** Request body for POST api/gate/scan. */
export interface GateScanRequest {
  token: string;
  direction: GateDirection;
  gateName: string;
}

/** Response payload for POST api/gate/scan (always HTTP 200). */
export interface GateScanResponse {
  gateEventId: string;
  scannedAt: string;
  direction: GateDirection;
  gateName: string;
  result: GateScanResult;
  status: string;
  /** True for Valid + the two warning results. */
  isSuccessfulScan: boolean;
  warning?: string | null;
  visitorName?: string | null;
  passCategory?: string | null;
  profileImageURL?: string | null;
}

/** A row in GET api/gate/scans/recent. */
export interface GateRecentScan {
  gateEventId: string;
  scannedAt: string;
  direction: GateDirection;
  result: GateScanResult;
  visitorName?: string | null;
  passCategory?: string | null;
}

/** GET api/gate/counts payload. */
export interface GateCounts {
  inCount: number;
  outCount: number;
  currentlyInside: number;
}

/** Visual severity for a result — drives the big result card's colour. */
export type GateResultKind = 'valid' | 'warning' | 'invalid';

/** Classifies a backend result code into a visual severity. */
export function gateResultKind(result: GateScanResult): GateResultKind {
  switch (result) {
    case 'Valid':
      return 'valid';
    case 'DuplicateEntryWarning':
    case 'ExitWithoutEntryWarning':
      return 'warning';
    default:
      return 'invalid';
  }
}

/** Human-readable label for a result code. */
export function gateResultLabel(result: GateScanResult): string {
  switch (result) {
    case 'Valid':
      return 'Valid';
    case 'Expired':
      return 'Expired';
    case 'Tampered':
      return 'Tampered';
    case 'Revoked':
      return 'Revoked';
    case 'NotFound':
      return 'Not Found';
    case 'NotValidToday':
      return 'Not Valid Today';
    case 'DuplicateEntryWarning':
      return 'Duplicate Entry';
    case 'ExitWithoutEntryWarning':
      return 'Exit Without Entry';
    default:
      return result;
  }
}

/** Badge variant for a result code. */
export function gateResultBadgeVariant(result: GateScanResult): AppBadgeVariant {
  switch (gateResultKind(result)) {
    case 'valid':
      return 'success';
    case 'warning':
      return 'warning';
    default:
      return 'error';
  }
}
