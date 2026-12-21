import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppToggleComponent } from './app-toggle.component';

describe('AppToggleComponent', () => {
  let component: AppToggleComponent;
  let fixture: ComponentFixture<AppToggleComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppToggleComponent]
    });
    fixture = TestBed.createComponent(AppToggleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('flips state and emits on toggle (and propagates via CVA)', () => {
    let cvaValue: boolean | undefined;
    let emitted: boolean | undefined;
    component.registerOnChange((v) => (cvaValue = v));
    component.toggleChange.subscribe((v) => (emitted = v));
    component.toggle();
    expect(component.checked).toBe(true);
    expect(cvaValue).toBe(true);
    expect(emitted).toBe(true);
  });

  it('does nothing when disabled', () => {
    component.disabled = true;
    component.toggle();
    expect(component.checked).toBe(false);
  });

  it('writeValue reflects external value', () => {
    component.writeValue(true);
    expect(component.checked).toBe(true);
  });
});
