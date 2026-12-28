const MAX_SIDE = 1400;
const JPEG_QUALITY = 0.82;

/** Shrinks a photo so that a month of them fits on the phone. Returns a JPEG data URL. */
export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth * scale;
    canvas.height = image.naturalHeight * scale;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function photoToBlob(dataUrl) {
  const bytes = atob(dataUrl.split(',')[1]);
  return new Blob([Uint8Array.from(bytes, (char) => char.charCodeAt(0))], { type: 'image/jpeg' });
}
