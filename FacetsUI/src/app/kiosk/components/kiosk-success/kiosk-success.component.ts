import { AfterViewInit, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { KioskPassView } from '../../models/kiosk.models';

/**
 * Kiosk Success screen. Confirms the registration and prints the badge.
 *
 * B3: the badge is the hidden `.kiosk-badge-print` block below — the signed-token
 * QR plus the visitor/pass details — sized via @page in the global kiosk print
 * styles and sent to the counter's default badge printer by Chrome
 * --kiosk-printing (silent, no dialog). See docs/kiosk-windows-setup.md.
 */
@Component({
  selector: 'facets-kiosk-success',
  templateUrl: './kiosk-success.component.html',
  styleUrls: ['./kiosk-success.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class KioskSuccessComponent implements OnInit, AfterViewInit {
  @Input() visitorName = '';
  @Input() visitorTypeLabel = '';
  /** The issued pass — token + details for the printed badge. */
  @Input() pass: KioskPassView | null = null;
  /** Seconds before the kiosk auto-resets to idle. */
  @Input() autoResetSeconds = 15;

  @Output() done = new EventEmitter<void>();

  countdown = 0;

  ngOnInit(): void {
    this.countdown = this.autoResetSeconds;
  }

  ngAfterViewInit(): void {
    // Print once the badge (incl. the rendered QR) is in the DOM. A short delay
    // lets the QR canvas paint before the print snapshot is taken.
    setTimeout(() => this.triggerBadgePrint(), 400);
  }

  /**
   * Prints the badge. Under Chrome --kiosk-printing this is silent to the default
   * printer; otherwise it opens the browser print dialog. Best-effort — never
   * blocks the flow.
   */
  triggerBadgePrint(): void {
    try {
      window.print();
    } catch {
      // Printing is best-effort on a kiosk; never block the flow on it.
    }
  }
}
