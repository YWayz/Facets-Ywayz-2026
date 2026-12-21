import { Injectable } from '@angular/core';
import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { LightboxOverlayComponent } from './lightbox-overlay.component';

/**
 * Opens an image fullscreen in a CDK overlay. One instance is shown at a time;
 * closes on the close button, backdrop (scrim) click, or Escape.
 */
@Injectable({ providedIn: 'root' })
export class LightboxService {
  private overlayRef?: OverlayRef;

  constructor(private overlay: Overlay) {}

  open(src: string, caption?: string): void {
    this.close();

    const overlayRef = this.overlay.create({
      positionStrategy: this.overlay.position().global(),
      scrollStrategy: this.overlay.scrollStrategies.block(),
      hasBackdrop: false,
    });
    this.overlayRef = overlayRef;

    const ref = overlayRef.attach(new ComponentPortal(LightboxOverlayComponent));
    ref.instance.src = src;
    ref.instance.caption = caption;
    ref.instance.close.subscribe(() => this.close());

    overlayRef.keydownEvents().subscribe((event) => {
      if (event.key === 'Escape') {
        this.close();
      }
    });
  }

  close(): void {
    this.overlayRef?.dispose();
    this.overlayRef = undefined;
  }
}
