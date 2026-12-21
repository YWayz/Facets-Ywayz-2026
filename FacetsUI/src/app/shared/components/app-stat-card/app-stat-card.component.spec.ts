import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppStatCardComponent } from './app-stat-card.component';

describe('AppStatCardComponent', () => {
  let component: AppStatCardComponent;
  let fixture: ComponentFixture<AppStatCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppStatCardComponent]
    });
    fixture = TestBed.createComponent(AppStatCardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to no colour and a neutral delta type', () => {
    expect(component.color).toBeUndefined();
    expect(component.deltaType).toBe('neutral');
  });

  it('does not render a delta row when delta is unset', () => {
    fixture.detectChanges();
    const delta = fixture.nativeElement.querySelector('.app-stat-card__delta');
    expect(delta).toBeNull();
  });

  it('renders the delta row when delta is set', () => {
    component.label = 'Registrations Today';
    component.value = '248';
    component.delta = '+12 vs yesterday';
    component.deltaType = 'up';
    fixture.detectChanges();
    const delta = fixture.nativeElement.querySelector('.app-stat-card__delta');
    expect(delta).not.toBeNull();
    expect(delta.textContent).toContain('+12 vs yesterday');
    expect(delta.classList).toContain('app-stat-card__delta--up');
  });
});
