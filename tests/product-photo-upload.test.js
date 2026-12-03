import { describe, expect, test } from 'bun:test';
import { validatePhotoFiles, photoDimensions, uploadProductPhotos } from '../src/lib/product-photo-upload';

describe('unggah foto produk', () => {
  test('maksimal empat foto termasuk foto yang sudah dipilih', () => {
    expect(() => validatePhotoFiles([{ type: 'image/jpeg', size: 1 }], 4)).toThrow('Maksimal 4 foto per produk.');
    expect(() => validatePhotoFiles(Array(4).fill({ type: 'image/png', size: 1 }), 0)).not.toThrow();
  });
  test('hanya JPG PNG dan WebP', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(() => validatePhotoFiles([{ type, size: 1 }], 0)).not.toThrow();
    expect(() => validatePhotoFiles([{ type: 'image/gif', size: 1 }], 0)).toThrow('Format harus JPG, PNG, atau WebP.');
  });
  test('batas ukuran tiga MB', () => {
    expect(() => validatePhotoFiles([{ type: 'image/jpeg', size: 3 * 1024 * 1024 }], 0)).not.toThrow();
    expect(() => validatePhotoFiles([{ type: 'image/jpeg', size: 3 * 1024 * 1024 + 1 }], 0)).toThrow('Ukuran foto maksimal 3 MB.');
  });
  test('sisi terpanjang maksimal 900 tanpa memperbesar foto kecil', () => {
    expect(photoDimensions(1800, 1200)).toEqual({ width: 900, height: 600 });
    expect(photoDimensions(600, 1800)).toEqual({ width: 300, height: 900 });
    expect(photoDimensions(200, 100)).toEqual({ width: 200, height: 100 });
  });
  test('unggahan gagal menghapus foto sebelumnya dan tidak mengembalikan path', async () => {
    const removed = []; let calls = 0;
    const photos = [1, 2, 3].map(id => ({ id: String(id), blob: new Blob(['x']), preview: '' }));
    await expect(uploadProductPhotos(photos, 'caller', async () => { if (++calls === 2) throw new Error('failed'); }, async paths => removed.push(...paths), () => {})).rejects.toThrow('Foto gagal diunggah. Coba lagi.');
    expect(calls).toBe(2); expect(removed).toHaveLength(1); expect(removed[0]).toMatch(/^caller\/[0-9a-f-]{36}\.jpg$/);
  });
  test('urutan foto dan kemajuan unggahan dipertahankan', async () => {
    const uploaded = []; const progress = [];
    const photos = ['cover', 'other'].map(id => ({ id, blob: new Blob([id]), preview: '' }));
    const paths = await uploadProductPhotos(photos, 'caller', async (path, blob) => uploaded.push([path, await blob.text()]), async () => {}, (a, b) => progress.push([a,b]));
    expect(uploaded.map(row => row[1])).toEqual(['cover','other']);
    expect(paths).toEqual(uploaded.map(row => row[0])); expect(progress).toEqual([[1,2],[2,2]]);
  });
});