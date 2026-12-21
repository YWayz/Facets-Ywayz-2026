import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppFilterBarComponent } from './app-filter-bar.component';

describe('AppFilterBarComponent', () => {
  let component: AppFilterBarComponent;
  let fixture: ComponentFixture<AppFilterBarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppFilterBarComponent]
    });
    fixture = TestBed.createComponent(AppFilterBarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the optional title', () => {
    component.title = 'Filters';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.filter-bar__title').textContent).toContain('Filters');
  });
});
