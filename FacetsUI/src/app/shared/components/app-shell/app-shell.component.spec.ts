import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppShellComponent } from './app-shell.component';

describe('AppShellComponent', () => {
  let component: AppShellComponent;
  let fixture: ComponentFixture<AppShellComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [AppShellComponent]
    });
    fixture = TestBed.createComponent(AppShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lays out topbar, sidebar and main grid areas', () => {
    const el = fixture.nativeElement;
    expect(el.querySelector('.app-shell__topbar')).not.toBeNull();
    expect(el.querySelector('.app-shell__sidebar')).not.toBeNull();
    expect(el.querySelector('.app-shell__main')).not.toBeNull();
  });
});
