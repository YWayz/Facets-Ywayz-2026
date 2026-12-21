import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { SharedModule } from 'src/app/shared/shared.module';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { InvoiceService } from 'src/app/modules/visitor/services/invoice.service';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { PassCardComponent } from '../pass-card/pass-card.component';
import { PublicSiteService } from '../../services/public-site.service';
import { PassDisplayData } from 'src/app/shared/components/app-qr-display/pass-display-data.model';
import { PassView } from '../models/registration.models';

const PENDING_REGISTRATION_ID = 'facetsPendingRegistrationId';
const POLL_INTERVAL_MS = 3000;
const MAX_POLLS = 10; // about 30 seconds

type SuccessState = 'checking' | 'paid' | 'failed';

/**
 * Payment-gateway return page for the redesigned flow. The backend builds the
 * return URL as {FEUrl}/registration/payment-success?invoiceId=... — only the
 * invoiceId is in the query. The pending registrationId is read back from
 * localStorage (set by the shell before the redirect) so the pass can be loaded.
 *
 * Polls the invoice payment-status until paid, then loads and renders the pass.
 */
@Component({
  selector: 'facets-payment-success',
  templateUrl: './payment-success.component.html',
  styleUrls: ['./payment-success.component.scss'],
  standalone: true,
  imports: [SharedModule, PublicHeaderComponent, PassCardComponent],
})
export class PaymentSuccessComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private invoiceService = inject(InvoiceService);
  private publicSite = inject(PublicSiteService);
  private toaster = inject(ToasterService);

  state: SuccessState = 'checking';
  passData: PassDisplayData | null = null;
  passTransactionRef = '';
  readonly walletEnabled = false;
  isComplimentary = false;

  private invoiceId?: string;
  private registrationId = localStorage.getItem(PENDING_REGISTRATION_ID) ?? '';
  private pollCount = 0;
  private pollSub?: Subscription;

  ngOnInit(): void {
    this.route.queryParams.subscribe((params: Params) => {
      this.invoiceId = params['invoiceId'];
      if (!this.invoiceId) {
        this.state = 'failed';
        return;
      }
      // A gateway that reports the outcome in the return address (status=failed / declined / cancelled) is believed at
      // once, so a declined buyer is not left waiting while we poll for a payment that will never arrive. The
      // "Check again" button still asks the server, so a wrong or forged value cannot hide a real payment.
      const reported = String(params['status'] ?? '').toLowerCase();
      if (['failed', 'declined', 'cancelled', 'canceled'].includes(reported)) {
        this.state = 'failed';
        return;
      }
      this.poll();
    });
  }

  private poll(): void {
    if (!this.invoiceId) {
      return;
    }
    // REUSE of the legacy invoice payment-status check (GET invoices/{id}/payment-status).
    // NOTE: that endpoint is not under /api/public; whether the public-site bearer is
    // authorised for it at runtime is unconfirmed — flagged. On a 401/403 the token
    // interceptor redirects to /login, which would surface the issue in testing.
    this.invoiceService.checkPaymentStatus(this.invoiceId).subscribe({
      next: (res: ResponseResult<boolean>) => {
        if (res.data) {
          this.onPaid();
          return;
        }
        this.pollCount++;
        if (this.pollCount >= MAX_POLLS) {
          this.state = 'failed';
          return;
        }
        this.pollSub = timer(POLL_INTERVAL_MS).subscribe(() => this.poll());
      },
      error: (err: ErrorResponse) => {
        this.state = 'failed';
        this.toaster.error(err);
      },
    });
  }

  private onPaid(): void {
    if (!this.registrationId) {
      // Paid but we lost the registrationId (e.g. storage cleared). Show success
      // without the live pass rather than erroring out.
      this.state = 'paid';
      this.toaster.success('Payment confirmed.');
      return;
    }
    this.publicSite.getPass(this.registrationId).subscribe({
      next: (res: ResponseResult<PassView>) => {
        this.passData = this.buildPassData(res.data);
        this.passTransactionRef = res.data.referenceNumber;
        this.state = 'paid';
        localStorage.removeItem(PENDING_REGISTRATION_ID);
        localStorage.removeItem('facetsPendingInvoiceId');
      },
      error: (err: ErrorResponse) => {
        this.state = 'paid';
        this.toaster.error(err);
      },
    });
  }

  retryPayment(): void {
    if (!this.invoiceId) {
      this.goHome();
      return;
    }
    this.publicSite.payCheckout(this.invoiceId).subscribe({
      next: (res: ResponseResult<{ redirectUrl: string }>) => {
        window.location.href = res.data.redirectUrl;
      },
      error: (err: ErrorResponse) => this.toaster.error(err),
    });
  }

  retryStatus(): void {
    this.pollCount = 0;
    this.state = 'checking';
    this.poll();
  }

  goHome(): void {
    this.router.navigate(['/']);
  }

  downloadPassPdf(): void {
    if (!this.registrationId) {
      return;
    }
    this.publicSite.downloadPassPdf(this.registrationId).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `facets-pass-${this.passData?.ref ?? 'entry'}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err: ErrorResponse) => this.toaster.error(err),
    });
  }

  private buildPassData(pass: PassView): PassDisplayData {
    this.isComplimentary = !pass.amountPaid;
    return {
      ref: pass.referenceNumber,
      visitorName: `${pass.visitorFirstName} ${pass.visitorLastName}`.trim(),
      passCategory: pass.passCategoryName,
      eventName: pass.eventName,
      eventDates: pass.eventDates?.join(' · ') ?? '',
      venue: '',
      country: pass.countryName ?? '',
      validDates: pass.eventDates ?? [],
      zoneAccess: [],
      qrPayload: pass.passToken,
      isPaid: !!pass.amountPaid,
      paymentMethod: 'Online',
      amountPaid: pass.amountPaid ? `LKR ${pass.amountPaid.toLocaleString('en-LK')}` : undefined,
      isComplimentary: !pass.amountPaid,
    };
  }

  ngOnDestroy(): void {
    this.pollSub?.unsubscribe();
  }
}
