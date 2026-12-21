import { Component, EventEmitter, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * The fullscreen image viewer rendered into a CDK overlay by LightboxService.
 * Standalone — attached via ComponentPortal, never placed in a template.
 */
@Component({
  selector: 'app-lightbox-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="lightbox" (click)="close.emit()">
      <button
        type="button"
        class="lightbox__close"
        aria-label="Close"
        (click)="close.emit(); $event.stopPropagation()"
      >
        &#10005;
      </button>
      <img class="lightbox__img" [src]="src" [alt]="caption || 'Image preview'" (click)="$event.stopPropagation()" />
      <p class="lightbox__caption" *ngIf="caption" (click)="$event.stopPropagation()">{{ caption }}</p>
    </div>
  `,
  styleUrls: ['./lightbox-overlay.component.scss'],
})
export class LightboxOverlayComponent {
  src = '';
  caption?: string;

  @Output() close = new EventEmitter<void>();
}
