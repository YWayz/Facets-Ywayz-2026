import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppPanelComponent } from './app-panel.component';

describe('AppPanelComponent', () => {
  let component: AppPanelComponent;
  let fixture: ComponentFixture<AppPanelComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppPanelComponent]
    });
    fixture = TestBed.createComponent(AppPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to no accent', () => {
    expect(component.accent).toBe(false);
  });

  it('does not render a header when no title is set', () => {
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('.app-panel__header');
    expect(header).toBeNull();
  });

  it('renders a header when a title is set', () => {
    component.title = 'Registration Counters';
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('.app-panel__header');
    expect(header).not.toBeNull();
    expect(header.textContent).toContain('Registration Counters');
  });
});
