import { Directive, ElementRef, HostBinding, HostListener, Input } from '@angular/core';
import { LightboxService } from './lightbox.service';

/**
 * Apply to any <img> to make it open fullscreen on click:
 *   <img [appLightbox] src="…" [lightboxCaption]="'NIC front'">
 * The image src is used unless an explicit value is bound to [appLightbox]
 * (e.g. a higher-resolution source than the thumbnail).
 */
@Directive({
  selector: 'img[appLightbox]',
})
export class LightboxDirective {
  /** Optional explicit source; falls back to the host img's own src. */
  @Input('appLightbox') srcOverride?: string | '';
  @Input() lightboxCaption?: string;

  @HostBinding('style.cursor') readonly cursor = 'zoom-in';

  constructor(private el: ElementRef<HTMLImageElement>, private lightbox: LightboxService) {}

  @HostListener('click')
  onClick(): void {
    const src = (this.srcOverride && this.srcOverride.length ? this.srcOverride : this.el.nativeElement.src) || '';
    if (src) {
      this.lightbox.open(src, this.lightboxCaption);
    }
  }
}
