import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';

import { AppSidebarComponent } from './app-sidebar.component';

describe('AppSidebarComponent', () => {
  let component: AppSidebarComponent;
  let fixture: ComponentFixture<AppSidebarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule, RouterTestingModule],
      declarations: [AppSidebarComponent],
      schemas: [NO_ERRORS_SCHEMA], // <mat-icon> / <app-badge> not declared in this isolated bed
    });
    fixture = TestBed.createComponent(AppSidebarComponent);
    component = fixture.componentInstance;
    component.navItems = [
      { label: 'Events', icon: 'event', route: '/admin/event' },
      { label: 'Visitors', icon: 'group', route: '/admin/visitor', sectionLabel: 'Registration', badge: { count: 3, variant: 'gold' } },
    ];
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders one link per nav item', () => {
    expect(fixture.nativeElement.querySelectorAll('.app-sidebar__item').length).toBe(2);
  });

  it('renders a section divider only for items that declare one', () => {
    const sections = fixture.nativeElement.querySelectorAll('.app-sidebar__section');
    expect(sections.length).toBe(1);
    expect(sections[0].textContent).toContain('Registration');
  });
});
