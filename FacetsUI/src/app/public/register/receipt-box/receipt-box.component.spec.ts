import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { ReceiptBoxComponent } from './receipt-box.component';

describe('ReceiptBoxComponent', () => {
  let component: ReceiptBoxComponent;
  let fixture: ComponentFixture<ReceiptBoxComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReceiptBoxComponent],
    }).overrideComponent(ReceiptBoxComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(ReceiptBoxComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('maps method to a human-readable label', () => {
    component.method = 'online';
    expect(component.methodLabel).toBe('Online payment (card / Lanka QR)');
  });

  it('shows only reference + date rows for complimentary', () => {
    component.isComplimentary = true;
    component.registrationRef = 'FCT-2027-A8BX2Q';
    component.timestamp = '18 Jul 2026, 14:05';
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.receipt__row');
    expect(rows.length).toBe(2);
    expect(fixture.nativeElement.querySelector('.receipt__title').textContent).toContain('Complimentary');
  });

  it('shows full payment rows when not complimentary', () => {
    component.isComplimentary = false;
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('.receipt__row');
    expect(rows.length).toBe(6);
  });
});
