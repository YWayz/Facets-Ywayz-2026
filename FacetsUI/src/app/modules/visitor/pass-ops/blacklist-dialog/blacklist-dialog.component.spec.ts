import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { BlacklistDialogComponent } from './blacklist-dialog.component';

describe('BlacklistDialogComponent', () => {
  let component: BlacklistDialogComponent;
  let fixture: ComponentFixture<BlacklistDialogComponent>;
  const dialogRefSpy = { close: jasmine.createSpy('close') };

  beforeEach(() => {
    dialogRefSpy.close.calls.reset();
    TestBed.configureTestingModule({
      imports: [BlacklistDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: { visitorName: 'John Smith' } },
      ],
    }).overrideComponent(BlacklistDialogComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } });
    fixture = TestBed.createComponent(BlacklistDialogComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('closes with an all-events result immediately', () => {
    component.option = 'all';
    component.confirm();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(
      jasmine.objectContaining({ confirmed: true, option: 'all', untilDate: undefined })
    );
  });

  it('blocks confirm on an "until" option with no/past date', () => {
    component.option = 'until';
    component.untilDate = '';
    component.confirm();
    expect(dialogRefSpy.close).not.toHaveBeenCalled();
    expect(component.untilInvalid).toBe(true);
  });

  it('closes with an until-date result when a future date is chosen', () => {
    const future = new Date();
    future.setDate(future.getDate() + 10);
    component.option = 'until';
    component.untilDate = future.toISOString().slice(0, 10);
    component.confirm();
    expect(dialogRefSpy.close).toHaveBeenCalled();
    const arg = dialogRefSpy.close.calls.mostRecent().args[0];
    expect(arg.option).toBe('until');
    expect(arg.untilDate instanceof Date).toBe(true);
  });

  it('cancel closes with null', () => {
    component.cancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(null);
  });
});
