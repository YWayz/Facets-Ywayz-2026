import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppExportButtonComponent } from './app-export-button.component';

describe('AppExportButtonComponent', () => {
  let component: AppExportButtonComponent;
  let fixture: ComponentFixture<AppExportButtonComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppExportButtonComponent]
    });
    fixture = TestBed.createComponent(AppExportButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('maps format to a badge', () => {
    component.format = 'excel';
    expect(component.badge).toBe('XLSX');
    component.format = 'csv';
    expect(component.badge).toBe('CSV');
    component.format = 'pdf';
    expect(component.badge).toBe('PDF');
  });

  it('emits exportClick when not loading', () => {
    let fired = false;
    component.exportClick.subscribe(() => (fired = true));
    component.onClick();
    expect(fired).toBe(true);
  });

  it('does not emit while loading', () => {
    component.loading = true;
    let fired = false;
    component.exportClick.subscribe(() => (fired = true));
    component.onClick();
    expect(fired).toBe(false);
  });
});
