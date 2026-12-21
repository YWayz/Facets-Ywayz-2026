import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { PublicPassCategoryDto } from 'src/app/public/register/models/registration.models';
import {
  KioskConfig,
  KioskIdentity,
  KioskProvisionResult,
  KioskRegistrationResult,
  KioskStaffAssistPaymentModel,
  KioskStaffAssistResult,
  KioskTerminalSession,
  KioskTerminalStatus,
} from '../models/kiosk.models';

// localStorage keys — the raw device token is returned once at provisioning
// and persisted here so the kiosk survives reloads without re-provisioning.
const DEVICE_TOKEN_KEY = 'facetsKioskDeviceToken';
const DEVICE_NAME_KEY = 'facetsKioskDeviceName';
const COUNTER_ID_KEY = 'facetsKioskCounterId';
const EVENT_ID_KEY = 'facetsKioskEventId';

/** Header the kiosk backend expects the device token in. */
const KIOSK_TOKEN_HEADER = 'X-Kiosk-Token';

/**
 * Checkpoint B2 — kiosk HTTP surface (base /api/kiosk).
 *
 * The device token is attached PER CALL via an explicit X-Kiosk-Token header
 * (not a global interceptor) so it never leaks onto non-kiosk requests. The
 * provision call is anonymous and deliberately omits the header.
 */
@Injectable({ providedIn: 'root' })
export class KioskService {
  private http = inject(HttpClient);

  private readonly base = `${environment.baseEndPoint}/kiosk`;

  // ---- Device-token persistence ----
  get deviceToken(): string | null {
    return localStorage.getItem(DEVICE_TOKEN_KEY);
  }
  get deviceName(): string | null {
    return localStorage.getItem(DEVICE_NAME_KEY);
  }
  /**
   * Open mode (device auth not required): the server-resolved event/counter held in memory only,
   * so a stale value can never outlive a config change. Provisioned devices use localStorage.
   */
  private openContext: { eventId: string; counterId: string } | null = null;

  get counterId(): string | null {
    return this.openContext?.counterId ?? localStorage.getItem(COUNTER_ID_KEY);
  }
  get eventId(): string | null {
    return this.openContext?.eventId ?? localStorage.getItem(EVENT_ID_KEY);
  }

  setOpenContext(eventId: string, counterId: string): void {
    this.openContext = { eventId, counterId };
  }
  get isProvisioned(): boolean {
    return !!this.deviceToken;
  }

  persistProvisioning(result: KioskProvisionResult): void {
    localStorage.setItem(DEVICE_TOKEN_KEY, result.deviceToken);
    localStorage.setItem(DEVICE_NAME_KEY, result.deviceName ?? '');
    localStorage.setItem(COUNTER_ID_KEY, result.counterId ?? '');
    localStorage.setItem(EVENT_ID_KEY, result.eventId ?? '');
  }

  clearProvisioning(): void {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
    localStorage.removeItem(DEVICE_NAME_KEY);
    localStorage.removeItem(COUNTER_ID_KEY);
    localStorage.removeItem(EVENT_ID_KEY);
  }

  // ---- Header helpers ----
  private jsonHeaders(): HttpHeaders {
    return new HttpHeaders({
      'Content-Type': 'application/json',
      [KIOSK_TOKEN_HEADER]: this.deviceToken ?? '',
    });
  }

  /** Multipart: let the browser set Content-Type (+ boundary); token only. */
  private multipartHeaders(): HttpHeaders {
    return new HttpHeaders({ [KIOSK_TOKEN_HEADER]: this.deviceToken ?? '' });
  }

  // ---- Endpoints ----

  /** Anonymous bootstrap: is provisioning required, or is this an open-mode kiosk? */
  getConfig(): Observable<ResponseResult<KioskConfig>> {
    return this.http.get<ResponseResult<KioskConfig>>(`${this.base}/config`);
  }

  /** The identity (event/counter) the server resolved for this kiosk. Sends the device token if any. */
  getMe(): Observable<ResponseResult<KioskIdentity>> {
    return this.http.get<ResponseResult<KioskIdentity>>(`${this.base}/me`, { headers: this.jsonHeaders() });
  }

  /** Anonymous. Exchanges a one-time provisioning code for a device token. */
  provision(provisioningCode: string): Observable<ResponseResult<KioskProvisionResult>> {
    return this.http.post<ResponseResult<KioskProvisionResult>>(
      `${this.base}/provision`,
      { provisioningCode },
      { headers: new HttpHeaders({ 'Content-Type': 'application/json' }) }
    );
  }

  /** Multipart registration create (visitor details + identity/selfie files). */
  createRegistration(formData: FormData): Observable<ResponseResult<KioskRegistrationResult>> {
    return this.http.post<ResponseResult<KioskRegistrationResult>>(
      `${this.base}/registrations`,
      formData,
      { headers: this.multipartHeaders() }
    );
  }

  /** Starts the card terminal for an invoice (returns a polling session). */
  startTerminal(invoiceId: string): Observable<ResponseResult<KioskTerminalSession>> {
    return this.http.post<ResponseResult<KioskTerminalSession>>(
      `${this.base}/registrations/${invoiceId}/terminal/start`,
      {},
      { headers: this.jsonHeaders() }
    );
  }

  /** Polls the terminal status for an in-progress payment. */
  getTerminalStatus(
    invoiceId: string,
    sessionId: string
  ): Observable<ResponseResult<KioskTerminalStatus>> {
    return this.http.get<ResponseResult<KioskTerminalStatus>>(
      `${this.base}/registrations/${invoiceId}/terminal/${sessionId}/status`,
      { headers: this.jsonHeaders() }
    );
  }

  /** Cancels an in-progress terminal session. */
  cancelTerminal(sessionId: string): Observable<ResponseResult<unknown>> {
    return this.http.post<ResponseResult<unknown>>(
      `${this.base}/registrations/terminal/${sessionId}/cancel`,
      {},
      { headers: this.jsonHeaders() }
    );
  }

  /** Staff-assisted payment: records an externally-captured card reference. */
  staffAssistPayment(
    invoiceId: string,
    model: KioskStaffAssistPaymentModel
  ): Observable<ResponseResult<KioskStaffAssistResult>> {
    return this.http.post<ResponseResult<KioskStaffAssistResult>>(
      `${this.base}/registrations/${invoiceId}/staff-assist-payment`,
      model,
      { headers: this.jsonHeaders() }
    );
  }

  /**
   * Pass categories for the kiosk's event. Reuses the anonymous public
   * endpoint (eventId comes from the provisioning response). No kiosk token
   * needed — this is a public read.
   */
  getPassCategories(eventId: string): Observable<ResponseResult<PublicPassCategoryDto[]>> {
    return this.http.get<ResponseResult<PublicPassCategoryDto[]>>(
      `${environment.baseEndPoint}/public/events/${eventId}/pass-categories`
    );
  }
}
