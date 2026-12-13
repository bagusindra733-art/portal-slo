import { Capacitor } from '@capacitor/core';

/** True bila berjalan sebagai aplikasi Android (Capacitor), bukan di browser. */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

/**
 * Ubah data-URL menjadi Blob tanpa fetch(): CSP situs (connect-src) memblokir fetch ke `data:`.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  const koma = dataUrl.indexOf(',');
  const kepala = dataUrl.slice(0, koma);
  if (koma < 0 || !kepala.startsWith('data:')) throw new Error('Format berkas tidak valid');
  const isi = dataUrl.slice(koma + 1);
  const biner = kepala.endsWith(';base64') ? atob(isi) : unescape(encodeURIComponent(decodeURIComponent(isi)));
  const bytes = new Uint8Array(biner.length);
  for (let i = 0; i < biner.length; i++) bytes[i] = biner.charCodeAt(i);
  return new Blob([bytes], { type: kepala.slice(5).split(';')[0] || 'application/octet-stream' });
}

/** WebView dan Chrome di Android tidak bisa menampilkan PDF di dalam halaman (iframe). */
export const bisaPratinjauPdf = (): boolean => !isNativeApp() && !/Android/i.test(navigator.userAgent);

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca berkas'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Di aplikasi Android, unduhan lewat <a download> tidak jalan di WebView.
 * Berkas ditulis ke cache perangkat lalu dibuka lewat menu Bagikan
 * (pengguna bisa simpan ke Files/Drive, atau kirim lewat WhatsApp).
 */
export async function saveBlobNative(blob: Blob, filename: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const safeName = filename.replace(/[\\/:*?"<>|]+/g, '_');
  const data = await blobToBase64(blob);
  await Filesystem.writeFile({ path: safeName, data, directory: Directory.Cache });
  const { uri } = await Filesystem.getUri({ path: safeName, directory: Directory.Cache });
  await Share.share({ title: safeName, url: uri, dialogTitle: 'Simpan atau bagikan berkas' });
}
