import { Component, inject } from '@angular/core';
import { PassTokenVerificationResult, VisitorPassService } from '../services/visitor-pass.service';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { QRVerifiedVisitorModel } from '../models/qr-verified-visitor.model';
import { TeamMemberPassService } from '../../team-member/services/team-member-pass.service';
import { PassVerificationModel } from '../models/pass-verification.model';
import { TeamMemberPassVerificationModel } from '../../team-member/models/team-member-pass-verification.model';

@Component({
  selector: 'facets-visitor-pass-verification',
  templateUrl: './visitor-pass-verification.component.html',
  styleUrls: ['./visitor-pass-verification.component.scss']
})
export class VisitorPassVerificationComponent {

  isBlocked = false;
  isShowScanner = false;
  isShow = false;
  isVerified = false;
  isUnVerified = false;
  displayStyle = 'none';
  unverifiedReason = 'Sorry, the pass is not valid for the day';
  /** 'warn' = a real pass on the wrong day (amber); 'bad' = do not admit (red). */
  unverifiedKind: 'warn' | 'bad' = 'bad';
  displayVerifiedStyle = 'none';

  qrVerifiedVisitorModel = new QRVerifiedVisitorModel();
  passVerificationModel = new PassVerificationModel();
  teamMemberPassVerificationModel = new TeamMemberPassVerificationModel();

  visitorPassService = inject(VisitorPassService);
  teamMemberPassService = inject(TeamMemberPassService);
  toasterService = inject(ToasterService);

  showScanner() {
    this.isShowScanner = true;
  }

  verifyQr(qrCodeResult: string) {
    this.isBlocked = true;
    this.isShow = true;
    let qrResult: any = null;

    try { qrResult = JSON.parse(qrCodeResult); } catch { qrResult = null; }

    // New passes carry a signed token (not JSON); passes printed before still carry the JSON payload.
    if (qrResult === null || typeof qrResult !== 'object') {
      this.verifyToken(qrCodeResult.trim());
      return;
    }

    this.passVerificationModel.type = qrResult.type;

    if (this.passVerificationModel.type == 'visitor') {
      // The plain-JSON visitor pass is no longer accepted: a visitor pass is a signed token.
      this.showUnverified('This pass is in an old format and is no longer accepted. Please issue a new pass.');
    }
    else {
      this.teamMemberPassVerificationModel.eventId = qrResult.eventId;
      this.teamMemberPassVerificationModel.teamMemberId = qrResult.teamMemberId;
      this.getTeamMemberDetail();
    }
  }

  private verifyToken(token: string) {
    this.visitorPassService.verifyToken(token).subscribe({
      next: (result: ResponseResult<PassTokenVerificationResult>) => {
        const outcome = result.data;
        const status = String(outcome?.status);

        if ((status === 'Valid' || status === '1') && outcome?.visitor) {
          this.qrVerifiedVisitorModel = outcome.visitor;
          this.isVerified = true;
          this.isUnVerified = false;
          this.isBlocked = false;
          this.displayVerifiedStyle = 'block';
          return;
        }

        this.showUnverified(this.reasonFor(status), status === 'NotValidToday' ? 'warn' : 'bad');
      },
      error: (err: ErrorResponse) => {
        this.showUnverified(err?.errors?.[0]?.value?.[0] ?? 'This QR code could not be checked');
      }
    });
  }

  private reasonFor(status: string): string {
    switch (status) {
      case 'Expired': case '2': return 'This pass has expired';
      case 'Tampered': case '3': return 'This QR code is not a genuine pass';
      case 'Revoked': case '4': return 'This pass has been cancelled';
      case 'NotFound': case '5': return 'No registration was found for this pass';
      case 'NotValidToday': return 'This pass is not valid on today\'s date';
      default: return 'Sorry, the pass is not valid for the day';
    }
  }

  private showUnverified(reason: string, kind: 'warn' | 'bad' = 'bad') {
    this.unverifiedReason = reason;
    this.unverifiedKind = kind;
    this.isBlocked = false;
    this.isUnVerified = true;
    this.isVerified = false;
    this.displayStyle = 'block';
  }

  getTeamMemberDetail() {
    this.teamMemberPassService.update(this.teamMemberPassVerificationModel).subscribe({
      next: (result: ResponseResult<QRVerifiedVisitorModel>) => {
        this.qrVerifiedVisitorModel = result.data;
        this.isVerified = true;
        this.isUnVerified = false;
        this.isBlocked = false;
        this.displayVerifiedStyle = 'block';

      },
      error: (err: ErrorResponse) => {
        this.isBlocked = false;
        this.isUnVerified = true;
        this.isVerified = false;
        this.displayStyle = 'block';
      }
    });
  }

  close() {
    this.displayStyle = "none";
  }

  closeVerifiedModal() {
    this.displayVerifiedStyle = "none";
  }
}