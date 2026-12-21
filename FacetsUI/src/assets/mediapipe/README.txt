Face finder for the kiosk photo step (runs in the browser; no picture leaves the kiosk).
- wasm/vision_wasm_internal.*  copied at build time from node_modules/@mediapipe/tasks-vision (see angular.json).
- blaze_face_short_range.bin   the MediaPipe "BlazeFace short range" face detection model (Apache 2.0), downloaded from
  https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite
  and saved with a .bin extension because the web server only serves file types it knows (.tflite is not one of them).
