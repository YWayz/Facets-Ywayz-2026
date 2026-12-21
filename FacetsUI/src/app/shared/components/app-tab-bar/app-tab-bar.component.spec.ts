import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppTabBarComponent } from './app-tab-bar.component';

describe('AppTabBarComponent', () => {
  let component: AppTabBarComponent;
  let fixture: ComponentFixture<AppTabBarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppTabBarComponent]
    });
    fixture = TestBed.createComponent(AppTabBarComponent);
    component = fixture.componentInstance;
    component.tabs = [
      { label: 'Details', value: 'details' },
      { label: 'Pass', value: 'pass' },
    ];
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders one button per tab', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.app-tab-bar__item');
    expect(buttons.length).toBe(2);
  });

  it('emits tabChange on click and does not mutate its own state', () => {
    component.activeTab = 'details';
    let emitted: string | undefined;
    component.tabChange.subscribe((value: string) => (emitted = value));
    fixture.detectChanges();
    const buttons = fixture.nativeElement.querySelectorAll('.app-tab-bar__item');
    buttons[1].click();
    expect(emitted).toBe('pass');
    expect(component.activeTab).toBe('details'); // controlled component — parent owns state
  });

  it('does not emit when clicking the already-active tab', () => {
    component.activeTab = 'details';
    let emitCount = 0;
    component.tabChange.subscribe(() => emitCount++);
    fixture.detectChanges();
    fixture.nativeElement.querySelectorAll('.app-tab-bar__item')[0].click();
    expect(emitCount).toBe(0);
  });
});
