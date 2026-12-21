import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppEmptyStateComponent } from './app-empty-state.component';

describe('AppEmptyStateComponent', () => {
  let component: AppEmptyStateComponent;
  let fixture: ComponentFixture<AppEmptyStateComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppEmptyStateComponent]
    });
    fixture = TestBed.createComponent(AppEmptyStateComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not render a sub-message when unset', () => {
    component.message = 'No visitors registered for this event date';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-empty-state__sub-message')).toBeNull();
  });

  it('renders a sub-message when set', () => {
    component.message = 'No visitors registered for this event date';
    component.subMessage = 'Try a different date or clear filters';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-empty-state__sub-message').textContent)
      .toContain('Try a different date or clear filters');
  });
});
