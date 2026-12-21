import { Injectable } from '@angular/core';
import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision';
import { FoundFace } from './face-guide';

/** How long the face finder gets to load before the kiosk falls back to taking the photo by hand. */
const LOAD_TIMEOUT_MS = 12000;

/**
 * Finds faces in the camera picture. It runs entirely in this browser (the model and its engine are part of the app,
 * under assets/mediapipe), so no picture leaves the kiosk until the visitor accepts the photo.
 *
 * `window.__facetsFaceStub`, when a test sets it, stands in for the finder (so screens can be tested without a real face on camera).
 */
@Injectable({ providedIn: 'root' })
export class FaceDetectorService {
  private detector: FaceDetector | null = null;
  private loading: Promise<boolean> | null = null;
  private lastTimestamp = 0;

  /** True when faces can be found. False means the kiosk should offer a plain "Take photo" button instead. */
  ready(): Promise<boolean> {
    if ((window as any).__facetsFaceStub) {
      return Promise.resolve(true);
    }

    if (this.detector) {
      return Promise.resolve(true);
    }

    if (!this.loading) {
      this.loading = Promise.race([
        this.load(),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), LOAD_TIMEOUT_MS)),
      ]).then((ok) => {
        if (!ok) { this.loading = null; }
        return ok;
      });
    }

    return this.loading;
  }

  private async load(): Promise<boolean> {
    try {
      const base = new URL('assets/mediapipe/', document.baseURI).href;
      const fileset = await FilesetResolver.forVisionTasks(base + 'wasm');

      this.detector = await FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: base + 'blaze_face_short_range.bin', delegate: 'CPU' },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.6,
      });

      return true;
    } catch {
      this.detector = null;
      return false;
    }
  }

  /** The faces in this picture (positions as shares of its width and height). */
  detect(picture: HTMLCanvasElement): FoundFace[] {
    const stub = (window as any).__facetsFaceStub;

    if (stub) {
      return stub() ?? [];
    }

    if (!this.detector) {
      return [];
    }

    // the engine needs times that only go up
    const now = Math.max(performance.now(), this.lastTimestamp + 1);
    this.lastTimestamp = now;

    const result = this.detector.detectForVideo(picture, now);
    const w = picture.width, h = picture.height;

    return result.detections.map((d) => {
      const box = d.boundingBox!;
      const k = d.keypoints ?? [];

      return {
        x: box.originX / w,
        y: box.originY / h,
        width: box.width / w,
        height: box.height / h,
        rightEye: k[0] ? { x: k[0].x, y: k[0].y } : undefined,
        leftEye: k[1] ? { x: k[1].x, y: k[1].y } : undefined,
        nose: k[2] ? { x: k[2].x, y: k[2].y } : undefined,
      };
    });
  }
}
