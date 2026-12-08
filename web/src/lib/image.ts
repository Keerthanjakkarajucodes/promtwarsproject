import type { ImagePayload } from './api';

const MAX_EDGE = 1024;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 12 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED.includes(file.type)) return 'Use a JPEG, PNG or WebP photo.';
  if (file.size > MAX_INPUT_BYTES) return 'That photo is over 12 MB. Try a smaller one.';
  return null;
}

/** Resizes and re-encodes a photo in the browser so uploads stay small (about 100 to 250 KB). Also strips EXIF location data. */
export async function compressImage(file: File): Promise<{ payload: ImagePayload; previewUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  let quality = 0.82;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 650_000 && quality > 0.4) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return { payload: { mime: 'image/jpeg', data: dataUrl.split(',')[1] }, previewUrl: dataUrl };
}
