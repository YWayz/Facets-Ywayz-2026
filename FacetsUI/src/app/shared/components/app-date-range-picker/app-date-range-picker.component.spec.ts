import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppDateRangePickerComponent } from './app-date-range-picker.component';

describe('AppDateRangePickerComponent', () => {
  let component: AppDateRangePickerComponent;
  let fixture: ComponentFixture<AppDateRangePickerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppDateRangePickerComponent],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(AppDateRangePickerComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('flags an invalid range when To precedes From', () => {
    component.mode = 'range';
    component.startDate = new Date('2027-01-10');
    component.endDate = new Date('2027-01-05');
    expect(component.rangeInvalid).toBe(true);
    component.endDate = new Date('2027-01-12');
    expect(component.rangeInvalid).toBe(false);
  });

  it('emits two-way + rangeChange on start change', () => {
    let start: Date | null = null;
    let range: any;
    component.startDateChange.subscribe((v) => (start = v));
    component.rangeChange.subscribe((r) => (range = r));
    const d = new Date('2027-01-04');
    component.onStart(d);
    expect(start).toBe(d);
    expect(range.start).toBe(d);
  });

  it('clear resets both dates', () => {
    component.startDate = new Date();
    component.endDate = new Date();
    component.clear();
    expect(component.startDate).toBeNull();
    expect(component.endDate).toBeNull();
  });
});
