import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { BaseService } from 'src/app/core/services/base.service';
import { appConstant } from 'src/app/core/extensions/app-constants';
import { VisitorPassTemplateModel } from '../models/visitor-pass-template.model';
import { VisitorPassCardModel } from '../models/visitor-pass-card.model';
import { PassVerificationModel } from '../models/pass-verification.model';
import { QRVerifiedVisitorModel } from '../models/qr-verified-visitor.model';

/** Result of checking a signed pass token at the gate (status: Valid, Expired, Tampered, Revoked, NotFound, NotValidToday). */
export interface PassTokenVerificationResult {
  status: string | number;
  visitor: QRVerifiedVisitorModel | null;
}

export interface ResolvedPassToken {
  visitorId: string;
  attendanceScheduleId: string;
}

@Injectable({
  providedIn: 'root'
})
export class VisitorPassService extends BaseService {

  constructor() {
    super();
  }

  getTemplate(visitorId: string, eventDateId: string): Observable<ResponseResult<VisitorPassTemplateModel>> {
    return this.get<ResponseResult<VisitorPassTemplateModel>>(`visitor-passes/template/${localStorage.getItem(appConstant.selectedEventId)}/${visitorId}/${eventDateId}`);
  }

  /** The data for the printed counter pass (92 x 140 mm badge). */
  getCard(visitorId: string, eventDateId: string): Observable<ResponseResult<VisitorPassCardModel>> {
    return this.get<ResponseResult<VisitorPassCardModel>>(`visitor-passes/card/${localStorage.getItem(appConstant.selectedEventId)}/${visitorId}/${eventDateId}`);
  }

  updatePavilion(passVerificationModel: PassVerificationModel): Observable<ResponseResult<QRVerifiedVisitorModel>> {
    return this.putWithReturn<ResponseResult<QRVerifiedVisitorModel>>(`visitor-passes/verify-qr/pavilion-session`, passVerificationModel);
  }

  /** New passes carry a signed token (not JSON). Checks it and records the attendance, like the JSON path does. */
  verifyToken(token: string): Observable<ResponseResult<PassTokenVerificationResult>> {
    return this.putWithReturn<ResponseResult<PassTokenVerificationResult>>(`visitor-passes/verify-token`, { token });
  }

  /** Finds who a signed pass token belongs to, without recording anything (pass generation "Scan QR"). */
  resolveToken(token: string): Observable<ResponseResult<ResolvedPassToken>> {
    return this.putWithReturn<ResponseResult<ResolvedPassToken>>(`visitor-passes/resolve-token`, { token });
  }

  /** Signed pass token for the registration that owns this attendance schedule (the QR the gate scans). */
  getPassTokenByAttendanceSchedule(attendanceScheduleId: string): Observable<ResponseResult<string>> {
    return this.get<ResponseResult<string>>(`visitor-passes/pass-token/by-schedule/${attendanceScheduleId}`);
  }

  updatePassPrintStatus(visitorId: string, attendanceScheduleId: string) {
    return this.put(`visitors/${visitorId}/attendance/${attendanceScheduleId}/mark-pass-as-printed`);
  }
}
