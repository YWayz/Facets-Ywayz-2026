import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SharedModule } from 'src/app/shared/shared.module';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { PublicHeaderComponent } from '../public-header/public-header.component';
import { PassCardComponent } from '../pass-card/pass-card.component';
import { PublicSiteService } from '../../services/public-site.service';
import { PassDisplayData } from 'src/app/shared/components/app-qr-display/pass-display-data.model';
import { PassView } from '../models/registration.models';

type LinkState = 'loading' | 'ready' | 'invalid';

/**
 * Opens a pass from the link in the confirmation email: /registration/pass?t=<signed pass token>.
 * The visitor is normally on a different device from the one they registered on, so there is no
 * login or stored registration here; the signed token in the link is the credential.
 */
@Component({
  selector: 'facets-pass-link',
  templateUrl: './pass-link.component.html',
  styleUrls: ['../payment-success/payment-success.component.scss'],
  standalone: true,
  imports: [SharedModule, PublicHeaderComponent, PassCardComponent],
})
export class PassLinkComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private publicSite = inject(PublicSiteService);
  private toaster = inject(ToasterService);

  state: LinkState = 'loading';
  passData: PassDisplayData | null = null;
  passTransactionRef = '';
  isComplimentary = false;
  readonly walletEnabled = false;

  private passToken = '';

  ngOnInit(): void {
    this.passToken = this.route.snapshot.queryParamMap.get('t') ?? '';

    if (!this.passToken) {
      this.state = 'invalid';
      return;
    }

    this.publicSite.getPassByLink(this.passToken).subscribe({
      next: (res: ResponseResult<PassView>) => {
        this.passData = this.buildPassData(res.data);
        this.passTransactionRef = res.data.referenceNumber;
        this.state = 'ready';
      },
      // The server gives one generic "not found" for a bad, expired or revoked link.
      error: () => (this.state = 'invalid'),
    });
  }

  downloadPassPdf(): void {
    this.publicSite.downloadPassPdfByLink(this.passToken).subscribe({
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
}
