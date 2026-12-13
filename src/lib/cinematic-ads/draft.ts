import type { MusicStyle } from './music';
import { type Brief, type Scene, type Focus, type Media, type Voice, type Platform } from './plan';
export type Still = Focus & { blob: Blob; label: string };
export type Draft = {
  brief: Omit<Brief, 'screens'>;
  screens: Still[];
  logo?: Blob;
  rows: Scene[];
  color: string;
  accent: string;
  device: Media['device'];
  speaker: Voice['speaker'] | 'none';
  tone: Voice['tone'];
  music?: MusicStyle;
  platform: Platform;
};
export async function photo(blob: Blob) {
  if (!['image/png', 'image/webp', 'image/jpeg'].includes(blob.type) || blob.size > 12 * 1024 * 1024)
    throw Error('Gunakan PNG, JPEG atau WebP hingga 12 MB.');
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.naturalWidth * img.naturalHeight > 18000000) throw Error('Resolusi melebihi 18 megapiksel.');
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function loadMedia(d: Draft): Promise<Media> {
  if (!d.logo || !d.screens.length) throw Error('Tambahkan logo dan layar produk terlebih dahulu.');
  const logo = await photo(d.logo);
  const screens = await Promise.all(d.screens.map(async (s) => ({ ...s, image: await photo(s.blob) })));
  return { color: d.color, accent: d.accent, device: d.device, logo, screens };
}
// Keep only the chosen rectangle. Even a zoom-out or transition cannot recover discarded pixels.
export async function crop(blob: Blob, [left, top, right, bottom]: number[]) {
  const img = await photo(blob);
  const c = document.createElement('canvas');
  const x = Math.ceil((img.width * left) / 100),
    y = Math.ceil((img.height * top) / 100);
  c.width = Math.max(0, Math.floor(img.width * (1 - right / 100)) - x);
  c.height = Math.max(0, Math.floor(img.height * (1 - bottom / 100)) - y);
  if (c.width < 24 || c.height < 24) throw Error('Area yang dipilih terlalu kecil.');
  c.getContext('2d')!.drawImage(img, x, y, c.width, c.height, 0, 0, c.width, c.height);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error('Gagal memotong layar.')))),
  );
}
export function localDraft(key: string, write?: Draft) {
  return new Promise<Draft | undefined>((resolve, reject) => {
    const db = indexedDB.open('veloxa-commercial-v1', 1);
    db.onupgradeneeded = () => db.result.createObjectStore('ads');
    db.onerror = () => reject(Error('Penyimpanan lokal tidak tersedia.'));
    db.onsuccess = () => {
      const tx = db.result.transaction('ads', write ? 'readwrite' : 'readonly');
      const store = tx.objectStore('ads');
      const read = write ? undefined : store.get(key);
      if (write) store.put(write, key);
      tx.oncomplete = () => {
        db.result.close();
        resolve(read?.result);
      };
      tx.onabort = () => {
        db.result.close();
        reject(Error('Draf tidak dapat diakses. Periksa ruang perangkat.'));
      };
    };
  });
}
