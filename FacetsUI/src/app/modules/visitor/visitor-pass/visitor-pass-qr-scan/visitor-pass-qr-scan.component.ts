import { Component, inject } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { VisitorPassService } from '../../services/visitor-pass.service';
import { ToasterService } from 'src/app/core/services/toaster.service';

@Component({
  selector: 'facets-visitor-pass-qr-scan',
  templateUrl: './visitor-pass-qr-scan.component.html',
  styleUrls: ['./visitor-pass-qr-scan.component.scss']
})
export class VisitorPassQrScanComponent {

  attendanceSheduleId: string;

  dialogRef = inject(MatDialogRef<VisitorPassQrScanComponent>);
  visitorPassService = inject(VisitorPassService);
  toasterService = inject(ToasterService);

  verifyQr(qrCodeResult: string) {
    let qrResult: any = null;

    try { qrResult = JSON.parse(qrCodeResult); } catch { qrResult = null; }

    // Passes printed before carry the JSON payload; new passes carry a signed token that the server resolves.
    if (qrResult !== null && typeof qrResult === 'object') {
      this.attendanceSheduleId = qrResult.attendanceSheduleId;
      this.discard();
      return;
    }

    this.visitorPassService.resolveToken(qrCodeResult.trim()).subscribe({
      next: (res) => {
        this.attendanceSheduleId = res.data.attendanceScheduleId;
        this.discard();
      },
      error: () => this.toasterService.error({ message: 'This QR code is not a valid pass' } as any)
    });
  }

  discard() {
    this.dialogRef.close(this.attendanceSheduleId);
  }
}
