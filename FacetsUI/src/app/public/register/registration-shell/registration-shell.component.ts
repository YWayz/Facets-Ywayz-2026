import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SearchRequestModel } from 'src/app/core/models/search-request.model';
import { PublicSiteEventSummaryModel } from '../../models/public-site-event-summary.model';
import { SharedModule } from 'src/app/shared/shared.module';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { VisitorTypeSelectorComponent } from '../visitor-type-selector/visitor-type-selector.component';
import { RegistrationDetailsFormComponent } from '../registration-details-form/registration-details-form.component';
import { PaymentSummaryCardComponent } from '../payment-summary-card/payment-summary-card.component';
import { PaymentMethodSelectorComponent } from '../payment-method-selector/payment-method-selector.component';
import { ComplimentaryBannerComponent } from '../complimentary-banner/complimentary-banner.component';
import { IdentityUploadStepComponent, IdentityUploadResult } from '../identity-upload-step/identity-upload-step.component';
import { ProcessingOverlayComponent } from '../processing-overlay/processing-overlay.component';
import { PassCardComponent } from '../pass-card/pass-card.component';
import { PavilionPickerComponent } from '../pavilion-picker/pavilion-picker.component';
import { ReceiptMethod } from '../receipt-box/receipt-box.component';
import { PassDisplayData } from 'src/app/shared/components/app-qr-display/pass-display-data.model';
import {
  RegistrationStep,
  REGISTRATION_STEP_LABELS,
  VisitorType,
  RegistrationDetails,
  PublicPassCategoryDto,
  CheckoutResult,
  PassView,
  PriceQuote,
  PavilionOption,
  CountryDetail,
  QuoteDay,
} from '../models/registration.models';
import { PublicSiteService } from '../../services/public-site.service';
import { LookupsService } from 'src/app/core/services/lookups.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { AppBadgeVariant } from 'src/app/shared/components/app-badge/app-badge.component';
import { appConstant } from 'src/app/core/extensions/app-constants';

// Cycle badge colours across the loaded pass categories (token-driven variants).
const BADGE_VARIANTS: AppBadgeVariant[] = ['info', 'success', 'error', 'gold', 'warning'];

// localStorage keys used to carry the pending checkout across the payment-gateway
// redirect (the success return page reads them back — the gateway only returns
// the invoiceId in the query string).
const PENDING_REGISTRATION_ID = 'facetsPendingRegistrationId';
const PENDING_INVOICE_ID = 'facetsPendingInvoiceId';

@Component({
  selector: 'facets-registration-shell',
  templateUrl: './registration-shell.component.html',
  styleUrls: ['./registration-shell.component.scss'],
  standalone: true,
  imports: [
    SharedModule,
    FormsModule,
    PublicHeaderComponent,
    VisitorTypeSelectorComponent,
    RegistrationDetailsFormComponent,
    PaymentSummaryCardComponent,
    PaymentMethodSelectorComponent,
    ComplimentaryBannerComponent,
    IdentityUploadStepComponent,
    ProcessingOverlayComponent,
    PassCardComponent,
    PavilionPickerComponent,
  ],
})
export class RegistrationShellComponent implements OnInit, OnDestroy {
  readonly Step = RegistrationStep;
  readonly stepLabels = REGISTRATION_STEP_LABELS;

  private publicSite = inject(PublicSiteService);
  private lookups = inject(LookupsService);
  private toaster = inject(ToasterService);

  // Loaded from the backend on init.
  visitorTypes: VisitorType[] = [];
  countries: CountryDetail[] = [];
  // What the first screen is waiting for: the pass types and the country list.
  loadState: 'loading' | 'ready' | 'error' | 'empty' = 'loading';
  private categoriesLoaded = false;
  private countriesLoaded = false;
  private categoriesById = new Map<string, PublicPassCategoryDto>();
  private countryNameById = new Map<string, string>();

  private route = inject(ActivatedRoute);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  // Shown in the page header; filled from the selected event (applyEvent).
  eventName = '';
  /** Pavilions open to the chosen pass type (empty when the event has none) and the sessions the visitor ticked. */
  pavilionOptions: PavilionOption[] = [];
  selectedPavilionSessionIds: string[] = [];
  /** The event allows Pay at Event (register now, pay at the counter). From the event's own setting. */
  payLaterEnabled = false;
  /** Year shown in the consent wording (taken from the event). */
  eventYear = '';
  /** The consent the old online form asked for before any payment (data processing + sharing with sponsors). Required. */
  sponsorConsent = false;
  /** Set once a visitor has registered with Pay at Event: the confirmation is shown instead of a pass. */
  payAtEventResult: { amount: string } | null = null;
  eventDescription = '';
  eventDatesLabel = '';
  eventDayCount = 0;

  // Resolved in ngOnInit (see resolveEvent) - it must not depend on the old landing page having been visited.
  private eventId = '';

  currentStep: RegistrationStep = RegistrationStep.VisitorType;
  selectedType: VisitorType | null = null;
  selectedTypeId: string | null = null;
  inviteCode = '';
  details: RegistrationDetails | null = null;
  // What was typed on the details step but not submitted yet (kept when the visitor goes Back).
  detailsDraft: RegistrationDetails | null = null;
  identity: IdentityUploadResult | null = null;
  // What was typed on the identity step but not submitted (kept when the visitor goes back).
  identityDraft: IdentityUploadResult | null = null;

  // The event days chosen (ids), and the days still open for registration (from the quote).
  selectedDayIds: string[] = [];
  availableDays: QuoteDay[] = [];

  processingVisible = false;

  // The real total for the selected pass (server-computed: remaining event days, after discounts).
  // The card shows only a RATE (e.g. per day); the amount to pay comes from here.
  quote: PriceQuote | null = null;
  quoteLoading = false;
  quoteFailed = false;

  // Populated once the registration is created (checkout) and the pass is loaded.
  passData: PassDisplayData | null = null;
  passTransactionRef = '';
  // Wallet passes are disabled server-side; keep the buttons hidden by default.
  readonly walletEnabled = false;

  ngOnInit(): void {
    // Lets the stylesheet move toast messages away from the buttons while this page is open.
    document.body.classList.add('reg-wizard');
    // The first history entry is step 1, so the browser Back button can step through the wizard.
    history.replaceState({ ...(history.state ?? {}), regStep: RegistrationStep.VisitorType }, '');
    this.loadCountries();
    this.resolveEvent();
  }

  ngOnDestroy(): void {
    document.body.classList.remove('reg-wizard');
  }

  /** Try again after the first screen failed to load. */
  retryLoad(): void {
    this.loadState = 'loading';
    this.categoriesLoaded = false;
    this.countriesLoaded = false;
    this.loadCountries();
    this.resolveEvent();
  }

  private updateLoadState(failed = false): void {
    if (failed) {
      this.loadState = 'error';
    } else if (this.categoriesLoaded && this.countriesLoaded) {
      this.loadState = this.visitorTypes.length > 0 ? 'ready' : 'empty';
    }
  }

  // ---- Browser Back / Forward: step through the wizard instead of leaving it (and losing the data) ----
  private get furthestStep(): RegistrationStep {
    if (this.currentStep === RegistrationStep.Pass) {
      return RegistrationStep.Pass;
    }
    if (this.identity) {
      return RegistrationStep.Payment;
    }
    if (this.details) {
      return RegistrationStep.Identity;
    }
    return this.selectedType ? RegistrationStep.Details : RegistrationStep.VisitorType;
  }

  @HostListener('window:popstate', ['$event'])
  onPopState(event: PopStateEvent): void {
    // Once the pass is issued the registration is done: Back must not reopen the payment step.
    if (this.currentStep === RegistrationStep.Pass) {
      history.pushState({ ...(history.state ?? {}), regStep: RegistrationStep.Pass }, '');
      return;
    }
    const step = typeof event.state?.regStep === 'number' ? (event.state.regStep as RegistrationStep) : RegistrationStep.VisitorType;
    this.currentStep = Math.min(step, this.furthestStep);
    this.scrollToTop();
  }

  private goTo(step: RegistrationStep): void {
    this.currentStep = step;
    history.pushState({ ...(history.state ?? {}), regStep: step }, '');
    this.scrollToTop();
  }

  /**
   * Decides which event this wizard registers for, so /register works when opened directly (the old
   * landing page used to be the only thing that stored the event). Order: ?event=<id> link, then the
   * stored event if it is still an open public event, then the first open public event.
   * The chosen id is written back to storage because the HTTP interceptor sends it as x-facets-event-id.
   */
  private resolveEvent(): void {
    const fromLink = this.route.snapshot.queryParamMap.get('event') ?? '';
    const stored = localStorage.getItem(appConstant.selectedEventId) ?? '';

    this.publicSite.getAllEvents(new SearchRequestModel(50, 1)).subscribe({
      next: (res: ResponseResult<PublicSiteEventSummaryModel[]>) => {
        const open = (res.data ?? []).filter((e) => !e.isUpComming);
        const known = (id: string) => !!id && open.some((e) => e.id.toLowerCase() === id.toLowerCase());

        const chosen = known(fromLink) ? fromLink : known(stored) ? stored : open[0]?.id ?? '';

        if (!chosen) {
          this.categoriesLoaded = true;
          this.visitorTypes = [];
          this.updateLoadState();
          return;
        }

        this.eventId = chosen;
        localStorage.setItem(appConstant.selectedEventId, chosen);
        this.applyEvent(open.find((e) => e.id.toLowerCase() === chosen.toLowerCase()));
        this.loadPassCategories();
      },
      error: (err: ErrorResponse) => {
        this.updateLoadState(true);
        this.toaster.error(err);
      },
    });
  }

  /** Fills the page header (name, dates, blurb) from the selected event instead of fixed text. */
  private applyEvent(event?: PublicSiteEventSummaryModel): void {
    if (!event) {
      return;
    }
    this.eventName = event.name;
    this.payLaterEnabled = event.payLaterForOnlineRegistration === true;
    this.eventYear = /(20\d\d)/.exec(event.name)?.[1]
      ?? (event.eventDates?.length ? `${new Date(event.eventDates[0]).getUTCFullYear()}` : '');
    this.eventDescription = event.description ?? '';

    const days = (event.eventDates ?? []).map((d) => new Date(d)).sort((a, b) => a.getTime() - b.getTime());
    this.eventDayCount = days.length;

    // Event days are stored as UTC midnights, so format in UTC to avoid shifting to the previous day.
    const fmt = (d: Date, withYear: boolean) =>
      d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

    if (days.length === 1) {
      this.eventDatesLabel = fmt(days[0], true);
    } else if (days.length > 1) {
      this.eventDatesLabel = `${fmt(days[0], false)} – ${fmt(days[days.length - 1], true)}`;
    }
  }

  // ---- Data loading ----
  private loadPassCategories(): void {
    if (!this.eventId) {
      this.toaster.warning('No event selected. Please start from the event page.');
      return;
    }
    this.publicSite.getPublicPassCategories(this.eventId).subscribe({
      next: (res: ResponseResult<PublicPassCategoryDto[]>) => {
        const list = res.data ?? [];
        this.categoriesById.clear();
        list.forEach((c) => this.categoriesById.set(c.id, c));
        this.visitorTypes = list.map((c, i) => this.toVisitorType(c, i));
        this.categoriesLoaded = true;
        this.updateLoadState();
      },
      error: (err: ErrorResponse) => {
        this.updateLoadState(true);
        this.toaster.error(err);
      },
    });
  }

  private loadCountries(): void {
    this.lookups.getCountriesDetailed().subscribe({
      next: (res: ResponseResult<CountryDetail[]>) => {
        this.countries = res.data ?? [];
        this.countryNameById.clear();
        this.countries.forEach((c) => this.countryNameById.set(c.id, c.name));
        this.countriesLoaded = true;
        this.updateLoadState();
      },
      error: (err: ErrorResponse) => {
        this.updateLoadState(true);
        this.toaster.error(err);
      },
    });
  }

  private toVisitorType(c: PublicPassCategoryDto, index: number): VisitorType {
    const setting = c.passCategorySettings?.[0];
    const rate = setting?.rate ?? 0;
    const chargeable = (setting?.isChargeable ?? false) && rate > 0;
    return {
      id: c.id,
      rate: chargeable ? rate : 0,
      name: c.name,
      description: c.description ?? '',
      tag: c.passTypeName || this.passTypeLabel(c.visitorPassCategoryType),
      fee: chargeable ? `LKR ${rate.toLocaleString('en-LK')}` : 'Complimentary',
      feeUnit: `${setting?.rateType}` === 'FlatRate' || `${setting?.rateType}` === '1' ? 'per person' : 'per day',
      badgeVariant: BADGE_VARIANTS[index % BADGE_VARIANTS.length],
      isComplimentary: !chargeable,
      requiresInviteCode: false,
      foreignOnly: c.foreignOnly === true,
    };
  }

  private passTypeLabel(type: string | number): string {
    const map: Record<string, string> = { '1': 'Per-Day Pass', '2': 'Common Pass', PerDayPass: 'Per-Day Pass', CommonPass: 'Common Pass' };
    return map[`${type}`] ?? 'Pass';
  }

  // ---- Derived view state ----
  get showCompany(): boolean {
    const name = this.selectedType?.name?.toLowerCase() ?? '';
    return name.includes('buyer') || name.includes('trade');
  }

  get summaryVisitorType(): string {
    return this.selectedType?.name ?? '';
  }

  get summaryDays(): string {
    // The checkout registers the days still ahead (the server decides; the quote reports how many).
    const days = this.quote?.days ?? (this.selectedDayIds.length || this.eventDayCount);
    if (days > 0) {
      return days === 1 ? '1 day' : `${days === this.eventDayCount ? 'All ' : ''}${days} days`;
    }
    return 'All days';
  }

  /** The line under the day buttons: what the chosen days cost, and when a multi-day price applies. */
  get quoteText(): string {
    if (!this.quote) {
      return '';
    }
    if (this.quote.isComplimentary) {
      return 'Complimentary admission';
    }
    const days = this.quote.days;
    const dayWord = days === 1 ? '1 day' : `${days} days`;
    const rate = this.selectedType?.rate ?? 0;
    const full = rate * days;
    const saving = full - this.quote.amount;
    const base = `Total for ${dayWord}: LKR ${this.quote.amount.toLocaleString('en-LK')}`;
    return days > 1 && saving > 0 ? `${base} (multi-day price applied, you save LKR ${saving.toLocaleString('en-LK')})` : base;
  }

  /** What the visitor will actually be charged (server quote). Falls back to the rate only if the quote is unavailable. */
  get summaryAmount(): string {
    if (this.quote) {
      return this.quote.isComplimentary ? 'Complimentary' : `LKR ${this.quote.amount.toLocaleString('en-LK')}`;
    }
    return this.selectedType?.fee ?? '';
  }

  get isComplimentary(): boolean {
    // Once the quote is in it is the truth (it is the same calculation as the invoice).
    return this.quote ? this.quote.isComplimentary : !!this.selectedType?.isComplimentary;
  }

  get canPay(): boolean {
    // Do not let anyone pay before the real total is known: the card only shows a per-day rate.
    return !this.quoteLoading && !this.quoteFailed && !!this.quote;
  }

  get passPaymentMethod(): ReceiptMethod {
    if (this.isComplimentary) {
      return 'complimentary';
    }
    return 'online';
  }

  // ---- Step 1 · Type ----
  onTypeSelected(type: VisitorType): void {
    this.selectedType = type;
    this.selectedTypeId = type.id;
    // A different pass starts again from all the remaining days.
    this.selectedDayIds = [];
    this.availableDays = [];
    this.selectedPavilionSessionIds = [];
    this.pavilionOptions = [];
    this.loadQuote(type);
    this.loadPavilionOptions(type);
  }

  /** Pavilions open to this pass type. A failure just means no pavilion section is shown. */
  private loadPavilionOptions(type: VisitorType): void {
    this.publicSite.getPavilionOptions(this.eventId, type.id).subscribe({
      next: (res: ResponseResult<PavilionOption[]>) => {
        if (this.selectedTypeId === type.id) {
          this.pavilionOptions = res.data ?? [];
        }
      },
      error: () => {
        if (this.selectedTypeId === type.id) {
          this.pavilionOptions = [];
        }
      },
    });
  }

  /** The visitor ticked or un-ticked pavilion sessions: the total follows. */
  onPavilionChange(ids: string[]): void {
    this.selectedPavilionSessionIds = ids;
    if (this.selectedType) {
      this.loadQuote(this.selectedType, this.selectedDayIds);
    }
  }

  /** Sessions on a day that is no longer part of the registration are dropped. */
  private keepPavilionSessionsOnDays(dayIds: string[]): void {
    if (this.selectedPavilionSessionIds.length === 0 || dayIds.length === 0) {
      return;
    }
    const onDay = new Set(this.pavilionOptions.flatMap((o) => o.sessions).filter((s) => dayIds.includes(s.eventDateId)).map((s) => s.id));
    this.selectedPavilionSessionIds = this.selectedPavilionSessionIds.filter((id) => onDay.has(id));
  }

  /** The visitor chose different days: ask the server for the price of exactly those days. */
  onDaysChange(dayIds: string[]): void {
    this.selectedDayIds = dayIds;
    this.keepPavilionSessionsOnDays(dayIds);
    if (this.selectedType) {
      this.loadQuote(this.selectedType, dayIds);
    }
  }

  private loadQuote(type: VisitorType, dayIds?: string[]): void {
    this.quoteFailed = false;
    this.quoteLoading = true;
    this.publicSite.getPassQuote(this.eventId, type.id, dayIds, this.selectedPavilionSessionIds).subscribe({
      next: (res: ResponseResult<PriceQuote>) => {
        // Ignore a late answer for a pass that is no longer selected.
        if (this.selectedTypeId === type.id) {
          this.quote = res.data;
          this.availableDays = res.data.availableDays ?? [];
          this.selectedDayIds = this.availableDays.filter((d) => d.selected).map((d) => d.id);
          this.quoteLoading = false;
        }
      },
      error: () => {
        if (this.selectedTypeId === type.id) {
          this.quoteLoading = false;
          this.quoteFailed = true;
          this.quote = null;
          this.toaster.warning('Could not confirm the price for this pass. Please try again.');
        }
      },
    });
  }

  onInviteCodeChange(code: string): void {
    this.inviteCode = code;
  }

  goToDetails(): void {
    this.goTo(RegistrationStep.Details);
  }

  /** Remembers what is typed on the details step, however the visitor leaves it (button or browser Back). */
  onDetailsDraft(draft: RegistrationDetails): void {
    this.detailsDraft = draft;
  }

  backToType(draft?: RegistrationDetails): void {
    if (draft) {
      this.detailsDraft = draft;
    }
    this.goTo(RegistrationStep.VisitorType);
  }

  // ---- Step 2 · Details/OTP ----
  onDetailsSubmitted(details: RegistrationDetails): void {
    this.details = details;
    this.goTo(RegistrationStep.Identity);
  }

  // ---- Step 3 · Identity (files held in state; no API call here) ----
  onIdentityComplete(result: IdentityUploadResult): void {
    this.identity = result;
    this.identityDraft = result;
    if (!this.details || !this.selectedType) {
      this.goTo(RegistrationStep.Payment);
      return;
    }

    // Ask the records now, not at the Pay button: an ID that belongs to a different mobile number is refused here, before payment.
    const isNic = result.idType === 'nic';
    this.identityChecking = true;
    this.identityError = '';
    this.publicSite
      .checkIdentity({
        visitorIdentityType: isNic ? 'NIC' : 'Passport',
        ...(isNic ? { nicNumber: result.idNumber } : { passportNumber: result.idNumber }),
        mobileNumber: this.details.mobileE164 || this.details.mobile || '',
        passCategoryId: this.selectedType.id,
      })
      .subscribe({
        next: () => {
          this.identityChecking = false;
          this.goTo(RegistrationStep.Payment);
        },
        error: (err: ErrorResponse) => {
          this.identityChecking = false;
          this.identityError = err?.errors?.[0]?.value?.[0] ?? 'We could not check this ID. Please try again.';
        },
      });
  }

  /** What the ticked pavilion sessions add, as text for the picker. */
  get pavilionAmountText(): string {
    return this.quote?.pavilionAmount ? `LKR ${this.quote.pavilionAmount.toLocaleString('en-LK')}` : '';
  }

  /** True while the ID is checked against the records, and the reason when the check refused it. */
  identityChecking = false;
  identityError = '';

  onIdentityDraft(draft: IdentityUploadResult): void {
    this.identityDraft = draft;
  }

  backToDetails(): void {
    this.goTo(RegistrationStep.Details);
  }

  // ---- Step 4 · Payment ----
  backToIdentity(): void {
    this.goTo(RegistrationStep.Identity);
  }

  /** Zero-fee path: create the registration, then jump straight to the pass. */
  onComplimentaryContinue(): void {
    if (!this.sponsorConsent) {
      return;
    }
    this.submitCheckout();
  }

  /** Wording of the consent tick box (the same words as the old online form). */
  get consentText(): string {
    const y = this.eventYear;
    return `I hereby give my consent to Facets International Gem and Jewellery Show ${y} and Sri Lanka Gem and Jewellery Association for the processing of my above personal data for the event registration, sharing with Facets ${y} sponsors and trade partners for their respective offers, promotions, and prospective business opportunities.`;
  }

  /** Pay at Event: register now, pay at the counter on arrival. */
  payAtEvent(): void {
    if (!this.sponsorConsent) {
      return;
    }
    this.submitCheckout(true);
  }

  /** Paid path: create the registration, then initiate gateway payment. */
  pay(): void {
    this.submitCheckout();
  }

  private submitCheckout(payAtEvent = false): void {
    if (!this.details || !this.selectedType) {
      return;
    }
    this.processingVisible = true;

    const formData = this.buildCheckoutFormData(this.details, this.selectedType, this.identity);

    if (payAtEvent) {
      formData.append('PayAtEvent', 'true');
    }

    this.publicSite.checkout(formData).subscribe({
      next: (res: ResponseResult<CheckoutResult>) => {
        const result = res.data;
        if (result.payAtEvent) {
          // Registered, nothing paid: the counter takes the payment and the pass is issued then.
          this.processingVisible = false;
          this.payAtEventResult = { amount: this.summaryAmount };
          this.goTo(RegistrationStep.Pass);
        } else if (result.requiresPayment) {
          // Carry the ids across the gateway redirect so the return page can load the pass.
          localStorage.setItem(PENDING_REGISTRATION_ID, result.registrationId);
          localStorage.setItem(PENDING_INVOICE_ID, result.invoiceId);
          this.initiatePayment(result.invoiceId);
        } else {
          // Zero-fee: registration is already confirmed + pass issued.
          this.loadPassAndShow(result.registrationId);
        }
      },
      error: (err: ErrorResponse) => {
        this.processingVisible = false;
        this.toaster.error(err);
      },
    });
  }

  private initiatePayment(invoiceId: string): void {
    this.publicSite.payCheckout(invoiceId).subscribe({
      next: (res: ResponseResult<{ redirectUrl: string }>) => {
        window.location.href = res.data.redirectUrl;
      },
      error: (err: ErrorResponse) => {
        this.processingVisible = false;
        this.toaster.error(err);
      },
    });
  }

  private loadPassAndShow(registrationId: string): void {
    this.publicSite.getPass(registrationId).subscribe({
      next: (res: ResponseResult<PassView>) => {
        this.processingVisible = false;
        this.passData = this.buildPassData(res.data);
        this.passTransactionRef = res.data.referenceNumber;
        this.goTo(RegistrationStep.Pass);
      },
      error: (err: ErrorResponse) => {
        this.processingVisible = false;
        this.toaster.error(err);
      },
    });
  }

  // ---- Step 5 · Pass ----
  downloadPassPdf(): void {
    if (!this.passData) {
      return;
    }
    // ref holds the registrationId (set in buildPassData).
    this.publicSite.downloadPassPdf(this.passRegistrationId).subscribe({
      next: (blob: Blob) => this.saveBlob(blob, `facets-pass-${this.passData?.ref ?? 'entry'}.pdf`),
      error: (err: ErrorResponse) => this.toaster.error(err),
    });
  }

  private passRegistrationId = '';

  private buildCheckoutFormData(
    details: RegistrationDetails,
    type: VisitorType,
    identity: IdentityUploadResult | null
  ): FormData {
    const fd = new FormData();
    const isNic = (identity?.idType ?? '') === 'nic';

    fd.append('VisitorIdentityType', isNic ? 'NIC' : 'Passport');
    if (identity?.idNumber) {
      fd.append(isNic ? 'NICNumber' : 'PassportNumber', identity.idNumber);
    }
    fd.append('CountryId', details.countryId ?? '');
    fd.append('FirstName', details.firstName ?? '');
    fd.append('LastName', details.lastName ?? '');
    // International format (+94771234567): the number that was verified with the code.
    fd.append('MobileNumber', details.mobileE164 || details.mobile || '');
    if (details.company) {
      fd.append('CompanyName', details.company);
    }
    if (details.email) {
      fd.append('Email', details.email);
    }
    if (details.address) {
      fd.append('Address', details.address);
    }
    fd.append('PassCategoryId', type.id);
    this.selectedPavilionSessionIds.forEach((id, i) => fd.append(`PavilionSessionIDs[${i}]`, id));
    // The days chosen on the details step (real event-date ids). None selected = the server uses all remaining days.
    this.selectedDayIds.forEach((id, i) => fd.append(`EventDateIDs[${i}]`, id));

    // Identity files, same KeyValuePair<AttachmentType, IFormFile> shape the
    // visitor-documents upload uses: selfie → ProfileImage, ID → NIC/OtherAttachment.
    let fileIndex = 0;
    if (identity?.selfieFile) {
      fd.append(`Files[${fileIndex}].Key`, 'ProfileImage');
      fd.append(`Files[${fileIndex}].Value`, identity.selfieFile);
      fileIndex++;
    }
    if (identity?.idFile) {
      fd.append(`Files[${fileIndex}].Key`, isNic ? 'NIC' : 'OtherAttachment');
      fd.append(`Files[${fileIndex}].Value`, identity.idFile);
      fileIndex++;
    }
    return fd;
  }

  /** Maps the backend pass view + known flow state onto the display model. */
  private buildPassData(pass: PassView): PassDisplayData {
    this.passRegistrationId = pass.registrationId;
    const dates = pass.eventDates?.join(' · ') ?? '';
    return {
      ref: pass.referenceNumber,
      visitorName: `${pass.visitorFirstName} ${pass.visitorLastName}`.trim(),
      organisation: this.details?.company || undefined,
      passCategory: pass.passCategoryName,
      eventName: pass.eventName,
      eventDates: dates,
      venue: '',
      country: pass.countryName ?? this.countryNameById.get(this.details?.countryId ?? '') ?? '',
      validDates: pass.eventDates ?? [],
      zoneAccess: [],
      qrPayload: pass.passToken,
      isPaid: !this.isComplimentary,
      paymentMethod: this.isComplimentary ? undefined : 'Online',
      amountPaid: this.isComplimentary ? undefined : pass.amountPaid ? `LKR ${pass.amountPaid.toLocaleString('en-LK')}` : this.selectedType?.fee,
      isComplimentary: this.isComplimentary,
    };
  }

  private saveBlob(blob: Blob, fileName: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  /** Brings the stepper (and the step under it) into view: the hero above it is tall, so the top of the page is not enough. */
  private scrollToTop(): void {
    setTimeout(() => {
      const target = this.host.nativeElement.querySelector('.reg-page__stepper');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }
}
