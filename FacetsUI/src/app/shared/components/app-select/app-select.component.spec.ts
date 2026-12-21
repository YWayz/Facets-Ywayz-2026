import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MatSelectModule } from '@angular/material/select';

import { AppSelectComponent } from './app-select.component';

describe('AppSelectComponent', () => {
  let component: AppSelectComponent;
  let fixture: ComponentFixture<AppSelectComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, MatSelectModule, NoopAnimationsModule],
      declarations: [AppSelectComponent]
    });
    fixture = TestBed.createComponent(AppSelectComponent);
    component = fixture.componentInstance;
    component.options = [
      { label: 'Local - Visitor', value: 'local' },
      { label: 'Foreign - Buyer', value: 'foreign-buyer' },
    ];
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('writeValue updates the value (ControlValueAccessor)', () => {
    component.writeValue('foreign-buyer');
    expect(component.value).toBe('foreign-buyer');
  });

  it('handleSelection propagates through the registered onChange', () => {
    let changed: any = null;
    component.registerOnChange((v: any) => (changed = v));
    component.handleSelection('local');
    expect(component.value).toBe('local');
    expect(changed).toBe('local');
  });

  it('setDisabledState toggles disabled', () => {
    component.setDisabledState(true);
    expect(component.disabled).toBe(true);
  });
});
