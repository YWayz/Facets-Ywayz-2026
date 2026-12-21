import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppPageHeaderComponent } from './app-page-header.component';

describe('AppPageHeaderComponent', () => {
  let component: AppPageHeaderComponent;
  let fixture: ComponentFixture<AppPageHeaderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppPageHeaderComponent]
    });
    fixture = TestBed.createComponent(AppPageHeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not render the eyebrow/rule when eyebrow is unset', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-page-header__eyebrow')).toBeNull();
    expect(fixture.nativeElement.querySelector('.app-page-header__rule')).toBeNull();
  });

  it('renders the eyebrow and rule when eyebrow is set', () => {
    component.eyebrow = 'Event Management';
    component.title = 'Registration Settings';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-page-header__eyebrow').textContent).toContain('Event Management');
    expect(fixture.nativeElement.querySelector('.app-page-header__rule')).not.toBeNull();
  });
});
