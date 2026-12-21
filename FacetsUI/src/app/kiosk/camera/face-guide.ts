import { CameraLimits } from './kiosk-camera-settings';

/** A face found in the photo area. Positions are shares (0 to 1) of the photo's width and height. */
export interface FoundFace {
  /** Left, top, width and height of the face box. */
  x: number; y: number; width: number; height: number;
  /** Eyes, nose and mouth (when the detector gives them). Same units. */
  rightEye?: { x: number; y: number };
  leftEye?: { x: number; y: number };
  nose?: { x: number; y: number };
}

export interface FaceChecks {
  face: boolean;
  centred: boolean;
  distance: boolean;
  straight: boolean;
  light: boolean;
}

export interface FaceAssessment {
  /** Everything is right: the photo can be taken. */
  ok: boolean;
  /** What to tell the visitor, in plain words. */
  message: string;
  /** How to show the message and the oval. */
  tone: 'warn' | 'ok' | 'bad';
  checks: FaceChecks;
  /** The measured numbers (for the technician's set-up screen). */
  measured: { faceWidth: number | null; offsetX: number | null; offsetY: number | null; tiltDeg: number | null; turn: number | null; brightness: number | null };
}

const NONE: FaceChecks = { face: false, centred: false, distance: false, straight: false, light: false };

/**
 * Decides whether the picture is ready to be taken, and if not what the visitor should change. One thing is said at a time,
 * the most important first: a person in view, one person, how far away, where in the picture, how straight, how light.
 */
export function assessFace(faces: FoundFace[], brightness: number | null, limits: CameraLimits): FaceAssessment {
  const empty = { faceWidth: null, offsetX: null, offsetY: null, tiltDeg: null, turn: null, brightness };

  if (faces.length === 0) {
    return { ok: false, message: 'Please stand in front of the camera', tone: 'warn', checks: { ...NONE }, measured: empty };
  }

  if (faces.length > 1) {
    return { ok: false, message: 'We can only see one person at a time', tone: 'warn', checks: { ...NONE }, measured: empty };
  }

  const face = faces[0];
  const centreX = face.x + face.width / 2;
  const centreY = face.y + face.height / 2;
  const offsetX = centreX - 0.5;
  const offsetY = centreY - limits.targetY;

  let tiltDeg: number | null = null;
  let turn: number | null = null;

  if (face.rightEye && face.leftEye) {
    tiltDeg = Math.atan2(face.leftEye.y - face.rightEye.y, face.leftEye.x - face.rightEye.x) * 180 / Math.PI;
    // the two eyes are reported on the person's right and left, which are on the picture's left and right: the line between them runs left to right
    if (Math.abs(tiltDeg) > 90) { tiltDeg = tiltDeg > 0 ? tiltDeg - 180 : tiltDeg + 180; }

    if (face.nose) {
      const eyeMiddle = (face.rightEye.x + face.leftEye.x) / 2;
      const eyeGap = Math.abs(face.leftEye.x - face.rightEye.x) || 1e-6;
      turn = (face.nose.x - eyeMiddle) / eyeGap;
    }
  }

  const measured = { faceWidth: face.width, offsetX, offsetY, tiltDeg, turn, brightness };

  const tooFar = face.width < limits.minFaceWidth;
  const tooClose = face.width > limits.maxFaceWidth;
  // The camera faces the visitor, so the left of the camera's picture is the visitor's RIGHT side.
  const offLeft = offsetX < -limits.maxOffsetX;   // the visitor is too far to their right
  const offRight = offsetX > limits.maxOffsetX;   // ... or too far to their left
  const tooHigh = offsetY < -limits.maxOffsetY;
  const tooLow = offsetY > limits.maxOffsetY;
  const tilted = tiltDeg !== null && Math.abs(tiltDeg) > limits.maxTiltDeg;
  const turned = turn !== null && Math.abs(turn) > limits.maxTurn;
  const dark = brightness !== null && brightness < limits.minBrightness;
  const bright = brightness !== null && brightness > limits.maxBrightness;

  const checks: FaceChecks = {
    face: true,
    centred: !(offLeft || offRight || tooHigh || tooLow),
    distance: !(tooFar || tooClose),
    straight: !(tilted || turned),
    light: !(dark || bright),
  };

  const say = (message: string): FaceAssessment => ({ ok: false, message, tone: 'warn', checks, measured });

  if (tooFar) return say('Step a little closer');
  if (tooClose) return say('Step back a little');
  // the words are the visitor's own left and right
  if (offLeft) return say('Move a little to your left');
  if (offRight) return say('Move a little to your right');
  if (tooHigh) return say('Lower your head a little');
  if (tooLow) return say('Raise your head a little');
  if (tilted || turned) return say('Keep your head straight and look at the camera');
  if (dark) return say('It is a little dark here. Please face the light');
  if (bright) return say('It is very bright behind you. Please face the light');

  return { ok: true, message: 'Perfect. Hold still...', tone: 'ok', checks, measured };
}
