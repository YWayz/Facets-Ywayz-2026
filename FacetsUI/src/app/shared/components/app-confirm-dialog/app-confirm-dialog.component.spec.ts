import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { AppConfirmDialogComponent, AppConfirmDialogData } from './app-confirm-dialog.component';

describe('AppConfirmDialogComponent', () => {
  let component: AppConfirmDialogComponent;
  let fixture: ComponentFixture<AppConfirmDialogComponent>;
  const dialogRefSpy = { close: jasmine.createSpy('close') };
  const data: AppConfirmDialogData = {
    title: 'Delete this event?',
    message: 'This cannot be undone.',
  };

  beforeEach(() => {
    dialogRefSpy.close.calls.reset();
    TestBed.configureTestingModule({
      declarations: [AppConfirmDialogComponent],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    fixture = TestBed.createComponent(AppConfirmDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('falls back to default button labels', () => {
    expect(component.confirmLabel).toBe('Confirm');
    expect(component.cancelLabel).toBe('Cancel');
  });

  it('closes with true on confirm and false on cancel', () => {
    component.confirm();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(true);
    component.cancel();
    expect(dialogRefSpy.close).toHaveBeenCalledWith(false);
  });
});
