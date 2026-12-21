import { Component, HostBinding, Input } from '@angular/core';

@Component({
  selector: 'app-loading-overlay',
  templateUrl: './app-loading-overlay.component.html',
  styleUrls: ['./app-loading-overlay.component.scss'],
})
export class AppLoadingOverlayComponent {
  @Input() label?: string;
  @Input() visible = false;

  /** Toggling the host's own display is simpler here than an *ngIf at every call site — the overlay is a single fixed-position element with no internal state to preserve when hidden. */
  @HostBinding('style.display')
  get hostDisplay(): string {
    return this.visible ? 'flex' : 'none';
  }
}
