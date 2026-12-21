import { Component } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { SharedModule } from 'src/app/shared/shared.module';

/**
 * Thin mat-dialog wrapper around the shared facets-qr-scanner, styled with the
 * dark redesign chrome. Closes with the decoded QR string (or undefined).
 */
@Component({
  selector: 'facets-qr-scan-dialog',
  standalone: true,
  imports: [SharedModule],
  template: `
    <div class="qr-scan-dialog">
      <div class="qr-scan-dialog__head">
        <span class="qr-scan-dialog__title">Scan visitor QR</span>
        <button type="button" class="qr-scan-dialog__close" (click)="close()" aria-label="Close">&#10005;</button>
      </div>
      <div class="qr-scan-dialog__frame">
        <facets-qr-scanner (qrCodeResult)="onResult($event)"></facets-qr-scanner>
      </div>
      <p class="qr-scan-dialog__hint">Hold the visitor's pass QR steady inside the frame.</p>
    </div>
  `,
  styleUrls: ['./qr-scan-dialog.component.scss'],
})
export class QrScanDialogComponent {
  constructor(private dialogRef: MatDialogRef<QrScanDialogComponent, string>) {}

  onResult(result: string): void {
    if (result) {
      this.dialogRef.close(result);
    }
  }

  close(): void {
    this.dialogRef.close(undefined);
  }
}
