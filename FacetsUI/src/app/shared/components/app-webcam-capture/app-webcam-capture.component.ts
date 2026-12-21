import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { WebcamImage, WebcamInitError } from 'ngx-webcam';
import { cameraState } from 'src/app/core/extensions/camera-health';

/** How long the camera gets to show a live picture before it is restarted (a camera that never starts raises no error at all). */
const START_TIMEOUT_MS = 7000;
/** Silent restarts before the visitor is told the camera did not start. */
const AUTO_RESTARTS = 3;

@Component({
  selector: 'app-webcam-capture',
  templateUrl: './app-webcam-capture.component.html',
  styleUrls: ['./app-webcam-capture.component.scss'],
})
export class AppWebcamCaptureComponent implements AfterViewInit, OnDestroy {
  @Input() width = 480;
  @Input() height = 360;

  @Output() imageCaptured = new EventEmitter<WebcamImage>();
  /** Raised when the camera cannot be started (denied, missing, in use, or never starts) so a screen can offer a way forward. */
  @Output() cameraError = new EventEmitter<string>();

  errorMessage: string | null = null;
  /** Toggled off and on to start the camera again. */
  showWebcam = true;

  private trigger = new Subject<void>();
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private watch?: ReturnType<typeof setInterval>;
  private deadline = 0;
  private restarts = 0;

  get triggerObservable(): Observable<void> {
    return this.trigger.asObservable();
  }

  ngAfterViewInit(): void {
    this.startWatch();
  }

  ngOnDestroy(): void {
    this.stopWatch();
  }

  capture(): void {
    this.trigger.next();
  }

  handleImage(image: WebcamImage): void {
    this.imageCaptured.emit(image);
  }

  handleInitError(error: WebcamInitError): void {
    this.stopWatch();

    if (error.mediaStreamError?.name === 'NotAllowedError') {
      this.errorMessage = 'Camera access was denied. Enable camera permission for this site and try again.';
    } else {
      this.errorMessage = 'Camera could not be started. Check that a camera is connected and not in use by another app.';
    }
    this.cameraError.emit(this.errorMessage);
  }

  /** Waits for a live picture. If none comes, restarts the camera once, then tells the visitor. */
  private startWatch(): void {
    this.stopWatch();
    this.deadline = Date.now() + START_TIMEOUT_MS;
    this.watch = setInterval(() => this.checkStarted(), 500);
  }

  private stopWatch(): void {
    if (this.watch) {
      clearInterval(this.watch);
      this.watch = undefined;
    }
  }

  private checkStarted(): void {
    const video = this.host.nativeElement.querySelector('video') as HTMLVideoElement | null;
    const state = cameraState(video);

    if (state === 'live') {
      this.stopWatch();
      return;
    }

    // A camera whose picture has already ended is restarted at once; one that is still starting gets until the deadline.
    if (state === 'pending' && Date.now() < this.deadline) {
      return;
    }

    this.stopWatch();

    if (this.restarts < AUTO_RESTARTS) {
      this.restarts++;
      this.showWebcam = false;
      setTimeout(() => {
        this.showWebcam = true;
        setTimeout(() => this.startWatch(), 0);
      }, 300);
      return;
    }

    this.errorMessage = 'The camera did not start. Check that it is connected and not in use by another app, then try again.';
    this.cameraError.emit(this.errorMessage);
  }
}
