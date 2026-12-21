import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, SimpleChange } from '@angular/core';

import { PassVerificationScreenComponent } from './pass-verification-screen.component';
import { PassVerificationResult } from '../pass-ops.models';

describe('PassVerificationScreenComponent', () => {
  let component: PassVerificationScreenComponent;
  let fixture: ComponentFixture<PassVerificationScreenComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PassVerificationScreenComponent],
    }).overrideComponent(PassVerificationScreenComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(PassVerificationScreenComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('emits verifyQr / verifyId from the two input methods', () => {
    const fired: string[] = [];
    component.verifyQr.subscribe((v) => fired.push('qr:' + v));
    component.verifyId.subscribe((v) => fired.push('id:' + v));
    component.onQrResult('QR123');
    component.idValue = '9412345678V';
    component.submitId();
    expect(fired).toEqual(['qr:QR123', 'id:9412345678V']);
  });

  it('auto-resets the result after 8 seconds and emits reset', fakeAsync(() => {
    let didReset = false;
    component.reset.subscribe(() => (didReset = true));
    const result: PassVerificationResult = { valid: true, fullName: 'John Smith' };
    component.result = result;
    component.ngOnChanges({ result: new SimpleChange(null, result, true) });

    expect(component.displayResult).toBe(result);
    tick(7999);
    expect(component.displayResult).toBe(result);
    tick(1);
    expect(component.displayResult).toBeNull();
    expect(didReset).toBe(true);
  }));
});
