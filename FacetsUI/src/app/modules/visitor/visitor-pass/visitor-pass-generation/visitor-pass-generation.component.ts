import { Component, ElementRef, ViewChild, ViewEncapsulation, inject } from '@angular/core';
import { ActivatedRoute, Params, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { QRCodeModule } from 'angularx-qrcode';
import { forkJoin } from 'rxjs';
import { VisitorPassService } from '../../services/visitor-pass.service';
import { ResponseResult } from 'src/app/core/models/response-result.model';
import { ErrorResponse } from 'src/app/core/models/error-response.model';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { VisitorPassCardModel } from '../../models/visitor-pass-card.model';
import { SharedModule } from 'src/app/shared/shared.module';
import { PASS_CARD_CSS, PASS_PRINT_PAGE_CSS } from './pass-card.styles';

const BRAND_BLUE = '#3369AF';

/**
 * Pass Generation > Generate pass: the printed counter pass (visitor badge, 92 x 140 mm).
 * The QR is the signed pass token (the same one the email pass and the kiosk badge carry): it is the only code the gate accepts.
 * The pass is drawn as HTML and printed as a sharp vector page at true size.
 */
@Component({
  selector: 'facets-visitor-pass-generation',
  templateUrl: './visitor-pass-generation.component.html',
  styleUrls: ['./visitor-pass-generation.component.scss'],
  standalone: true,
  imports: [SharedModule, CommonModule, QRCodeModule, RouterLink],
  encapsulation: ViewEncapsulation.None,
  styles: [PASS_CARD_CSS]
})
export class VisitorPassGenerationComponent {
  isBlocked = false;
  // Stays on screen (a toast disappears after a few seconds) so a failed step is never silent.
  errorMessage = '';
  // True once the pass data and the QR are loaded: Print stays off until then, so a blank pass is never printed.
  isPassReady = false;

  visitorId: string;
  eventDateId: string;
  attendanceScheduleId: string;
  passToken = '';
  card: VisitorPassCardModel | null = null;

  /** Absolute address of the logo (the print window has no base address of its own). */
  readonly logoUrl = new URL('assets/images/facets-logo-light.png', document.baseURI).href;

  @ViewChild('badge') badge?: ElementRef<HTMLElement>;

  activatedRoute = inject(ActivatedRoute);
  visitorPassService = inject(VisitorPassService);
  toasterService = inject(ToasterService);

  constructor() {
    this.activatedRoute.params.subscribe({
      next: (params: Params) => {
        this.visitorId = params['visitorId'];
        this.attendanceScheduleId = params['attendanceScheduleId'];
        this.eventDateId = params['eventDateId'];

        if (this.visitorId != undefined && this.eventDateId != undefined) {
          this.load();
        }
      }
    });
  }

  load(): void {
    if (this.attendanceScheduleId == undefined) {
      this.errorMessage = 'Cannot generate the pass QR: the attendance schedule is missing.';
      return;
    }

    this.isBlocked = true;
    this.isPassReady = false;
    this.errorMessage = '';

    forkJoin({
      token: this.visitorPassService.getPassTokenByAttendanceSchedule(this.attendanceScheduleId),
      card: this.visitorPassService.getCard(this.visitorId, this.eventDateId)
    }).subscribe({
      next: (res: { token: ResponseResult<string>; card: ResponseResult<VisitorPassCardModel> }) => {
        this.passToken = res.token.data;
        this.card = res.card.data;
        this.isBlocked = false;
        this.isPassReady = !!this.passToken && !!this.card;
      },
      error: (err: ErrorResponse) => {
        this.isBlocked = false;
        this.errorMessage = this.describeError(err);
        this.toasterService.error(err);
      }
    });
  }

  // ---------- what the badge shows ----------
  /** The pass category's own colour. A category left at plain black (no colour chosen) uses the brand blue instead. */
  get bandColor(): string {
    const chosen = this.card?.passCategoryColor;

    if (!chosen) { return BRAND_BLUE; }

    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) { return chosen; }
    ctx.fillStyle = '#123456';
    ctx.fillStyle = chosen;

    return (ctx.fillStyle as string).toLowerCase() === '#000000' ? BRAND_BLUE : chosen;
  }

  /** White text on a dark band, dark text on a light one. */
  get bandTextColor(): string {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) { return '#fff'; }
    ctx.fillStyle = '#000';
    ctx.fillStyle = this.bandColor;
    const hex = ctx.fillStyle as string;
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) { return '#fff'; }
    const luminance = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
    return luminance > 0.62 ? '#0B2240' : '#fff';
  }

  get nameClass(): string {
    const length = this.card?.fullName?.length ?? 0;
    return length > 30 ? 'pc-name--sm' : length > 20 ? 'pc-name--md' : '';
  }

  get bandClass(): string {
    return (this.card?.passCategoryName?.length ?? 0) > 14 ? 'pc-band--long' : '';
  }

  /** "05 JAN 2027" - always Sri Lanka time, whatever the time zone of this computer is. */
  get dayText(): string {
    return this.card ? this.format(this.card.passDate, { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase() : '';
  }

  /** "Valid 04, 05, 06 Jan 2027" (or full dates when the days are in different months). */
  get validText(): string {
    const days = this.card?.validDays ?? [];
    if (days.length === 0) { return ''; }

    const parts = days.map(d => ({
      day: this.format(d, { day: '2-digit' }),
      month: this.format(d, { month: 'short' }),
      year: this.format(d, { year: 'numeric' })
    }));

    const sameMonth = parts.every(p => p.month === parts[0].month && p.year === parts[0].year);

    return 'Valid ' + (sameMonth
      ? `${parts.map(p => p.day).join(', ')} ${parts[0].month} ${parts[0].year}`
      : days.map(d => this.format(d, { day: '2-digit', month: 'short', year: 'numeric' })).join(', '));
  }

  private format(value: string, options: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', ...options }).format(new Date(value));
  }

  // ---------- print ----------
  print(): void {
    if (!this.isPassReady || !this.badge) { return; }

    this.visitorPassService.updatePassPrintStatus(this.visitorId, this.attendanceScheduleId)
      .subscribe({
        next: () => { },
        error: (err: ErrorResponse) => {
          this.errorMessage = this.describeError(err);
          this.toasterService.error(err);
        }
      });

    // A page of its own at the badge size, printed once the fonts are in (or after a short wait if they cannot be loaded).
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Print Pass</title>'
      + '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
      + '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600&family=Jost:wght@400;500;600&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">'
      + `<style>${PASS_CARD_CSS}${PASS_PRINT_PAGE_CSS}</style></head><body>`
      + this.badge.nativeElement.outerHTML
      + '<script>window.onload=function(){var go=function(){window.print()};'
      + 'var fonts=(document.fonts&&document.fonts.ready)?document.fonts.ready:Promise.resolve();'
      + 'Promise.race([fonts,new Promise(function(r){setTimeout(r,2500)})]).then(go)};</script>'
      + '</body></html>';

    const printWin = window.open('', '');

    if (!printWin) {
      this.errorMessage = 'The print window was blocked. Allow pop-ups for this site, then press Print again.';
      return;
    }

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }

  private describeError(err: ErrorResponse): string {
    const first = err?.errors?.[0];
    const detail = first?.value?.[0];

    return detail && first?.key !== 'InternalServerError'
      ? detail
      : 'The pass could not be prepared. Please try again, or ask for help if it keeps failing.';
  }
}
