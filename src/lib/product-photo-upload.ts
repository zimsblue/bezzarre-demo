import { MAX_PRODUCT_PHOTOS } from './product-photos';

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
export function validatePhotoFiles(files: readonly { type: string; size: number }[], existing: number) {
  if (files.length + existing > MAX_PRODUCT_PHOTOS) throw new Error('Maksimal 4 foto per produk.');
  for (const file of files) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Format harus JPG, PNG, atau WebP.');
    if (file.size > MAX_PHOTO_BYTES) throw new Error('Ukuran foto maksimal 3 MB.');
  }
}
export function photoDimensions(width: number, height: number) {
  const scale = Math.min(1, 900 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
export type PreparedPhoto = { id: string; blob: Blob; preview: string };
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const dimensions = photoDimensions(bitmap.width, bitmap.height);
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Foto tidak bisa diproses.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Foto tidak bisa diproses.')), 'image/jpeg', 0.8));
    return { id: crypto.randomUUID(), blob, preview: canvas.toDataURL('image/jpeg', 0.8) };
  } finally { bitmap.close(); }
}

export async function uploadProductPhotos(photos: readonly PreparedPhoto[], userId: string, upload: (path: string, blob: Blob) => Promise<void>, remove: (paths: string[]) => Promise<void>, progress: (current: number, total: number) => void) {
  const paths: string[] = [];
  try {
    for (const [index, photo] of photos.entries()) {
      progress(index + 1, photos.length);
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      await upload(path, photo.blob);
      paths.push(path);
    }
    return paths;
  } catch {
    if (paths.length) await remove(paths).catch(() => undefined);
    throw new Error('Foto gagal diunggah. Coba lagi.');
  }
}