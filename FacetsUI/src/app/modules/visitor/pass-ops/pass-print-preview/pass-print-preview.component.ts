import { AfterViewInit, Component, ElementRef, Inject, OnDestroy, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { SafeUrl } from '@angular/platform-browser';
import { fabric } from 'fabric';
import { SharedModule } from 'src/app/shared/shared.module';
import { environment } from 'src/environments/environment';

/**
 * Data for the print preview. `template` is the organiser-configured fabric.js
 * JSON blob (from VisitorPassService.getTemplate) — the layout lives ENTIRELY
 * inside it; there are no discrete field coordinates. So we faithfully replay
 * it into a fabric canvas at the stored px dimensions, exactly like the
 * existing visitor-pass-generation component. We restyle only the dialog chrome
 * and print button — never the pass content, which is the organiser's design.
 */
export interface PassPrintData {
  template: string;
  width: number;
  height: number;
  /** QR content (visitorId/attendanceScheduleId/type) rendered client-side. */
  qrPayload: string;
}

@Component({
  selector: 'facets-pass-print-preview',
  templateUrl: './pass-print-preview.component.html',
  styleUrls: ['./pass-print-preview.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class PassPrintPreviewComponent implements AfterViewInit, OnDestroy {
  @ViewChild('passCanvas', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

  private canvas?: fabric.Canvas;
  rendered = false;

  constructor(
    public dialogRef: MatDialogRef<PassPrintPreviewComponent>,
    @Inject(MAT_DIALOG_DATA) public data: PassPrintData
  ) {}

  ngAfterViewInit(): void {
    this.canvas = new fabric.Canvas(this.canvasRef.nativeElement);
    this.canvas.setDimensions({ width: this.data.width, height: this.data.height });
    // The QR data-URL comes from the hidden <qrcode> below via onQrUrl(); when
    // it's ready we swap the placeholder src in the template and replay it.
  }

  onQrUrl(url: SafeUrl): void {
    // angularx-qrcode emits a SafeUrl; unwrap to the raw data-URL string the
    // same way the existing generation component does.
    const qrDataUrl = (url as unknown as { changingThisBreaksApplicationSecurity?: string })
      .changingThisBreaksApplicationSecurity;
    if (!this.canvas || this.rendered || !qrDataUrl) {
      return;
    }
    // Same placeholder-swap the existing generation component uses.
    const withQr = this.data.template.replace(
      `${environment.baseWebEndPoint}/assets/images/qr-code.png`,
      qrDataUrl
    );
    this.canvas.loadFromJSON(withQr, () => {
      this.canvas?.renderAll();
      this.rendered = true;
    });
  }

  print(): void {
    if (!this.canvas) {
      return;
    }
    // toDataURL → dedicated print window is the app's proven, reliable pattern
    // (staff print on event day); avoids page-level print-CSS fragility.
    const dataUrl = this.canvas.toDataURL({ format: 'png', multiplier: 2 });
    const win = window.open('', '_blank', 'width=480,height=720');
    if (!win) {
      return;
    }
    win.document.write(
      `<html><head><title>FACETS Pass</title><style>@page{margin:0}body{margin:0;display:flex;justify-content:center}img{max-width:100%}</style></head>` +
        `<body><img src="${dataUrl}" onload="window.focus();window.print();window.close();"/></body></html>`
    );
    win.document.close();
  }

  close(): void {
    this.dialogRef.close();
  }

  ngOnDestroy(): void {
    this.canvas?.dispose();
  }
}
