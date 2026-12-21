import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { PassCardComponent } from './pass-card.component';
import { PassDisplayData } from 'src/app/shared/components/app-qr-display/pass-display-data.model';

const MOCK: PassDisplayData = {
  ref: 'FCT-2027-A8BX2Q',
  visitorName: 'Amara Perera',
  organisation: 'Colombo Gem House',
  passCategory: 'Trade Buyer',
  eventName: 'FACETS 2027',
  eventDates: '4–6 January 2027',
  venue: 'Cinnamon Life, Colombo',
  country: 'Sri Lanka',
  validDates: ['2027-01-04'],
  zoneAccess: ['Hall 1'],
  qrPayload: 'mock.jwt.payload',
  isPaid: true,
  paymentMethod: 'Card',
  amountPaid: 'LKR 5,000',
  isComplimentary: false,
};

describe('PassCardComponent', () => {
  let component: PassCardComponent;
  let fixture: ComponentFixture<PassCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PassCardComponent],
    }).overrideComponent(PassCardComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(PassCardComponent);
    component = fixture.componentInstance;
    component.passData = { ...MOCK };
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('treats a complimentary payment method as complimentary', () => {
    component.paymentMethod = 'complimentary';
    expect(component.isComplimentary).toBe(true);
  });

  it('produces a formatted timestamp string', () => {
    expect(component.timestamp).toMatch(/\d{2}\s\w{3}\s\d{4}/);
  });
});
