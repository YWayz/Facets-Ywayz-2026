/**
 * The kiosk's camera settings. They are kept on the kiosk itself (this browser), so a technician can fit and tune each kiosk
 * on site, on the camera set-up screen (/kiosk/camera), without a new release.
 */
export interface CameraLimits {
  /** The face must be at least this share of the photo's width (too far away below this). */
  minFaceWidth: number;
  /** ... and at most this share (too close above this). */
  maxFaceWidth: number;
  /** How far the face may be from the middle of the oval, as a share of the photo's width. */
  maxOffsetX: number;
  /** ... and of its height. */
  maxOffsetY: number;
  /** Where the middle of the face should be, as a share of the photo's height from the top (the oval's centre). */
  targetY: number;
  /** The head may be tilted (eyes not level) by at most this many degrees. */
  maxTiltDeg: number;
  /** How far the nose may be from the middle of the eyes, as a share of the distance between the eyes (turned away). */
  maxTurn: number;
  /** Average brightness (0-255) of the face: darker than this is too dark ... */
  minBrightness: number;
  /** ... and brighter than this is too bright (backlit / washed out). */
  maxBrightness: number;
}

export interface CameraSettings {
  /** The camera to use ('' = the first one). */
  deviceId: string;
  /** Turn the picture (degrees clockwise) when the camera is fitted sideways or upside down. */
  rotate: 0 | 90 | 180 | 270;
  /** Show the preview as a mirror (the saved photo is never mirrored). */
  mirror: boolean;
  limits: CameraLimits;
}

export const DEFAULT_LIMITS: CameraLimits = {
  minFaceWidth: 0.30,
  maxFaceWidth: 0.52,
  maxOffsetX: 0.12,
  maxOffsetY: 0.12,
  targetY: 0.42,
  maxTiltDeg: 10,
  maxTurn: 0.30,
  minBrightness: 70,
  maxBrightness: 215,
};

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  deviceId: '',
  rotate: 0,
  mirror: true,
  limits: DEFAULT_LIMITS,
};

const KEY = 'facets.kiosk.camera';

export function loadCameraSettings(): CameraSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (saved && typeof saved === 'object') {
      return {
        deviceId: typeof saved.deviceId === 'string' ? saved.deviceId : '',
        rotate: [0, 90, 180, 270].includes(saved.rotate) ? saved.rotate : 0,
        mirror: saved.mirror !== false,
        limits: { ...DEFAULT_LIMITS, ...(saved.limits ?? {}) },
      };
    }
  } catch { /* unreadable: the defaults are used */ }

  return { ...DEFAULT_CAMERA_SETTINGS, limits: { ...DEFAULT_LIMITS } };
}

export function saveCameraSettings(settings: CameraSettings): void {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage full or blocked: the settings are not kept */ }
}

export function resetCameraSettings(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to reset */ }
}
