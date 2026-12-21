import { AfterViewInit, Component, ElementRef, EventEmitter, NgZone, OnDestroy, Output, ViewChild } from '@angular/core';
import { SharedModule } from 'src/app/shared/shared.module';
import { FaceDetectorService } from '../../camera/face-detector.service';
import { assessFace, FaceAssessment } from '../../camera/face-guide';
import { CameraSettings, loadCameraSettings } from '../../camera/kiosk-camera-settings';
import { PortraitCamera } from '../../camera/portrait-camera';

type Phase = 'starting' | 'positioning' | 'countdown' | 'review';

/** The face must be right for this long (ms) before the countdown starts, and wrong for this long before it stops. */
const HOLD_MS = 1000;
const LOSE_MS = 700;
/** Seconds counted down before the photo is taken. */
const COUNTDOWN_FROM = 3;
/** The face is looked for this often (ms). */
const DETECT_EVERY_MS = 120;
/** The preview is redrawn this often (ms): about 22 pictures a second is smooth and keeps the kiosk PC free for the camera. */
const DRAW_EVERY_MS = 45;
/** If finding the face is this slow (ms, on average) the machine cannot keep up: the visitor takes the photo by hand. */
const TOO_SLOW_MS = 450;
/** How long the camera gets to show a live picture before it is restarted. */
const START_TIMEOUT_MS = 7000;
const AUTO_RESTARTS = 3;
/** Tries to open the camera before the visitor is told it could not be started. */
const START_ATTEMPTS = 3;

/**
 * Kiosk photo step. A tall (3:4) head-and-shoulders photo, taken by the kiosk itself once the visitor is in the right place:
 * the face is found, checked (one person, centred, right distance, straight, well lit) and the visitor is told in plain words
 * what to change. When it is right the photo is taken after a short countdown. If the face finder cannot run on this machine,
 * the guide stays and the visitor taps "Take photo". Emits the photo as a JPEG file for the ProfileImage attachment.
 */
@Component({
  selector: 'facets-kiosk-selfie',
  templateUrl: './kiosk-selfie.component.html',
  styleUrls: ['./kiosk-selfie.component.scss'],
  standalone: true,
  imports: [SharedModule],
})
export class KioskSelfieComponent implements AfterViewInit, OnDestroy {
  @Output() next = new EventEmitter<File>();
  @ViewChild('preview', { static: true }) previewRef!: ElementRef<HTMLCanvasElement>;

  phase: Phase = 'starting';
  assessment: FaceAssessment | null = null;
  countdown = COUNTDOWN_FROM;
  previewUrl: string | null = null;
  /** The face finder is not available (or too slow): the visitor takes the photo by hand. */
  manual = false;
  /** The camera could not be started (denied / missing / in use): the visitor needs a way forward, not a dead end. */
  cameraFailed = false;
  /** The picture was empty when the shutter was pressed. */
  captureFailed = false;

  private settings!: CameraSettings;
  private camera!: PortraitCamera;
  private work = document.createElement('canvas');
  private frame = 0;
  private lastDetect = 0;
  private lastDraw = 0;
  private okSince = 0;
  private badSince = 0;
  private countdownTimer?: ReturnType<typeof setTimeout>;
  private watch?: ReturnType<typeof setInterval>;
  private deadline = 0;
  private restarts = 0;
  private detectTimes: number[] = [];
  private captured: File | null = null;
  private destroyed = false;
  /** Counts the times the camera was (re)started, so a slow start that was replaced does nothing. */
  private runId = 0;

  constructor(private detector: FaceDetectorService, private zone: NgZone) {
    this.work.width = 240;
    this.work.height = 320;
  }

  ngAfterViewInit(): void {
    void this.begin();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopEverything();
    if (this.previewUrl) { URL.revokeObjectURL(this.previewUrl); }
  }

  get subtitle(): string {
    if (this.phase === 'review') { return 'This photo goes on your pass.'; }
    return this.manual ? 'Stand where the oval is, then tap the button.' : 'Look at the camera and stand where the oval is.';
  }

  get title(): string {
    return this.phase === 'review' ? 'Is this photo OK?' : 'Take your photo';
  }

  get ovalTone(): string {
    if (this.phase === 'countdown') { return 'ok'; }
    return this.manual || !this.assessment ? '' : this.assessment.ok ? 'ok' : 'warn';
  }

  get chips(): { label: string; ok: boolean }[] {
    const c = this.assessment?.checks;
    return [
      { label: 'Face found', ok: !!c?.face },
      { label: 'In the oval', ok: !!c?.centred },
      { label: 'Right distance', ok: !!c?.distance },
      { label: 'Head straight', ok: !!c?.straight },
      { label: 'Good light', ok: !!c?.light },
    ];
  }

  // ---------------------------------------------------------------- start

  private async begin(): Promise<void> {
    this.settings = loadCameraSettings();
    this.camera = new PortraitCamera(this.settings);
    this.cameraFailed = false;
    this.captureFailed = false;
    this.phase = 'starting';

    // The face finder loads while the camera starts.
    const finderReady = this.detector.ready();

    const run = ++this.runId;
    const camera = this.camera;
    let started = false;

    // A camera that was only just released (or is still waking up) can refuse the first request: try a few times before giving up.
    for (let attempt = 1; attempt <= START_ATTEMPTS && !started; attempt++) {
      try {
        await camera.start();
        started = true;
      } catch (error) {
        const reason = (error as DOMException)?.name;

        // Refused by the visitor or the settings: trying again will not change that. (A camera that is "not found" or "in use" can be
        // a camera that was only just released or is waking up, so that is tried again.)
        if (reason === 'NotAllowedError' || reason === 'SecurityError') { break; }

        if (attempt < START_ATTEMPTS) { await new Promise((resolve) => setTimeout(resolve, 700)); }
        if (this.destroyed || run !== this.runId) { camera.stop(); return; }
      }
    }

    if (!started) {
      this.cameraFailed = true;
      return;
    }

    if (this.destroyed || run !== this.runId) { camera.stop(); return; }

    this.manual = !(await finderReady);
    this.phase = 'positioning';
    this.okSince = 0;
    this.badSince = 0;
    this.assessment = null;
    this.startWatch();
    this.zone.runOutsideAngular(() => this.loop());
  }

  retryCamera(): void {
    this.stopEverything();
    this.restarts = 0;
    void this.begin();
  }

  private startWatch(): void {
    this.deadline = Date.now() + START_TIMEOUT_MS;
    this.watch = setInterval(() => this.checkCamera(), 500);
  }

  /** A camera can start "successfully" and then show nothing: restart it a few times, then tell the visitor. */
  private checkCamera(): void {
    const state = this.camera.state();

    if (state === 'live') {
      this.deadline = Date.now() + START_TIMEOUT_MS;
      return;
    }

    if (state === 'dead' || Date.now() > this.deadline) {
      if (this.restarts >= AUTO_RESTARTS) {
        this.zone.run(() => { this.stopEverything(); this.cameraFailed = true; });
        return;
      }

      this.restarts++;
      this.stopEverything();
      void this.begin();
    }
  }

  // ----------------------------------------------------------------- loop

  private loop = (): void => {
    if (this.destroyed || this.phase === 'review') { return; }

    const now = performance.now();

    if (now - this.lastDraw >= DRAW_EVERY_MS) {
      this.lastDraw = now;
      this.camera.render(this.previewRef.nativeElement, this.settings.mirror);
    }

    if (!this.manual && now - this.lastDetect >= DETECT_EVERY_MS) {
      this.lastDetect = now;
      this.look(now);
    }

    this.frame = requestAnimationFrame(this.loop);
  };

  /** Finds the face in the current picture and decides what to say. */
  private look(now: number): void {
    this.camera.render(this.work, false, true);

    const started = performance.now();
    const faces = this.detector.detect(this.work);
    this.detectTimes.push(performance.now() - started);
    if (this.detectTimes.length > 8) { this.detectTimes.shift(); }

    if (this.detectTimes.length === 8 && this.detectTimes.reduce((a, b) => a + b, 0) / 8 > TOO_SLOW_MS) {
      this.zone.run(() => { this.manual = true; this.assessment = null; });
      return;
    }

    const brightness = faces.length === 1 ? this.faceBrightness(faces[0]) : null;
    const assessment = assessFace(faces, brightness, this.settings.limits);

    this.zone.run(() => {
      this.assessment = assessment;
      this.advance(assessment, now);
    });
  }

  /** Average brightness (0 to 255) of the face. */
  private faceBrightness(face: { x: number; y: number; width: number; height: number }): number | null {
    try {
      const w = this.work.width, h = this.work.height;
      const x = Math.max(0, Math.floor(face.x * w)), y = Math.max(0, Math.floor(face.y * h));
      const fw = Math.max(1, Math.min(w - x, Math.floor(face.width * w))), fh = Math.max(1, Math.min(h - y, Math.floor(face.height * h)));
      const data = this.work.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, fw, fh).data;
      let sum = 0, n = 0;

      for (let i = 0; i < data.length; i += 16) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        n++;
      }

      return n ? sum / n : null;
    } catch {
      return null;
    }
  }

  private advance(a: FaceAssessment, now: number): void {
    if (this.phase === 'positioning') {
      if (a.ok) {
        this.okSince = this.okSince || now;
        if (now - this.okSince >= HOLD_MS) { this.startCountdown(); }
      } else {
        this.okSince = 0;
      }
    } else if (this.phase === 'countdown') {
      if (a.ok) {
        this.badSince = 0;
      } else {
        this.badSince = this.badSince || now;
        if (now - this.badSince >= LOSE_MS) { this.cancelCountdown(); }
      }
    }
  }

  // ------------------------------------------------------------ countdown

  private startCountdown(): void {
    this.phase = 'countdown';
    this.countdown = COUNTDOWN_FROM;
    this.badSince = 0;
    this.tick();
  }

  private tick(): void {
    clearTimeout(this.countdownTimer);
    this.countdownTimer = setTimeout(() => {
      this.zone.run(() => {
        if (this.phase !== 'countdown') { return; }
        this.countdown--;
        if (this.countdown <= 0) { void this.capture(); } else { this.tick(); }
      });
    }, 900);
  }

  private cancelCountdown(): void {
    clearTimeout(this.countdownTimer);
    this.phase = 'positioning';
    this.okSince = 0;
  }

  // -------------------------------------------------------------- capture

  /** Also used by the "Take photo" button when the face finder is not running. */
  async capture(): Promise<void> {
    clearTimeout(this.countdownTimer);

    if (this.camera.state() !== 'live') {
      this.captureFailed = true;
      this.phase = 'positioning';
      return;
    }

    try {
      const blob = await this.camera.takePhoto();

      this.captureFailed = false;
      this.captured = new File([blob], `selfie-${Date.now()}.jpg`, { type: 'image/jpeg' });
      this.previewUrl = URL.createObjectURL(blob);
      this.phase = 'review';
      cancelAnimationFrame(this.frame);
    } catch {
      this.captureFailed = true;
      this.phase = 'positioning';
    }
  }

  retake(): void {
    if (this.previewUrl) { URL.revokeObjectURL(this.previewUrl); }
    this.previewUrl = null;
    this.captured = null;
    this.phase = 'positioning';
    this.okSince = 0;
    this.assessment = null;
    this.zone.runOutsideAngular(() => this.loop());
  }

  confirm(): void {
    if (this.captured) {
      this.next.emit(this.captured);
    }
  }

  private stopEverything(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.countdownTimer);
    if (this.watch) { clearInterval(this.watch); this.watch = undefined; }
    this.camera?.stop();
  }
}
