import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { ProcessingOverlayComponent } from './processing-overlay.component';

describe('ProcessingOverlayComponent', () => {
  let component: ProcessingOverlayComponent;
  let fixture: ComponentFixture<ProcessingOverlayComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProcessingOverlayComponent],
    }).overrideComponent(ProcessingOverlayComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(ProcessingOverlayComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('runs the label sequence and emits complete after 2.4s', fakeAsync(() => {
    let completed = false;
    component.complete.subscribe(() => (completed = true));

    component.visible = true;
    expect(component.label).toBe('Processing payment…');

    tick(1200);
    expect(component.label).toBe('Verifying details…');

    tick(1200);
    expect(completed).toBe(true);
    expect(component.visible).toBe(false);
  }));
});
