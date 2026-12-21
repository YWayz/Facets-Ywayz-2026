import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { Subscription, of, timer } from 'rxjs';
import { catchError, exhaustMap } from 'rxjs/operators';
import { SharedModule } from 'src/app/shared/shared.module';
import { AppSelectOption } from 'src/app/shared/components/app-select/app-select.component';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { LookupsService } from 'src/app/core/services/lookups.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { CountryDetail, PriceQuote, PublicPassCategoryDto, QuoteDay } from 'src/app/public/register/models/registration.models';
import { KioskService } from '../services/kiosk.service';
import { PublicSiteService } from 'src/app/public/services/public-site.service';
import { SearchRequestModel } from 'src/app/core/models/search-request.model';
import { PublicSiteEventSummaryModel } from 'src/app/public/models/public-site-event-summary.model';
import {
  KioskIdentityCapture,
  KioskPassView,
  KioskPaymentState,
  KioskRegistrationResult,
  KioskStaffAssistPaymentModel,
  KioskTerminalSession,
  KioskTerminalStatus,
  KioskVisitorDetails,
  KioskVisitorType,
} from '../models/kiosk.models';
import { KioskProvisioningComponent } from '../components/kiosk-provisioning/kiosk-provisioning.component';
import { KioskIdleComponent } from '../components/kiosk-idle/kiosk-idle.component';
import { KioskVisitorTypeComponent } from '../components/kiosk-visitor-type/kiosk-visitor-type.component';
import { KioskDetailsComponent } from '../components/kiosk-details/kiosk-details.component';
import { KioskIdCaptureComponent } from '../components/kiosk-id-capture/kiosk-id-capture.component';
import { KioskSelfieComponent } from '../components/kiosk-selfie/kiosk-selfie.component';
import { KioskPaymentComponent } from '../components/kiosk-payment/kiosk-payment.component';
import { KioskSuccessComponent } from '../components/kiosk-success/kiosk-success.component';

type KioskPhase = 'loading' | 'provisioning' | 'idle' | 'flow' | 'success' | 'unavailable';

enum KioskStep {
  Type = 0,
  Details = 1,
  Id = 2,
  Selfie = 3,
  Pay = 4,
}

/** Inactivity window after which a half-finished session is wiped (hardening). */
const INACTIVITY_MS = 90_000;
/** Terminal status poll interval. */
const POLL_MS = 3_000;
/** Consecutive failed status polls (about 15 s without an answer) before the visitor is told. */
const MAX_POLL_FAILURES = 5;
/** Auto-return to idle after a completed registration. */
const SUCCESS_RESET_SECONDS = 20;

/**
 * Checkpoint B2 — self-registration KIOSK shell.
 *
 * Its OWN full-screen shell (NO admin chrome, NO router outlet beneath it):
 * provisioning gate → idle/attract → forward-only flow → success. All visitor
 * state is held in memory here and wiped on reset so nothing from one walk-in
 * leaks to the next.
 */
@Component({
  selector: 'facets-kiosk-shell',
  templateUrl: './kiosk-shell.component.html',
  styleUrls: ['./kiosk-shell.component.scss'],
  standalone: true,
  imports: [
    SharedModule,
    KioskProvisioningComponent,
    KioskIdleComponent,
    KioskVisitorTypeComponent,
    KioskDetailsComponent,
    KioskIdCaptureComponent,
    KioskSelfieComponent,
    KioskPaymentComponent,
    KioskSuccessComponent,
  ],
})
export class KioskShellComponent implements OnInit, OnDestroy {
  readonly Step = KioskStep;
  readonly stepLabels = ['Pass', 'Details', 'ID', 'Photo', 'Payment'];

  private kiosk = inject(KioskService);
  private publicSite = inject(PublicSiteService);
  private eventDisplayName = '';
  private lookups = inject(LookupsService);
  private toaster = inject(ToasterService);

  // ---- Phase / step ----
  phase: KioskPhase = 'loading';
  /** Open mode: why the server could not resolve this kiosk's event/counter. */
  unavailableReason = '';
  currentStep: KioskStep = KioskStep.Type;

  provisioningBusy = false;

  // ---- Reference data ----
  visitorTypes: KioskVisitorType[] = [];
  typesLoading = false;
  countries: AppSelectOption[] = [];
  private categoriesById = new Map<string, PublicPassCategoryDto>();
  /** Country id -> ISO code (a mobile number typed without a country code is read as that country's). */
  countryIsoById: Record<string, string> = {};

  // ---- Collected visitor state (wiped on reset) ----
  selectedType: KioskVisitorType | null = null;
  details: KioskVisitorDetails | null = null;
  identity: KioskIdentityCapture | null = null;
  selfieFile: File | null = null;
  registration: KioskRegistrationResult | null = null;
  terminalSession: KioskTerminalSession | null = null;
  /** The issued pass (token + details) returned on finalisation — drives the badge print. */
  pass: KioskPassView | null = null;

  paymentState: KioskPaymentState = 'form';
  staffBusy = false;
  submitting = false;

  /** What the visitor will really be charged (the quote for the days they are registered for); null until known. */
  quotedAmount: number | null = null;
  /** The event days still ahead (days that have passed are not offered) and the ones chosen. Both come from the server's quote. */
  availableDays: QuoteDay[] = [];
  selectedDayIds: string[] = [];
  quote: PriceQuote | null = null;
  quoteLoading = false;
  /** Why the registration could not be created, shown on the Pay step; '' when there is no problem. */
  submitError = '';
  /** Label of the button that returns the visitor to the step that has to be corrected ('' = none). */
  fixLabel = '';
  private fixStep: KioskStep | null = null;
  /** The days the visitor chose were refused (one has passed since): the days still ahead are loaded again when they go back to choose. */
  private refreshDaysOnFix = false;
  /** True while the visitor is correcting an answer the server refused: after that they go straight back to the Pay step. */
  private fixing = false;
  private pollFailures = 0;

  // ---- Timers / subscriptions ----
  private inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private successTimer: ReturnType<typeof setTimeout> | null = null;
  private pollSub?: Subscription;

  get deviceName(): string {
    return this.kiosk.deviceName ?? '';
  }

  get eventName(): string {
    // Resolved from the public events list (see loadEventName); neutral until it arrives.
    return this.eventDisplayName || 'Facets';
  }

  get showCompany(): boolean {
    const name = this.selectedType?.name?.toLowerCase() ?? '';
    return name.includes('buyer') || name.includes('trade');
  }

  get amountLabel(): string {
    // The card is charged the invoice total (all remaining event days), not the per-day rate shown on the pass card.
    const amount = this.registration?.amount ?? this.quotedAmount;
    if (this.selectedType && !this.selectedType.isComplimentary && amount !== null && amount > 0) {
      return `LKR ${amount.toLocaleString('en-LK')}`;
    }
    return this.selectedType?.fee ?? '';
  }

  /** "Total for 2 days: LKR 6,000" (or "Complimentary"), under the day buttons. */
  get quoteText(): string {
    const q = this.quote;
    if (!q) { return ''; }
    const days = q.days === 1 ? '1 day' : `${q.days} days`;
    return q.isComplimentary ? `Complimentary for ${days}` : `Total for ${days}: LKR ${q.amount.toLocaleString('en-LK')}`;
  }

  /** The days registered for, on the Pay step ("Wed 5 Jan, Thu 6 Jan"). Only shown when the visitor had a choice of days. */
  get daysLabel(): string {
    if (this.availableDays.length < 2) { return ''; }
    return this.availableDays
      .filter((d) => this.selectedDayIds.includes(d.id))
      .map((d) => new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }))
      .join(', ');
  }

  get visitorTypeLabel(): string {
    return this.selectedType?.name ?? '';
  }

  get visitorName(): string {
    if (!this.details) {
      return '';
    }
    return `${this.details.firstName} ${this.details.lastName}`.trim();
  }

  ngOnInit(): void {
    this.bootstrap();
  }

  /**
   * Decide how this kiosk starts. The kiosk is just a web page: unless the server enforces device auth
   * ("KioskSecurity:RequireDeviceAuth"), it needs no provisioning at all (open mode - the server picks
   * the event and counter). A previously provisioned device keeps using its token either way.
   */
  private bootstrap(): void {
    this.phase = 'loading';

    this.kiosk.getConfig().subscribe({
      next: (res) => {
        const config = res.data;

        if (this.kiosk.isProvisioned) {
          this.useServerIdentity();
          return;
        }

        if (config.requireDeviceAuth) {
          this.phase = 'provisioning';
          return;
        }

        if (!config.eventId || !config.counterId) {
          this.unavailableReason = config.problem ?? 'This kiosk is not configured.';
          this.phase = 'unavailable';
          return;
        }

        this.kiosk.setOpenContext(config.eventId, config.counterId);
        this.phase = 'idle';
        this.loadReferenceData();
      },
      error: (err: ErrorResponse) => {
        this.unavailableReason = 'Cannot reach the registration server. Please wait or ask for assistance.';
        this.phase = 'unavailable';
        this.toaster.error(err);
      },
    });
  }

  /** Provisioned device: ask the server which event/counter the token is bound to, then start. */
  private useServerIdentity(): void {
    this.kiosk.getMe().subscribe({
      next: (res) => {
        this.kiosk.persistProvisioning({
          deviceToken: this.kiosk.deviceToken ?? '',
          deviceName: this.kiosk.deviceName ?? '',
          counterId: res.data.counterId,
          eventId: res.data.eventId,
        });
        this.phase = 'idle';
        this.loadReferenceData();
      },
      error: () => {
        // Token revoked/invalid: forget it and start over (open mode, or provisioning if enforced).
        this.kiosk.clearProvisioning();
        this.bootstrap();
      },
    });
  }

  retryBootstrap(): void {
    this.bootstrap();
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.pollSub?.unsubscribe();
  }

  // ===========================================================================
  // Hardening: disable context menu + reset inactivity on any interaction.
  // ===========================================================================
  @HostListener('contextmenu', ['$event'])
  onContextMenu(event: Event): void {
    event.preventDefault();
  }

  @HostListener('document:pointerdown')
  @HostListener('document:keydown')
  @HostListener('document:touchstart')
  onUserActivity(): void {
    if (this.phase === 'flow' || this.phase === 'success') {
      this.armInactivityTimer();
    }
  }

  private armInactivityTimer(): void {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
    }
    this.inactivityTimer = setTimeout(() => this.onInactive(), INACTIVITY_MS);
  }

  /**
   * Wipes the session after a quiet minute and a half, except while a payment is being taken: the visitor is then at the card terminal,
   * not touching this screen, and the approval is only recorded while this page keeps asking the server about it. Resetting then
   * would leave a charged card with no registration.
   */
  private onInactive(): void {
    if (this.phase === 'flow' && (this.paymentState === 'waiting' || this.submitting || this.staffBusy)) {
      this.armInactivityTimer();
      return;
    }
    this.resetToIdle();
  }

  private clearTimers(): void {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
    if (this.successTimer) {
      clearTimeout(this.successTimer);
      this.successTimer = null;
    }
  }

  // ===========================================================================
  // Provisioning
  // ===========================================================================
  onProvision(code: string): void {
    this.provisioningBusy = true;
    this.kiosk.provision(code).subscribe({
      next: (res) => {
        this.kiosk.persistProvisioning(res.data);
        this.provisioningBusy = false;
        this.toaster.success('This kiosk is now active.');
        // The provision response only carries the token; fetch the event/counter it is bound to.
        this.useServerIdentity();
      },
      error: (err: ErrorResponse) => {
        this.provisioningBusy = false;
        this.toaster.error(err);
      },
    });
  }

  // ===========================================================================
  // Reference data
  // ===========================================================================
  private loadReferenceData(): void {
    this.loadEventName();
    this.loadPassCategories();
    this.loadCountries();
  }

  /** The kiosk contract has no event-name endpoint; take it from the anonymous public events list. */
  private loadEventName(): void {
    const eventId = this.kiosk.eventId;
    if (!eventId) {
      return;
    }
    this.publicSite.getAllEvents(new SearchRequestModel(50, 1)).subscribe({
      next: (res: ResponseResult<PublicSiteEventSummaryModel[]>) => {
        const match = (res.data ?? []).find((e) => e.id.toLowerCase() === eventId.toLowerCase());
        this.eventDisplayName = match?.name ?? '';
      },
      error: () => { /* cosmetic only - keep the neutral label */ },
    });
  }

  private loadPassCategories(): void {
    const eventId = this.kiosk.eventId;
    if (!eventId) {
      return;
    }
    this.typesLoading = true;
    this.kiosk.getPassCategories(eventId).subscribe({
      next: (res: ResponseResult<PublicPassCategoryDto[]>) => {
        const list = res.data ?? [];
        this.categoriesById.clear();
        list.forEach((c) => this.categoriesById.set(c.id, c));
        this.visitorTypes = list.map((c) => this.toVisitorType(c));
        this.typesLoading = false;
      },
      error: (err: ErrorResponse) => {
        this.typesLoading = false;
        this.toaster.error(err);
      },
    });
  }

  /** The countries offered for the chosen pass: not Sri Lanka for the Foreign - Buyer pass. */
  get countriesForType(): AppSelectOption[] {
    return this.selectedType?.foreignOnly ? this.countries.filter((c) => this.countryIsoById[c.value as string]?.toUpperCase() !== 'LK') : this.countries;
  }

  private loadCountries(): void {
    this.lookups.getCountriesDetailed().subscribe({
      next: (res: ResponseResult<CountryDetail[]>) => {
        const list = res.data ?? [];
        this.countries = list.map((c) => ({ label: c.name, value: c.id }));
        this.countryIsoById = Object.fromEntries(list.map((c) => [c.id, c.isoCode]));
      },
      error: (err: ErrorResponse) => this.toaster.error(err),
    });
  }

  private toVisitorType(c: PublicPassCategoryDto): KioskVisitorType {
    const setting = c.passCategorySettings?.[0];
    const rate = setting?.rate ?? 0;
    const chargeable = (setting?.isChargeable ?? false) && rate > 0;
    return {
      id: c.id,
      name: c.name,
      description: c.description ?? '',
      tag: c.passTypeName || 'Pass',
      fee: chargeable ? `LKR ${rate.toLocaleString('en-LK')}` : 'Complimentary',
      rate,
      isComplimentary: !chargeable,
      foreignOnly: c.foreignOnly === true,
    };
  }

  // ===========================================================================
  // Flow navigation (forward-only — no back between steps)
  // ===========================================================================
  startFlow(): void {
    this.resetVisitorState();
    this.phase = 'flow';
    this.currentStep = KioskStep.Type;
    if (this.visitorTypes.length === 0) {
      this.loadPassCategories();
    }
    this.armInactivityTimer();
  }

  onTypeSelected(type: KioskVisitorType): void {
    this.selectedType = type;
    this.quotedAmount = null;
    this.quote = null;
    this.availableDays = [];
    this.selectedDayIds = [];
    this.currentStep = KioskStep.Details;
    this.loadQuote(type);
  }

  /** The visitor chose different days: ask the server for the price of exactly those. */
  onDaysChange(dayIds: string[]): void {
    this.selectedDayIds = dayIds;

    if (this.selectedType) {
      this.loadQuote(this.selectedType, dayIds);
    }
  }

  /**
   * The real price (invoice total for the chosen days) so the Pay step shows what the terminal will charge, and the days still ahead:
   * the server leaves out days that have passed, so they are never offered. A free pass has days too.
   */
  private loadQuote(type: KioskVisitorType, dayIds?: string[]): void {
    const eventId = this.kiosk.eventId;
    if (!eventId) {
      return;
    }
    this.quoteLoading = true;
    this.publicSite.getPassQuote(eventId, type.id, dayIds).subscribe({
      next: (res: ResponseResult<PriceQuote>) => {
        if (this.selectedType?.id === type.id) {
          this.quote = res.data ?? null;
          this.quotedAmount = type.isComplimentary ? null : (res.data?.amount ?? null);
          this.availableDays = res.data?.availableDays ?? [];
          this.selectedDayIds = this.availableDays.filter((d) => d.selected).map((d) => d.id);
          this.quoteLoading = false;
        }
      },
      error: () => {
        // Keep the per-day fee as the label; the registration reply carries the real amount (and the server then registers the days still ahead).
        if (this.selectedType?.id === type.id) {
          this.quoteLoading = false;
        }
      },
    });
  }

  onDetailsNext(details: KioskVisitorDetails): void {
    this.details = details;
    this.currentStep = this.returnToPayAfterFix() ? KioskStep.Pay : KioskStep.Id;
  }

  onIdNext(identity: KioskIdentityCapture): void {
    this.identity = identity;
    this.currentStep = this.returnToPayAfterFix() ? KioskStep.Pay : KioskStep.Selfie;
  }

  /** After correcting an answer the server refused, the photo is still held: go straight back to the Pay step. */
  private returnToPayAfterFix(): boolean {
    const back = this.fixing && !!this.selfieFile;
    this.fixing = false;
    return back;
  }

  onFixSubmitError(): void {
    if (this.fixStep === null) {
      return;
    }
    this.submitError = '';
    this.fixLabel = '';
    this.fixing = true;
    this.currentStep = this.fixStep;

    if (this.refreshDaysOnFix && this.selectedType) {
      this.refreshDaysOnFix = false;
      this.loadQuote(this.selectedType);
    }
  }

  onStartOver(): void {
    this.resetToIdle();
  }

  onSelfieNext(file: File): void {
    this.selfieFile = file;
    this.currentStep = KioskStep.Pay;
    this.paymentState = 'form';

    // Complimentary (zero-fee) types skip the terminal entirely: create the
    // registration now and go straight to success once it is confirmed.
    if (this.selectedType?.isComplimentary) {
      this.submitRegistration(/* autoPay */ false);
    }
  }

  // ===========================================================================
  // Payment orchestration
  // ===========================================================================
  onPayStart(): void {
    if (this.registration) {
      // Registration already created (e.g. returning from a failed attempt).
      this.startTerminalAndPoll(this.registration.invoiceId);
    } else {
      this.submitRegistration(/* autoPay */ true);
    }
  }

  /**
   * Builds the multipart registration and creates it. When `autoPay` is true
   * and the backend says payment is required, the card terminal is started
   * and polled; otherwise (zero-fee) the flow jumps to success.
   */
  private submitRegistration(autoPay: boolean, afterCreated?: () => void): void {
    // A double tap must not send the registration twice (the second copy is refused as a duplicate, and shows an error).
    if (!this.details || !this.selectedType || this.submitting) {
      return;
    }
    this.submitting = true;
    this.submitError = '';
    this.fixLabel = '';
    this.fixStep = null;
    const formData = this.buildRegistrationFormData();

    this.kiosk.createRegistration(formData).subscribe({
      next: (res: ResponseResult<KioskRegistrationResult>) => {
        this.submitting = false;
        this.registration = res.data;
        if (res.data.requiresPayment) {
          if (afterCreated) {
            afterCreated();
          } else if (autoPay) {
            this.startTerminalAndPoll(res.data.invoiceId);
          } else {
            // Paid type but reached via the zero-fee branch — stay on the pay
            // form so the visitor can start payment.
            this.paymentState = 'form';
          }
        } else {
          this.pass = res.data.pass ?? null;
          this.goToSuccess();
        }
      },
      error: (err: ErrorResponse) => {
        this.submitting = false;
        this.showSubmitError(err);
      },
    });
  }

  /**
   * Shows why the registration was refused ON the Pay step (a toast in the corner is easy to miss, and there was no way back to fix
   * a mistyped number) and, where it can be corrected, a button that takes the visitor back to that step.
   */
  private showSubmitError(err: ErrorResponse): void {
    const first = err?.errors?.[0];
    this.submitError = first?.value?.[0] ?? 'We could not reach the server. Please check your connection and try again.';
    const key = (first?.key ?? '').replace(/\s/g, '').toLowerCase();

    this.refreshDaysOnFix = key === 'eventdateids';

    if (['mobilenumber', 'email', 'firstname', 'lastname', 'countryid'].includes(key)) {
      this.fixStep = KioskStep.Details;
      this.fixLabel = 'Correct my details';
    } else if (key === 'eventdateids') {
      this.fixStep = KioskStep.Details;
      this.fixLabel = 'Choose my days';
    } else if (['nicnumber', 'passportnumber', 'identificationnumber', 'registration', 'duplicate'].includes(key)) {
      this.fixStep = KioskStep.Id;
      this.fixLabel = 'Check my ID number';
    } else {
      this.fixStep = null;
      this.fixLabel = '';
    }
  }

  private startTerminalAndPoll(invoiceId: string): void {
    // One payment session at a time: a second tap must not open a second charge on the terminal.
    if (this.paymentState === 'waiting') {
      return;
    }
    this.pollSub?.unsubscribe();
    this.pollFailures = 0;
    this.paymentState = 'waiting';
    this.kiosk.startTerminal(invoiceId).subscribe({
      next: (res: ResponseResult<KioskTerminalSession>) => {
        this.terminalSession = res.data;
        this.beginPolling(invoiceId, res.data.sessionId);
      },
      error: (err: ErrorResponse) => {
        this.paymentState = 'form';
        this.toaster.error(err);
      },
    });
  }

  private beginPolling(invoiceId: string, sessionId: string): void {
    this.pollSub?.unsubscribe();
    // exhaustMap, not switchMap: a poll that is still running (an approval is being recorded) must not be cancelled and repeated.
    // A poll that fails (a blip in the connection) is simply asked again; only a lasting outage ends the wait.
    this.pollSub = timer(0, POLL_MS)
      .pipe(
        exhaustMap(() =>
          this.kiosk.getTerminalStatus(invoiceId, sessionId).pipe(catchError((err: ErrorResponse) => of(err)))
        )
      )
      .subscribe((res: ResponseResult<KioskTerminalStatus> | ErrorResponse) => {
        if ('data' in res && res.data) {
          this.pollFailures = 0;
          this.handleTerminalStatus(res.data);
          return;
        }
        this.pollFailures++;
        if (this.pollFailures >= MAX_POLL_FAILURES) {
          this.pollSub?.unsubscribe();
          this.paymentState = 'form';
          this.toaster.error(res as ErrorResponse);
        }
      });
  }

  private handleTerminalStatus(status: KioskTerminalStatus): void {
    switch (status.status) {
      case 'Pending':
        // keep polling
        break;
      case 'Approved':
        // Only advance once the registration is actually finalised server-side.
        if (status.registrationFinalised) {
          this.pollSub?.unsubscribe();
          this.pass = status.pass ?? null;
          this.goToSuccess();
        }
        break;
      case 'Declined':
        this.pollSub?.unsubscribe();
        this.paymentState = 'declined';
        break;
      case 'TimedOut':
        this.pollSub?.unsubscribe();
        this.paymentState = 'timeout';
        break;
      case 'Cancelled':
        this.pollSub?.unsubscribe();
        this.paymentState = 'cancelled';
        break;
    }
  }

  onPayCancel(): void {
    this.pollSub?.unsubscribe();
    const sessionId = this.terminalSession?.sessionId;
    if (sessionId) {
      this.kiosk.cancelTerminal(sessionId).subscribe({
        next: () => {},
        error: () => {}, // best-effort; we still reflect cancelled locally
      });
    }
    this.paymentState = 'cancelled';
  }

  onPayRetry(): void {
    if (this.registration) {
      this.startTerminalAndPoll(this.registration.invoiceId);
    } else {
      this.onPayStart();
    }
  }

  onEnterStaffAssist(): void {
    this.pollSub?.unsubscribe();
    this.paymentState = 'staff-assist';
  }

  onExitStaffAssist(): void {
    this.paymentState = 'form';
  }

  onStaffAssistSubmit(model: KioskStaffAssistPaymentModel): void {
    if (!this.registration) {
      // Staff assistance chosen before any payment was tried: the registration has to exist first (it did nothing at all before).
      this.submitRegistration(false, () => {
        this.paymentState = 'staff-assist';
        this.onStaffAssistSubmit(model);
      });
      return;
    }
    this.staffBusy = true;
    this.kiosk.staffAssistPayment(this.registration.invoiceId, model).subscribe({
      next: (res) => {
        this.staffBusy = false;
        this.pass = res.data?.pass ?? null;
        this.goToSuccess();
      },
      error: (err: ErrorResponse) => {
        this.staffBusy = false;
        // 404: the server does not allow manual payments on a kiosk that is not provisioned as a device (open mode, outside development).
        if ((err as unknown as { status?: number })?.status === 404) {
          this.toaster.error({ errors: [{ key: 'Staff assistance', value: ['Manual payment entry is not available on this kiosk. Please try the card terminal again, or register at the counter.'] }] } as unknown as ErrorResponse);
          return;
        }
        this.toaster.error(err);
      },
    });
  }

  // ===========================================================================
  // Success + reset
  // ===========================================================================
  private goToSuccess(): void {
    this.pollSub?.unsubscribe();
    this.phase = 'success';
    if (this.successTimer) {
      clearTimeout(this.successTimer);
    }
    this.successTimer = setTimeout(() => this.resetToIdle(), SUCCESS_RESET_SECONDS * 1000);
    this.armInactivityTimer();
  }

  onSuccessDone(): void {
    this.resetToIdle();
  }

  resetToIdle(): void {
    this.clearTimers();
    this.pollSub?.unsubscribe();
    this.resetVisitorState();
    this.phase = 'idle';
    this.currentStep = KioskStep.Type;
  }

  /** Wipes ALL in-memory visitor state so nothing carries to the next walk-in. */
  private resetVisitorState(): void {
    this.selectedType = null;
    this.details = null;
    this.identity = null;
    this.selfieFile = null;
    this.registration = null;
    this.terminalSession = null;
    this.pass = null;
    this.paymentState = 'form';
    this.staffBusy = false;
    this.submitting = false;
    this.quotedAmount = null;
    this.quote = null;
    this.availableDays = [];
    this.selectedDayIds = [];
    this.quoteLoading = false;
    this.submitError = '';
    this.fixLabel = '';
    this.fixStep = null;
    this.fixing = false;
    this.pollFailures = 0;
  }

  // ===========================================================================
  // Multipart builder
  // ===========================================================================
  private buildRegistrationFormData(): FormData {
    const fd = new FormData();
    const details = this.details!;
    const type = this.selectedType!;
    const identity = this.identity;
    const isNic = identity?.identityType === 'NIC';

    fd.append('VisitorIdentityType', identity?.identityType ?? 'NIC');
    if (identity?.idNumber) {
      fd.append(isNic ? 'NICNumber' : 'PassportNumber', identity.idNumber);
    }
    fd.append('CountryId', details.countryId ?? '');
    fd.append('FirstName', details.firstName ?? '');
    fd.append('LastName', details.lastName ?? '');
    fd.append('MobileNumber', details.mobileNumber ?? '');
    if (details.companyName) {
      fd.append('CompanyName', details.companyName);
    }
    if (details.email) {
      fd.append('Email', details.email);
    }
    if (details.address) {
      fd.append('Address', details.address);
    }
    fd.append('PassCategoryId', type.id);
    // The days chosen (only when the visitor had a choice): the server refuses a day that has passed.
    if (this.availableDays.length > 1) {
      this.selectedDayIds.forEach((id, i) => fd.append(`EventDateIDs[${i}]`, id));
    }

    // NOTE (stubbed): EventDateIDs[] / PavilionSessionIDs[] are not collected on
    // the kiosk — the approved B2 capture scope is visitor details + ID +
    // selfie only, with no day/pavilion selectors. Sent empty; wire real GUIDs
    // here once kiosk day/pavilion selection is in scope.

    // Identity files as KeyValuePair<AttachmentType, IFormFile>:
    // selfie → ProfileImage (the kiosk no longer collects a photo of the ID document: the number is typed and the team checks the document at the entrance).
    let fileIndex = 0;
    if (this.selfieFile) {
      fd.append(`Files[${fileIndex}].Key`, 'ProfileImage');
      fd.append(`Files[${fileIndex}].Value`, this.selfieFile);
      fileIndex++;
    }
    return fd;
  }
}
