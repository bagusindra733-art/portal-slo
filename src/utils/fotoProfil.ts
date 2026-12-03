/**
 * Foto profil: dikecilkan di browser menjadi JPEG persegi 256 x 256 (potong tengah), supaya ringan
 * (~20-40 KB) dan aman disimpan sebagai data-URL.
 */
export const FOTO_UKURAN = 256;
export const FOTO_MAX_INPUT_BYTES = 8 * 1024 * 1024;

/** Kotak persegi terbesar di tengah gambar w x h (untuk memotong foto menjadi persegi). */
export function kotakTengah(w: number, h: number): { sx: number; sy: number; sisi: number } {
  const sisi = Math.min(w, h);
  return { sx: Math.round((w - sisi) / 2), sy: Math.round((h - sisi) / 2), sisi };
}

/** Baca file gambar -> data-URL JPEG 256 x 256. Melempar Error berpesan Indonesia bila gagal. */
export function bacaFotoProfil(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif|bmp)$/i.test(file.type)) {
    return Promise.reject(new Error('File harus berupa gambar (JPG, PNG, atau WebP).'));
  }
  if (file.size > FOTO_MAX_INPUT_BYTES) {
    return Promise.reject(new Error('Ukuran gambar maksimal 8 MB.'));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const { sx, sy, sisi } = kotakTengah(img.naturalWidth, img.naturalHeight);
        if (sisi < 1) throw new Error('empty');
        const c = document.createElement('canvas');
        c.width = FOTO_UKURAN;
        c.height = FOTO_UKURAN;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('no-canvas');
        ctx.fillStyle = '#ffffff'; // PNG transparan -> latar putih (JPEG tidak punya transparansi)
        ctx.fillRect(0, 0, FOTO_UKURAN, FOTO_UKURAN);
        ctx.drawImage(img, sx, sy, sisi, sisi, 0, 0, FOTO_UKURAN, FOTO_UKURAN);
        resolve(c.toDataURL('image/jpeg', 0.85));
      } catch {
        reject(new Error('Gambar tidak dapat diproses.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gambar tidak dapat dibaca.'));
    };
    img.src = url;
  });
}

/* ---- Cadangan per perangkat: dipakai bila server akun tidak menyimpan foto (mode Google Sheet) ---- */

const kunciLokal = (username: string) => `slo_foto_${username.trim().toLowerCase()}`;

export function bacaFotoLokal(username?: string): string {
  if (!username) return '';
  try {
    return localStorage.getItem(kunciLokal(username)) || '';
  } catch {
    return '';
  }
}

export function simpanFotoLokal(username: string | undefined, dataUrl: string): void {
  if (!username) throw new Error('Akun tidak dikenal.');
  try {
    if (dataUrl) localStorage.setItem(kunciLokal(username), dataUrl);
    else localStorage.removeItem(kunciLokal(username));
  } catch {
    throw new Error('Penyimpanan browser penuh atau tidak tersedia.');
  }
}
