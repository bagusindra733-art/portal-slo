/**
 * Penomoran dokumen dari server (Supabase). Nomor urut diambil lewat fungsi database `ambil_nomor`
 * yang atomik, jadi dua orang yang menyimpan bersamaan tidak pernah mendapat nomor yang sama.
 *
 * Perilaku:
 *  - Supabase belum dikonfigurasi di build ini                          -> 'lokal' : pakai penghitungan lama di browser.
 *  - Fungsi belum dipasang di database (migrasi 0003 belum dijalankan) -> 'lokal' (portal tetap jalan).
 *  - Gagal karena sebab lain (internet putus, tidak berwenang)        -> 'gagal' : jangan simpan,
 *    karena menebak nomor di saat server tak terjangkau justru bisa menghasilkan nomor kembar.
 */
import { SUPABASE_CONFIGURED } from './backendConfig';
import { getSupabase } from './supabaseClient';

/** 'proyek' = nomor urut proyek (RFQ-yymm-NNN) yang juga jadi nomor urut ST/JSA/Surat Jalan; berlaku global, tahun = 0. */
export type JenisNomor = 'penawaran' | 'po' | 'proyek';

export type HasilNomor =
  | { status: 'server'; urut: number }
  | { status: 'lokal' }
  | { status: 'gagal'; pesan: string };

/** Kode PostgREST bila fungsi RPC tidak ditemukan (migrasi belum dijalankan). */
const FUNGSI_TIDAK_ADA = 'PGRST202';

export async function ambilNomorUrut(jenis: JenisNomor, tahun: number): Promise<HasilNomor> {
  if (!SUPABASE_CONFIGURED) return { status: 'lokal' };
  try {
    const { data, error } = await getSupabase().rpc('ambil_nomor', { p_jenis: jenis, p_tahun: tahun });
    if (error) {
      if (error.code === FUNGSI_TIDAK_ADA || error.code === '42883') return { status: 'lokal' };
      if (error.code === '42501') {
        return { status: 'gagal', pesan: 'Peran Anda tidak berwenang mengambil nomor dokumen.' };
      }
      return { status: 'gagal', pesan: 'Gagal mengambil nomor dari server. Periksa internet lalu coba lagi.' };
    }
    const urut = Number(data);
    if (!Number.isInteger(urut) || urut < 1) {
      return { status: 'gagal', pesan: 'Server mengembalikan nomor yang tidak valid.' };
    }
    return { status: 'server', urut };
  } catch {
    return { status: 'gagal', pesan: 'Gagal mengambil nomor dari server. Periksa internet lalu coba lagi.' };
  }
}

/**
 * Ambil nomor yang belum dipakai dokumen mana pun di `dipakai`. Bila nomor dari server kebetulan sudah
 * ada (mis. seseorang mengetik nomor lebih tinggi secara manual), ambil lagi — maksimal beberapa kali.
 * Mengembalikan teks nomor, atau null bila memakai penghitungan lokal, atau melempar Error bila gagal.
 */
export async function ambilNomorBebas(
  jenis: JenisNomor,
  tanggalIso: string,
  susun: (urut: number, tanggalIso: string) => string,
  tahunDari: (tanggalIso: string) => number,
  dipakai: (nomor: string) => boolean,
): Promise<string | null> {
  for (let i = 0; i < 10; i++) {
    const hasil = await ambilNomorUrut(jenis, tahunDari(tanggalIso));
    if (hasil.status === 'lokal') return null;
    if (hasil.status === 'gagal') throw new Error(hasil.pesan);
    const nomor = susun(hasil.urut, tanggalIso);
    if (!dipakai(nomor)) return nomor;
  }
  throw new Error('Tidak mendapat nomor yang bebas dari server. Coba lagi sebentar.');
}
