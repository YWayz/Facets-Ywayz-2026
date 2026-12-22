import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { SearchRequestModel } from 'src/app/core/models/search-request.model';
import { BaseService } from 'src/app/core/services/base.service';
import { PublicSiteEventSummaryModel } from '../models/public-site-event-summary.model';
import { PublicUserAuthenticatedModel } from '../models/public-user-authenticated.model';
import { environment } from 'src/environments/environment';
import {
  CheckoutResult,
  GenerateContactOtpModel,
  PassView,
  PaymentGatewayRedirect,
  PublicPassCategoryDto,
  PriceQuote,
  PavilionOption,
  VerifyContactOtpModel,
} from '../register/models/registration.models';

@Injectable({
  providedIn: 'root'
})
export class PublicSiteService extends BaseService {

  constructor() {
    super();
  }

  getAllEvents(searchModel: SearchRequestModel): Observable<ResponseResult<PublicSiteEventSummaryModel[]>> {
    return this.get<ResponseResult<PublicSiteEventSummaryModel[]>>(`public/events?pageSize=${searchModel.pageSize}&pageNumber=${searchModel.pageNumber}`);
  }

  // ===========================================================================
  // Redesigned public registration wizard (A4). Additive endpoints under
  // /api/public. The token interceptor attaches the public-site bearer (stored
  // after contact-OTP verify) to the authed calls.
  // ===========================================================================

  /** Anonymous. Public pass categories for the current event (Step 1). */
  getPublicPassCategories(eventId: string): Observable<ResponseResult<PublicPassCategoryDto[]>> {
    return this.get<ResponseResult<PublicPassCategoryDto[]>>(`public/events/${eventId}/pass-categories`);
  }

  /** Anonymous. The real total for a pass (remaining event days, after discounts): same calculation as the invoice. */
  getPassQuote(eventId: string, passCategoryId: string, dayIds?: string[], pavilionSessionIds?: string[]): Observable<ResponseResult<PriceQuote>> {
    const query = [
      ...(dayIds ?? []).map((d) => `days=${encodeURIComponent(d)}`),
      ...(pavilionSessionIds ?? []).map((p) => `pavilionSessions=${encodeURIComponent(p)}`),
    ].join("&");
    return this.get<ResponseResult<PriceQuote>>(`public/events/${eventId}/pass-categories/${passCategoryId}/quote${query ? "?" + query : ""}`);
  }

  /** Anonymous. Pavilions (with upcoming sessions that still have seats) open to this pass type; an empty list when the event has none. */
  getPavilionOptions(eventId: string, passCategoryId: string): Observable<ResponseResult<PavilionOption[]>> {
    return this.get<ResponseResult<PavilionOption[]>>(`public/events/${eventId}/pass-categories/${passCategoryId}/pavilions`);
  }

  /** Anonymous. Sends the contact OTP (new redesigned flow). */
  sendContactOtp(model: GenerateContactOtpModel): Observable<ResponseResult<string>> {
    return this.post<ResponseResult<string>>('public/otp-manager/contact/send', model);
  }

  /** Anonymous. Verifies the contact OTP; the returned authToken becomes the public-site bearer. */
  verifyContactOtp(model: VerifyContactOtpModel): Observable<ResponseResult<PublicUserAuthenticatedModel>> {
    return this.post<ResponseResult<PublicUserAuthenticatedModel>>('public/otp-manager/contact/verify', model);
  }

  /** Auth. Pending-registration checkout — multipart (details + identity files). */
  checkout(formData: FormData): Observable<ResponseResult<CheckoutResult>> {
    // ngsw-bypass: the upload goes straight to the server, not through the offline service worker (which has no use for it
    // and is one more place where a phone browser can lose the pictures).
    return this.http
      .post<ResponseResult<CheckoutResult>>(`${environment.baseEndPoint}/public/registrations/checkout?ngsw-bypass=true`, formData);
  }

  /**
   * Auth. Early identity check, run at the end of the identity step: the same ID / mobile rules the checkout applies, answered before
   * the visitor reaches payment. Creates nothing.
   */
  checkIdentity(body: {
    visitorIdentityType: 'NIC' | 'Passport';
    nicNumber?: string;
    passportNumber?: string;
    mobileNumber: string;
    passCategoryId: string;
  }): Observable<ResponseResult<unknown>> {
    return this.post<ResponseResult<unknown>>('public/registrations/checkout/identity-check', body);
  }

  /** Auth. Initiates payment for the checkout invoice; returns the gateway redirect. */
  payCheckout(invoiceId: string): Observable<ResponseResult<PaymentGatewayRedirect>> {
    return this.post<ResponseResult<PaymentGatewayRedirect>>(`public/registrations/checkout/${invoiceId}/pay`, {});
  }

  /** Auth. On-screen pass view (QR token + display fields). */
  getPass(registrationId: string): Observable<ResponseResult<PassView>> {
    return this.get<ResponseResult<PassView>>(`public/registrations/${registrationId}/pass`);
  }

  /** Anonymous. Pass view from the link in the confirmation email; the signed pass token is the credential. */
  getPassByLink(passToken: string): Observable<ResponseResult<PassView>> {
    return this.post<ResponseResult<PassView>>('public/pass-links/view', { token: passToken });
  }

  /** Anonymous. Pass PDF from the link in the confirmation email. */
  downloadPassPdfByLink(passToken: string): Observable<Blob> {
    return this.http.post(`${environment.baseEndPoint}/public/pass-links/pdf`, { token: passToken }, {
      responseType: 'blob',
    });
  }

  /** Auth. Downloads the pass as a PDF file. */
  downloadPassPdf(registrationId: string): Observable<Blob> {
    return this.http.get(`${environment.baseEndPoint}/public/registrations/${registrationId}/pass.pdf`, {
      responseType: 'blob',
    });
  }
}
