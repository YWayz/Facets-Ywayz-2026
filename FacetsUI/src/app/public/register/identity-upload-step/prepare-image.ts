/**
 * Turns a picture the visitor chose into a copy held in memory, scaled down and saved as JPG.
 *
 * Why a copy: on a phone the chosen file is only a pointer to a temporary file. The browser can remove that file once the
 * file box is cleared or the step is closed, and the registration is sent two steps later. The upload then leaves the phone
 * with an empty body, and the server answers "The FirstName field is required" although everything was filled in.
 *
 * Why scaled down: phone cameras produce pictures above the 5 MB / 25 megapixel limits of the server.
 */

const MAX_SIDE = 2000;
const JPEG_QUALITY = 0.85;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('not a picture'));
    };
    image.src = url;
  });
}

function toJpeg(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
}

/** Rejects when the file cannot be read as a picture by this browser. */
export async function prepareImage(file: File): Promise<File> {
  const image = await loadImage(file);
  const width = image.naturalWidth;
  const height = image.naturalHeight;

  if (!width || !height) {
    throw new Error('not a picture');
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('no canvas');
  }
  // A JPG has no transparency: put white behind a transparent PNG instead of black.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await toJpeg(canvas);
  if (!blob || blob.size === 0) {
    throw new Error('could not save the picture');
  }

  const baseName = file.name.replace(/\.[^.]*$/, '') || 'photo';
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
}
