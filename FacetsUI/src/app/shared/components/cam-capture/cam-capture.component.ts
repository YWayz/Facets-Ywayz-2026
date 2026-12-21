import { Component, HostListener, Inject, OnDestroy, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { WebcamInitError, WebcamImage, WebcamUtil } from 'ngx-webcam';
import { Subject, Observable } from 'rxjs';
import { cameraState } from 'src/app/core/extensions/camera-health';

/** How long the camera gets to start before it is restarted once, and then reported. A camera that never starts raises no error at all. */
const START_TIMEOUT_MS = 7000;

@Component({
  selector: 'facets-cam-capture',
  templateUrl: './cam-capture.component.html',
  styleUrls: ['./cam-capture.component.scss']
})
export class CamCaptureComponent implements OnInit, OnDestroy {

  isOpenCamera = false;
  public multipleWebcamsAvailable = false;

  /** True once the camera is running: Capture is off until then. */
  public cameraReady = false;
  /** Why the camera could not be used (empty while it works). Shown to the person instead of a silent empty box. */
  public cameraError = '';
  /** Recreated by "Try again" so the browser asks for the camera again. */
  public showWebcam = true;

  public errors: WebcamInitError[] = [];
  public webcamImage: WebcamImage;

  private startTimer?: ReturnType<typeof setInterval>;
  private restartCount = 0;
  private trigger: Subject<void> = new Subject<void>();
  private nextWebcam: Subject<boolean | string> = new Subject<boolean | string>();

  @HostListener('keydown.esc')
  public onEsc() {
    this.close(false);
  }

  constructor(@Inject(MAT_DIALOG_DATA) public data: { isOpenCamera: boolean, image: string },
    private mdDialogRef: MatDialogRef<CamCaptureComponent>) {
    this.isOpenCamera = data.isOpenCamera;
  }

  ngOnInit(): void {
    WebcamUtil.getAvailableVideoInputs()
      .then((mediaDevices: MediaDeviceInfo[]) => {
        this.multipleWebcamsAvailable = !!mediaDevices && mediaDevices.length > 1;

        if (!mediaDevices || mediaDevices.length === 0) {
          this.cameraError = 'No camera was found on this computer. Connect a camera, then press Try again.';
        }
      })
      .catch(() => { /* the webcam component reports its own start-up errors */ });

    this.armStartWatch();
  }

  ngOnDestroy(): void {
    this.clearStartWatch();
  }

  private clearStartWatch(): void {
    if (this.startTimer) {
      clearInterval(this.startTimer);
      this.startTimer = undefined;
    }
  }

  /**
   * Watches the camera: if its picture has already ended, or none arrives in time, the camera is restarted (up to 3 times), then reported.
   * A camera that never starts, or starts and stops again, raises no error of its own.
   */
  private armStartWatch(): void {
    this.clearStartWatch();
    const deadline = Date.now() + START_TIMEOUT_MS;

    this.startTimer = setInterval(() => {
      if (this.cameraError) {
        this.clearStartWatch();
        return;
      }

      const state = cameraState(document.querySelector('facets-cam-capture video') as HTMLVideoElement | null);

      if (state === 'live') {
        this.clearStartWatch();
        this.cameraReady = true;
        return;
      }

      if (state === 'pending' && Date.now() < deadline) {
        return;
      }

      this.clearStartWatch();

      if (this.restartCount < 3) {
        this.restartCount++;
        this.cameraReady = false;
        this.showWebcam = false;
        setTimeout(() => {
          this.showWebcam = true;
          this.armStartWatch();
        }, 300);
        return;
      }

      this.cameraError = 'The camera did not start. Check that it is connected and not in use by another program, then press Try again.';
    }, 500);
  }

  public get nextWebcamObservable(): Observable<boolean | string> {
    return this.nextWebcam.asObservable();
  }

  public get triggerObservable(): Observable<void> {
    return this.trigger.asObservable();
  }

  public handleImage(webcamImage: WebcamImage): void {
    this.webcamImage = webcamImage;
    this.data.image = this.webcamImage.imageAsBase64
    this.close(this.data);
  }

  /** The webcam component could not start the camera: say why and what to do. */
  public handleInitError(error: WebcamInitError): void {
    this.clearStartWatch();
    this.errors.push(error);
    this.cameraReady = false;

    const name = error?.mediaStreamError?.name ?? '';

    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      this.cameraError = 'The browser is blocking the camera. Click the camera or lock icon in the address bar, choose Allow, then press Try again.';
    } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      this.cameraError = 'No camera was found on this computer. Connect a camera, then press Try again.';
    } else if (name === 'NotReadableError' || name === 'TrackStartError') {
      this.cameraError = 'The camera is being used by another program. Close that program, then press Try again.';
    } else {
      this.cameraError = 'The camera could not be started. Check that it is connected and allowed in the browser, then press Try again.';
    }
  }

  /** The camera is running (the webcam component reports the active camera). */
  public handleCameraStarted(): void {
    // Not enough on its own: the watch decides when the picture is really live.
    this.cameraError = '';
  }

  public retry(): void {
    this.restartCount = 0;
    this.cameraError = '';
    this.cameraReady = false;
    this.showWebcam = false;
    setTimeout(() => {
      this.showWebcam = true;
      this.armStartWatch();
    }, 150);
  }

  public triggerSnapshot(): void {
    if (this.cameraReady) {
      this.trigger.next();
    }
  }

  public cancel() {
    this.close(false);
  }
  public close(value: any) {
    this.mdDialogRef.close(value);
  }
  public confirm() {
    this.close(true);
  }

  public showNextWebcam(directionOrDeviceId: boolean | string): void {
    // true => move forward through devices
    // false => move backwards through devices
    // string => move to device with given deviceId
    this.nextWebcam.next(directionOrDeviceId);
  }
}
