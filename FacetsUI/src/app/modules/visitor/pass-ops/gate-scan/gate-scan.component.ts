import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppTabBarItem } from 'src/app/shared/components/app-tab-bar/app-tab-bar.component';
import { DataTableColumn } from 'src/app/shared/components/app-data-table/app-data-table.component';
import { GateService } from '../../services/gate.service';
import {
  GateCounts,
  GateDirection,
  GateRecentScan,
  GateResultKind,
  GateScanResponse,
  gateResultBadgeVariant,
  gateResultKind,
  gateResultLabel,
} from './gate.models';

/** How long a result card stays before it auto-clears for the next scan. */
const AUTO_RESET_MS = 6000;
const DEFAULT_GATE = 'Main Gate';
const RECENT_TAKE = 25;

/**
 * Checkpoint C — gate entry/exit scan screen (redesigned admin).
 *
 * Primary input is a handheld keyboard-wedge scanner: a visually-hidden text
 * input is kept focused and captures the scanner's keystrokes, submitting the
 * scanned token on Enter. A camera fallback reuses the shared facets-qr-scanner.
 * The operator picks a direction (In/Out) and gate name that apply to every
 * scan; each scan POSTs to api/gate/scan and shows a big pass/fail card, then
 * refreshes the counts and recent-scans list and re-focuses the hidden input so
 * the next scan just works. A scan is never blocked — the outcome is only shown.
 */
@Component({
  selector: 'facets-gate-scan',
  templateUrl: './gate-scan.component.html',
  styleUrls: ['./gate-scan.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class GateScanComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('scannerInput') scannerInput?: ElementRef<HTMLInputElement>;

  readonly directions: AppTabBarItem[] = [
    { label: 'Entry (In)', value: 'In' },
    { label: 'Exit (Out)', value: 'Out' },
  ];
  direction: GateDirection = 'In';
  gateName = DEFAULT_GATE;

  /** Backing value for the hidden wedge input. */
  scanBuffer = '';

  cameraMode = false;
  scanning = false;
  errorMessage: string | null = null;

  result: GateScanResponse | null = null;
  counts: GateCounts | null = null;
  recent: GateRecentScan[] = [];

  readonly recentColumns: DataTableColumn[] = [
    { key: 'time', label: 'Time' },
    { key: 'direction', label: 'Direction' },
    { key: 'result', label: 'Result' },
    { key: 'visitor', label: 'Visitor' },
    { key: 'category', label: 'Category' },
  ];

  private resetTimer?: ReturnType<typeof setTimeout>;

  constructor(private gateService: GateService) {}

  ngOnInit(): void {
    this.refreshCounts();
    this.refreshRecent();
  }

  ngAfterViewInit(): void {
    this.focusScanner();
  }

  // ---- Direction / gate ----
  onDirection(value: string): void {
    this.direction = value === 'Out' ? 'Out' : 'In';
    this.focusScanner();
  }

  /** A different gate name has its own counts and log, so reload both. */
  onGateChange(): void {
    this.refreshCounts();
    this.refreshRecent();
  }

  toggleCamera(): void {
    this.cameraMode = !this.cameraMode;
    if (!this.cameraMode) {
      this.focusScanner();
    }
  }

  // ---- Scan capture ----
  /** Wedge input Enter handler — the buffered string is the scanned token. */
  onScanSubmit(): void {
    const token = this.scanBuffer.trim();
    this.scanBuffer = '';
    if (token) {
      this.submitScan(token);
    }
  }

  /** Camera fallback result. */
  onCameraResult(token: string): void {
    if (token && token.trim()) {
      this.submitScan(token.trim());
    }
  }

  private submitScan(token: string): void {
    if (this.scanning) {
      return;
    }
    this.scanning = true;
    this.errorMessage = null;
    this.clearTimer();

    this.gateService
      .scan({ token, direction: this.direction, gateName: this.gateName.trim() || DEFAULT_GATE })
      .subscribe({
        next: (res) => {
          this.result = res?.data ?? null;
          this.scanning = false;
          this.refreshCounts();
          this.refreshRecent();
          this.startAutoReset();
          this.focusScanner();
        },
        error: (err) => {
          this.scanning = false;
          this.errorMessage =
            err?.errors?.[0]?.value?.[0] ??
            err?.message ??
            'The scan could not be processed. Please try again.';
          this.focusScanner();
        },
      });
  }

  clearResult(): void {
    this.clearTimer();
    this.result = null;
    this.errorMessage = null;
    this.focusScanner();
  }

  // ---- Data refresh ----
  private refreshCounts(): void {
    const gate = this.gateName.trim() || DEFAULT_GATE;
    this.gateService.getCounts(gate).subscribe({
      next: (res) => (this.counts = res?.data ?? null),
      error: () => {
        /* non-blocking — leave previous counts in place */
      },
    });
  }

  private refreshRecent(): void {
    const gate = this.gateName.trim() || DEFAULT_GATE;
    this.gateService.getRecentScans(gate, RECENT_TAKE).subscribe({
      next: (res) => (this.recent = res?.data ?? []),
      error: () => {
        /* non-blocking */
      },
    });
  }

  // ---- Result presentation helpers ----
  get resultKind(): GateResultKind | null {
    return this.result ? gateResultKind(this.result.result) : null;
  }

  get resultLabel(): string {
    return this.result ? gateResultLabel(this.result.result) : '';
  }

  get resultBadgeVariant() {
    return this.result ? gateResultBadgeVariant(this.result.result) : 'muted';
  }

  /** Recent scans mapped into display rows for app-data-table. */
  get recentRows(): Record<string, unknown>[] {
    return this.recent.map((s) => ({
      time: this.formatTime(s.scannedAt),
      direction: s.direction === 'Out' ? 'Exit' : 'Entry',
      result: gateResultLabel(s.result),
      visitor: s.visitorName || '—',
      category: s.passCategory || '—',
    }));
  }

  private formatTime(iso: string): string {
    if (!iso) {
      return '—';
    }
    const d = new Date(iso);
    if (isNaN(d.getTime())) {
      return iso;
    }
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  // ---- Hands-free focus loop ----
  /**
   * Keep the wedge input focused. Re-focus after any click in the screen,
   * except when the camera fallback is active or the operator is interacting
   * with a real control (marked data-keep-focus), so the gate-name field and
   * the camera/direction controls stay usable.
   */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.cameraMode) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && target.closest('[data-keep-focus]')) {
      return;
    }
    this.focusScanner();
  }

  focusScanner(): void {
    if (this.cameraMode) {
      return;
    }
    // Defer so focus wins against the click/render that triggered it.
    setTimeout(() => this.scannerInput?.nativeElement?.focus(), 0);
  }

  private startAutoReset(): void {
    this.clearTimer();
    this.resetTimer = setTimeout(() => this.clearResult(), AUTO_RESET_MS);
  }

  private clearTimer(): void {
    if (this.resetTimer) {
      clearTimeout(this.resetTimer);
      this.resetTimer = undefined;
    }
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }
}
