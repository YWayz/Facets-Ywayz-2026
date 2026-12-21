import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppStepperComponent } from './app-stepper.component';

describe('AppStepperComponent', () => {
  let component: AppStepperComponent;
  let fixture: ComponentFixture<AppStepperComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppStepperComponent]
    });
    fixture = TestBed.createComponent(AppStepperComponent);
    component = fixture.componentInstance;
    component.steps = ['Visitor Type', 'Details', 'Payment', 'Identity', 'Your Pass'];
    component.currentStep = 2;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('classifies steps relative to currentStep', () => {
    expect(component.stepState(0)).toBe('done');
    expect(component.stepState(1)).toBe('done');
    expect(component.stepState(2)).toBe('active');
    expect(component.stepState(3)).toBe('upcoming');
  });

  it('renders one marker per step', () => {
    expect(fixture.nativeElement.querySelectorAll('.app-stepper__step').length).toBe(5);
  });
});
