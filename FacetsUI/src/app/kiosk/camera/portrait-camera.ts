import { cameraState, CameraState } from 'src/app/core/extensions/camera-health';
import { CameraSettings } from './kiosk-camera-settings';

/** The photo is tall (3:4): the shape of the pass photo box, so what the visitor sees is what is printed. */
export const PHOTO_ASPECT = 3 / 4;
/** The saved photo is never taller than this (pixels). */
const MAX_PHOTO_HEIGHT = 1200;

/**
 * Looks after the camera: starts it, and turns what it sees into a tall (3:4) head-and-shoulders picture, whatever way up the camera
 * is fitted (rotate) and however wide its picture is (the middle of it is used). The preview can be a mirror; the saved photo never is.
 */
export class PortraitCamera {
  readonly video = document.createElement('video');
  private stream: MediaStream | null = null;
  private settings: CameraSettings;

  constructor(settings: CameraSettings) {
    this.settings = settings;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
  }

  setSettings(settings: CameraSettings): void {
    this.settings = settings;
  }

  async start(): Promise<void> {
    this.stop();

    // 1280 x 720 is plenty for a tall head-and-shoulders photo (540 x 720) and is much lighter on the kiosk PC than a full 1080p stream.
    const video: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };

    if (this.settings.deviceId) {
      video.deviceId = { exact: this.settings.deviceId };
    } else {
      video.facingMode = 'user';
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    this.video.srcObject = this.stream;

    await this.video.play();
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  state(): CameraState {
    return cameraState(this.video);
  }

  /** The size of the camera's own picture, after turning it ("1920 x 1080"). */
  get sourceSize(): { width: number; height: number } {
    const sideways = this.settings.rotate === 90 || this.settings.rotate === 270;

    return sideways
      ? { width: this.video.videoHeight, height: this.video.videoWidth }
      : { width: this.video.videoWidth, height: this.video.videoHeight };
  }

  /** The middle part of the (turned) camera picture that has the photo's shape. */
  private cropRect(): { x: number; y: number; width: number; height: number } {
    const { width: ew, height: eh } = this.sourceSize;

    if (ew / eh > PHOTO_ASPECT) {
      const width = eh * PHOTO_ASPECT;
      return { x: (ew - width) / 2, y: 0, width, height: eh };
    }

    const height = ew / PHOTO_ASPECT;
    return { x: 0, y: (eh - height) / 2, width: ew, height };
  }

  /** Draws the current picture into `target`, turned and cut to the photo's shape. `forReading` is for a canvas whose pixels are read back (the face finder's). */
  render(target: HTMLCanvasElement, mirror: boolean, forReading = false): void {
    const ctx = target.getContext('2d', forReading ? { willReadFrequently: true } : undefined);

    if (!ctx || this.video.videoWidth === 0) { return; }

    const crop = this.cropRect();
    const { width: ew, height: eh } = this.sourceSize;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, target.width, target.height);

    if (mirror) {
      ctx.translate(target.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.scale(target.width / crop.width, target.height / crop.height);
    ctx.translate(-crop.x, -crop.y);
    ctx.translate(ew / 2, eh / 2);
    ctx.rotate(this.settings.rotate * Math.PI / 180);
    ctx.translate(-this.video.videoWidth / 2, -this.video.videoHeight / 2);
    ctx.drawImage(this.video, 0, 0);
  }

  /** The photo to keep: as sharp as the camera allows (up to 900 x 1200), not mirrored. */
  takePhoto(): Promise<Blob> {
    const crop = this.cropRect();
    const scale = Math.min(1, MAX_PHOTO_HEIGHT / crop.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(crop.width * scale);
    canvas.height = Math.round(crop.height * scale);

    this.render(canvas, false);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('The photo could not be saved')), 'image/jpeg', 0.92);
    });
  }
}
