/**
 * Is the camera really showing a picture? A camera can start "successfully" and then hand back a video whose track has already ended
 * (the picture is then only a couple of pixels wide) without any error being raised. Both camera screens use this to notice and restart.
 */
export type CameraState = 'live' | 'dead' | 'pending';

/** Smaller than this (either side) is not a picture of a face. */
export const MIN_CAMERA_SIDE_PX = 100;

export function cameraState(video: HTMLVideoElement | null): CameraState {
  if (!video) {
    return 'pending';
  }

  const stream = video.srcObject as MediaStream | null;
  const tracks = stream?.getTracks?.() ?? [];

  if (tracks.length > 0 && tracks.every(t => t.readyState === 'ended')) {
    return 'dead';
  }

  if (video.videoWidth >= MIN_CAMERA_SIDE_PX && video.videoHeight >= MIN_CAMERA_SIDE_PX && !video.paused && video.readyState >= 2) {
    return 'live';
  }

  return 'pending';
}
