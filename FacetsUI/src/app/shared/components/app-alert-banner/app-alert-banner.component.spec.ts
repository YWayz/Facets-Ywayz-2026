import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconModule } from '@angular/material/icon';

import { AppAlertBannerComponent } from './app-alert-banner.component';

describe('AppAlertBannerComponent', () => {
  let component: AppAlertBannerComponent;
  let fixture: ComponentFixture<AppAlertBannerComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, MatIconModule],
      declarations: [AppAlertBannerComponent]
    });
    fixture = TestBed.createComponent(AppAlertBannerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to the info variant with a sensible default icon', () => {
    expect(component.variant).toBe('info');
    expect(component.resolvedIcon).toBe('info');
  });

  it('uses an explicit icon override when provided', () => {
    component.icon = 'notifications';
    expect(component.resolvedIcon).toBe('notifications');
  });

  it('emits dismiss', () => {
    let emitted = false;
    component.dismiss.subscribe(() => (emitted = true));
    component.dismiss.emit();
    expect(emitted).toBe(true);
  });
});
