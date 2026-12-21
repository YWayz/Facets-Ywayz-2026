import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FaceDetectorService } from '../../camera/face-detector.service';
import { assessFace, FaceAssessment } from '../../camera/face-guide';
import { CameraSettings, DEFAULT_LIMITS, loadCameraSettings, resetCameraSettings, saveCameraSettings } from '../../camera/kiosk-camera-settings';
import { PortraitCamera } from '../../camera/portrait-camera';

/**
 * Camera set-up for the technician fitting a kiosk (open /kiosk/camera on the kiosk). Shows what the camera sees, the numbers
 * measured on the face in front of it, and the settings that can be tuned on site. The settings are kept on this kiosk.
 */
@Component({
  selector: 'facets-kiosk-camera-setup',
  templateUrl: './kiosk-camera-setup.component.html',
  styleUrls: ['./kiosk-camera-setup.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule],
})
export class KioskCameraSetupComponent implements AfterViewInit, OnDestroy {
  @ViewChild('preview', { static: true }) previewRef!: ElementRef<HTMLCanvasElement>;

  settings: CameraSettings = loadCameraSettings();
  cameras: { id: string; label: string }[] = [];
  assessment: FaceAssessment | null = null;
  finderReady: boolean | null = null;
  cameraMessage = '';
  sourceSize = '';
  saved = false;

  readonly limitFields: { key: keyof typeof DEFAULT_LIMITS; label: string; step: number }[] = [
    { key: 'minFaceWidth', label: 'Smallest face (share of the photo width)', step: 0.01 },
    { key: 'maxFaceWidth', label: 'Largest face (share of the photo width)', step: 0.01 },
    { key: 'maxOffsetX', label: 'Furthest from the middle, sideways', step: 0.01 },
    { key: 'maxOffsetY', label: 'Furthest from the middle, up or down', step: 0.01 },
    { key: 'targetY', label: 'Where the face should be (share of the height from the top)', step: 0.01 },
    { key: 'maxTiltDeg', label: 'Head tilt allowed (degrees)', step: 1 },
    { key: 'maxTurn', label: 'Head turn allowed', step: 0.01 },
    { key: 'minBrightness', label: 'Darkest face allowed (0-255)', step: 1 },
    { key: 'maxBrightness', label: 'Brightest face allowed (0-255)', step: 1 },
  ];

  private camera!: PortraitCamera;
  private work = document.createElement('canvas');
  private frame = 0;
  private lastDetect = 0;
  private lastDraw = 0;
  private destroyed = false;

  constructor(private detector: FaceDetectorService, private zone: NgZone) {
    this.work.width = 240;
    this.work.height = 320;
  }

  ngAfterViewInit(): void {
    void this.startCamera();
    void this.detector.ready().then((ok) => (this.finderReady = ok));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    this.camera?.stop();
  }

  async startCamera(): Promise<void> {
    cancelAnimationFrame(this.frame);
    this.camera?.stop();
    this.camera = new PortraitCamera(this.settings);
    this.cameraMessage = '';

    try {
      await this.camera.start();
      const devices = await navigator.mediaDevices.enumerateDevices();
      this.cameras = devices.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
    } catch {
      this.cameraMessage = 'The camera could not be started. Check that it is connected, allowed for this site, and not in use by another program.';
      return;
    }

    if (this.destroyed) { return; }

    this.zone.runOutsideAngular(() => this.loop());
  }

  private loop = (): void => {
    if (this.destroyed) { return; }

    const now = performance.now();

    this.camera.setSettings(this.settings);

    if (now - this.lastDraw >= 45) {
      this.lastDraw = now;
      this.camera.render(this.previewRef.nativeElement, this.settings.mirror);
    }

    if (now - this.lastDetect >= 150) {
      this.lastDetect = now;
      this.camera.render(this.work, false, true);
      const faces = this.finderReady ? this.detector.detect(this.work) : [];
      const brightness = faces.length === 1 ? this.faceBrightness(faces[0]) : null;
      const assessment = assessFace(faces, brightness, this.settings.limits);
      const size = this.camera.sourceSize;

      this.zone.run(() => {
        this.assessment = assessment;
        this.sourceSize = size.width ? `${size.width} x ${size.height}` : '';
      });
    }

    this.frame = requestAnimationFrame(this.loop);
  };

  private faceBrightness(face: { x: number; y: number; width: number; height: number }): number | null {
    try {
      const w = this.work.width, h = this.work.height;
      const x = Math.max(0, Math.floor(face.x * w)), y = Math.max(0, Math.floor(face.y * h));
      const fw = Math.max(1, Math.min(w - x, Math.floor(face.width * w))), fh = Math.max(1, Math.min(h - y, Math.floor(face.height * h)));
      const data = this.work.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, fw, fh).data;
      let sum = 0, n = 0;
      for (let i = 0; i < data.length; i += 16) { sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n++; }
      return n ? sum / n : null;
    } catch {
      return null;
    }
  }

  fmt(value: number | null | undefined, digits = 2): string {
    return value === null || value === undefined ? '-' : value.toFixed(digits);
  }

  changed(restartCamera = false): void {
    this.saved = false;
    if (restartCamera) { void this.startCamera(); }
  }

  save(): void {
    saveCameraSettings(this.settings);
    this.saved = true;
  }

  reset(): void {
    resetCameraSettings();
    this.settings = loadCameraSettings();
    this.saved = false;
    void this.startCamera();
  }
}
