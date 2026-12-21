import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppTopbarComponent } from './app-topbar.component';

describe('AppTopbarComponent', () => {
  let component: AppTopbarComponent;
  let fixture: ComponentFixture<AppTopbarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppTopbarComponent],
      schemas: [NO_ERRORS_SCHEMA], // <app-badge> not declared in this isolated bed
    });
    fixture = TestBed.createComponent(AppTopbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('derives two-letter initials from a full name', () => {
    component.userName = 'John Smith';
    expect(component.initials).toBe('JS');
  });

  it('derives a single initial from a one-word name', () => {
    component.userName = 'admin';
    expect(component.initials).toBe('A');
  });

  it('emits its click outputs', () => {
    const fired: string[] = [];
    component.notificationClick.subscribe(() => fired.push('notif'));
    component.userMenuClick.subscribe(() => fired.push('user'));
    component.eventSwitchClick.subscribe(() => fired.push('event'));
    component.notificationClick.emit();
    component.userMenuClick.emit();
    component.eventSwitchClick.emit();
    expect(fired).toEqual(['notif', 'user', 'event']);
  });
});
