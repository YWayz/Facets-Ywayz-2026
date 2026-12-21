import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { IdentityUploadStepComponent } from './identity-upload-step.component';

describe('IdentityUploadStepComponent', () => {
  let component: IdentityUploadStepComponent;
  let fixture: ComponentFixture<IdentityUploadStepComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [IdentityUploadStepComponent],
    }).overrideComponent(IdentityUploadStepComponent, {
      set: { imports: [FormsModule], schemas: [NO_ERRORS_SCHEMA] },
    });
    fixture = TestBed.createComponent(IdentityUploadStepComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not allow generate until both consents are checked', () => {
    expect(component.canGenerate).toBe(false);
    component.biometricConsent = true;
    expect(component.canGenerate).toBe(false);
    component.termsConsent = true;
    expect(component.canGenerate).toBe(true);
  });

  it('does not emit when ID number is blank even with both consents', () => {
    component.biometricConsent = true;
    component.termsConsent = true;
    component.idNumber = '';
    let emitted = false;
    component.uploadComplete.subscribe(() => (emitted = true));
    component.generate();
    expect(emitted).toBe(false);
    expect(component.idNumberInvalid).toBe(true);
  });

  it('emits the full result when valid', () => {
    component.biometricConsent = true;
    component.termsConsent = true;
    component.idType = 'passport';
    component.idNumber = 'N1234567';
    let result: any;
    component.uploadComplete.subscribe((r) => (result = r));
    component.generate();
    expect(result.idNumber).toBe('N1234567');
    expect(result.biometricConsent).toBe(true);
    expect(result.termsConsent).toBe(true);
  });
});
