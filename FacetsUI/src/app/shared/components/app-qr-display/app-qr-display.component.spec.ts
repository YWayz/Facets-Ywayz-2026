import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppQrDisplayComponent } from './app-qr-display.component';
import { PassDisplayData } from './pass-display-data.model';

const MOCK: PassDisplayData = {
  ref: 'FCT-2027-A8BX2Q',
  visitorName: 'Amara Perera',
  organisation: 'Colombo Gem House',
  passCategory: 'Trade Buyer',
  eventName: 'FACETS 2027',
  eventDates: '4–6 January 2027',
  venue: 'Cinnamon Life, Colombo',
  country: 'Sri Lanka',
  validDates: ['2027-01-04', '2027-01-05', '2027-01-06'],
  zoneAccess: ['Hall 1', 'Hall 2', 'Trade floor'],
  qrPayload: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.mock.payload',
  isPaid: true,
  paymentMethod: 'Card',
  amountPaid: 'LKR 5,000',
  isComplimentary: false,
};

describe('AppQrDisplayComponent', () => {
  let component: AppQrDisplayComponent;
  let fixture: ComponentFixture<AppQrDisplayComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppQrDisplayComponent],
      schemas: [NO_ERRORS_SCHEMA], // <qrcode> / <app-badge> not declared in this isolated bed
    });
    fixture = TestBed.createComponent(AppQrDisplayComponent);
    component = fixture.componentInstance;
    component.passData = { ...MOCK };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('maps known categories to badge variants and unknown to muted', () => {
    component.passData = { ...MOCK, passCategory: 'Trade Buyer' };
    expect(component.categoryVariant).toBe('info');
    component.passData = { ...MOCK, passCategory: 'Exhibitor Guest' };
    expect(component.categoryVariant).toBe('gold');
    component.passData = { ...MOCK, passCategory: 'Something Else' };
    expect(component.categoryVariant).toBe('muted');
  });

  it('cycles zone-dot colours through the palette', () => {
    expect(component.zoneDotColor(0)).toBe('var(--color-info)');
    expect(component.zoneDotColor(6)).toBe('var(--color-info)'); // wraps at 6
    expect(component.zoneDotColor(1)).toBe('var(--color-gold)');
  });

  it('shows the paid line for a paid, non-complimentary pass', () => {
    const el = fixture.nativeElement;
    expect(el.querySelector('.app-qr-display__payment--paid')).not.toBeNull();
    expect(el.querySelector('.app-qr-display__payment--comp')).toBeNull();
  });

  it('shows the complimentary line when complimentary', () => {
    component.passData = { ...MOCK, isComplimentary: true, isPaid: false };
    fixture.detectChanges();
    const el = fixture.nativeElement;
    expect(el.querySelector('.app-qr-display__payment--comp')).not.toBeNull();
    expect(el.querySelector('.app-qr-display__payment--paid')).toBeNull();
  });
});
