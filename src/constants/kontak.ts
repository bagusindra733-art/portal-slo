/**
 * Kontak resmi yang tampil di Pengaturan → Hubungi Kami.
 * Diambil dari kop Work Order (DOC_CONFIG.workOrder). Ubah di sini bila ada perubahan nomor.
 */
export const KONTAK = {
  perusahaan: 'PT. Sabda Duta Paramitha',
  alamat: 'Jl. Gayung Kebonsari VII/2, Surabaya 60231',
  telepon: '031-8291426',
  /** Nomor WhatsApp dalam format internasional tanpa tanda + (dipakai wa.me). */
  whatsappIntl: '6281216477680',
  whatsappTampil: '0812-1647-7680',
  email: 'bagusindra733@gmail.com',
} as const;

export function linkWhatsApp(pesan: string): string {
  return `https://wa.me/${KONTAK.whatsappIntl}?text=${encodeURIComponent(pesan)}`;
}

export function linkTelepon(): string {
  return `tel:${KONTAK.telepon.replace(/[^0-9+]/g, '')}`;
}

export function linkEmail(subjek: string, isi: string): string {
  return `mailto:${KONTAK.email}?subject=${encodeURIComponent(subjek)}&body=${encodeURIComponent(isi)}`;
}
