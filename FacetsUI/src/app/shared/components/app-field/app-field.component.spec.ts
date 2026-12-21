import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AppFieldComponent } from './app-field.component';

@Component({
  template: `<app-field [label]="label" [hint]="hint" [error]="error" [invalid]="invalid">
    <input type="text" />
  </app-field>`,
})
class HostComponent {
  label = 'Pass Category';
  hint = 'Choose a visitor pass category';
  error = 'This field is required';
  invalid = false;
}

describe('AppFieldComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppFieldComponent, HostComponent]
    });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('shows the hint (not the error) when valid', () => {
    const el = fixture.nativeElement;
    expect(el.querySelector('.app-field__hint')).not.toBeNull();
    expect(el.querySelector('.app-field__error')).toBeNull();
  });

  it('shows the error (not the hint) when invalid with an error message', () => {
    fixture.componentInstance.invalid = true;
    fixture.detectChanges();
    const el = fixture.nativeElement;
    expect(el.querySelector('.app-field__error').textContent).toContain('This field is required');
    expect(el.querySelector('.app-field__hint')).toBeNull();
  });

  it('stamps field--invalid on the host when invalid', () => {
    fixture.componentInstance.invalid = true;
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-field');
    expect(host.classList).toContain('field--invalid');
  });
});
