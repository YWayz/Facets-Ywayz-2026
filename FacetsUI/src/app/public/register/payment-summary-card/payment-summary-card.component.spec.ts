import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { PaymentSummaryCardComponent } from './payment-summary-card.component';

describe('PaymentSummaryCardComponent', () => {
  let component: PaymentSummaryCardComponent;
  let fixture: ComponentFixture<PaymentSummaryCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PaymentSummaryCardComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).overrideComponent(PaymentSummaryCardComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(PaymentSummaryCardComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the provided total amount', () => {
    component.visitorType = 'Trade Buyer';
    component.days = 'All 3 days';
    component.amount = 'LKR 5,000';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pay-summary__total').textContent).toContain('LKR 5,000');
  });
});
