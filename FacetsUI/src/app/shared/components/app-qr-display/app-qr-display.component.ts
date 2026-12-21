import { Component, Input } from '@angular/core';
import { AppBadgeVariant } from '../app-badge/app-badge.component';
import { PassDisplayData } from './pass-display-data.model';

const CATEGORY_VARIANT: Record<string, AppBadgeVariant> = {
  'Trade Buyer': 'info',
  'General Visitor': 'success',
  'Press & Media': 'error',
  'Exhibitor Guest': 'gold',
};

// Zone-access dot colours cycle through the semantic palette (as CSS custom
// property references, so they stay token-driven).
const ZONE_DOT_COLORS = [
  'var(--color-info)',
  'var(--color-gold)',
  'var(--color-success)',
  'var(--color-error)',
  'var(--color-warning)',
  'var(--color-text-secondary)',
];

@Component({
  selector: 'app-qr-display',
  templateUrl: './app-qr-display.component.html',
  styleUrls: ['./app-qr-display.component.scss'],
})
export class AppQrDisplayComponent {
  @Input() passData!: PassDisplayData;

  // A QR code must render as pure black-on-white to scan reliably across
  // devices — these are functional constants for the QR renderer, deliberately
  // NOT themed (the surrounding card is fully token-driven).
  readonly qrColorDark = '#000000';
  readonly qrColorLight = '#ffffff';

  get categoryVariant(): AppBadgeVariant {
    return CATEGORY_VARIANT[this.passData?.passCategory] ?? 'muted';
  }

  zoneDotColor(index: number): string {
    return ZONE_DOT_COLORS[index % ZONE_DOT_COLORS.length];
  }
}
