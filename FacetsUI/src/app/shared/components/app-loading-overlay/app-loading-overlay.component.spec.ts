import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppLoadingOverlayComponent } from './app-loading-overlay.component';

describe('AppLoadingOverlayComponent', () => {
  let component: AppLoadingOverlayComponent;
  let fixture: ComponentFixture<AppLoadingOverlayComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppLoadingOverlayComponent]
    });
    fixture = TestBed.createComponent(AppLoadingOverlayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('is hidden (display: none) by default', () => {
    expect(component.hostDisplay).toBe('none');
  });

  it('displays as flex when visible is true', () => {
    component.visible = true;
    expect(component.hostDisplay).toBe('flex');
  });
});
