import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { WebcamImage, WebcamInitError } from 'ngx-webcam';

import { AppWebcamCaptureComponent } from './app-webcam-capture.component';

describe('AppWebcamCaptureComponent', () => {
  let component: AppWebcamCaptureComponent;
  let fixture: ComponentFixture<AppWebcamCaptureComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CommonModule],
      declarations: [AppWebcamCaptureComponent],
      // <webcam> and <app-alert-banner> aren't declared in this isolated test bed
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(AppWebcamCaptureComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('re-emits the captured WebcamImage through imageCaptured', () => {
    let emitted: WebcamImage | undefined;
    component.imageCaptured.subscribe((img) => (emitted = img));
    const image = {} as WebcamImage;
    component.handleImage(image);
    expect(emitted).toBe(image);
  });

  it('shows a permission-specific message on NotAllowedError', () => {
    const err = { mediaStreamError: { name: 'NotAllowedError' } } as WebcamInitError;
    component.handleInitError(err);
    expect(component.errorMessage).toContain('denied');
  });

  it('shows a generic message on other init errors', () => {
    component.handleInitError({ mediaStreamError: { name: 'NotFoundError' } } as WebcamInitError);
    expect(component.errorMessage).toContain('could not be started');
  });
});
