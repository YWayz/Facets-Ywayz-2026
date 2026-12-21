import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PaymentMethodSelectorComponent } from './payment-method-selector.component';

describe('PaymentMethodSelectorComponent', () => {
  let fixture: ComponentFixture<PaymentMethodSelectorComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PaymentMethodSelectorComponent] });
    fixture = TestBed.createComponent(PaymentMethodSelectorComponent);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('does not collect card details on the site', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('input').length).toBe(0);
    expect(el.textContent).not.toContain('PayHere');
  });
});
