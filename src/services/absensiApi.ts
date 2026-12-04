/**
 * Akses server untuk Absensi. Hanya tersedia bila Supabase sudah dikonfigurasi (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY),
 * karena aturan "Admin saja yang boleh melihat rekap" dijaga oleh RLS di database
 * (lihat supabase/migrations/0006_absensi.sql), bukan oleh tampilan.
 */
import { SUPABASE_CONFIGURED } from './backendConfig';
import { getSupabase } from './supabaseClient';
import {
  HARI_KERJA_DEFAULT,
  PENGATURAN_AWAL,
  daftarTanggal,
  potongJam,
  type AbsensiPengaturan,
  type AbsensiRow,
  type IzinRow,
  type JenisIzin,
  type LiburRow,
  type PegawaiAbsensi,
} from '../utils/absensiUtils';

export const ABSENSI_TERSEDIA = SUPABASE_CONFIGURED;

const TIDAK_TERSEDIA = 'Absensi membutuhkan Supabase (isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY).';

interface PengaturanDb {
  nama_lokasi: string;
  lat: number | null;
  lng: number | null;
  radius_m: number;
  jam_masuk: string;
  jam_pulang: string;
  zona: string;
  hari_kerja?: number[] | null;
  selfie_wajib?: boolean | null;
}

interface AbsensiDb {
  id: number;
  user_id: string;
  tanggal: string;
  masuk_at: string | null;
  masuk_jarak_m: number | null;
  terlambat_menit: number;
  pulang_at: string | null;
  pulang_jarak_m: number | null;
  pulang_cepat_menit: number;
  curiga?: string | null;
  foto_masuk?: string | null;
  foto_pulang?: string | null;
}

const toPengaturan = (r: PengaturanDb): AbsensiPengaturan => ({
  namaLokasi: r.nama_lokasi,
  lat: r.lat,
  lng: r.lng,
  radiusM: r.radius_m,
  jamMasuk: potongJam(r.jam_masuk),
  jamPulang: potongJam(r.jam_pulang),
  zona: r.zona,
  hariKerja: r.hari_kerja && r.hari_kerja.length > 0 ? r.hari_kerja : HARI_KERJA_DEFAULT,
  selfieWajib: r.selfie_wajib === true,
});

const toRow = (r: AbsensiDb): AbsensiRow => ({
  id: r.id,
  userId: r.user_id,
  tanggal: r.tanggal,
  masukAt: r.masuk_at,
  masukJarakM: r.masuk_jarak_m,
  terlambatMenit: r.terlambat_menit ?? 0,
  pulangAt: r.pulang_at,
  pulangJarakM: r.pulang_jarak_m,
  pulangCepatMenit: r.pulang_cepat_menit ?? 0,
  curiga: r.curiga ?? '',
  fotoMasuk: r.foto_masuk ?? '',
  fotoPulang: r.foto_pulang ?? '',
});

const KOLOM_ABSENSI =
  'id,user_id,tanggal,masuk_at,masuk_jarak_m,terlambat_menit,pulang_at,pulang_jarak_m,pulang_cepat_menit,curiga,foto_masuk,foto_pulang';

/** Pesan galat yang ramah; pesan dari fungsi database (aturan absen) ditampilkan apa adanya. */
function galat(e: { message?: string; code?: string } | null, cadangan: string): Error {
  if (!e) return new Error(cadangan);
  if (e.code === 'P0001' || e.code === '42501' || e.code === '22023') return new Error(e.message || cadangan);
  if (e.code === '42P01' || e.code === '42703' || e.code === 'PGRST202' || e.code === 'PGRST204' || e.code === 'PGRST205') {
    return new Error('Tabel absensi belum dibuat. Jalankan supabase/migrations/0006_absensi.sql, 0007_absensi_izin_libur.sql, dan 0008_absensi_selfie.sql.');
  }
  return new Error(cadangan);
}

export async function getPengaturanAbsensi(): Promise<AbsensiPengaturan> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase().from('absensi_pengaturan').select('*').eq('id', 1).maybeSingle();
  if (error) throw galat(error, 'Gagal memuat pengaturan absensi.');
  return data ? toPengaturan(data as PengaturanDb) : PENGATURAN_AWAL;
}

/** Hanya Admin (RLS menolak peran lain). */
export async function simpanPengaturanAbsensi(p: AbsensiPengaturan): Promise<void> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase()
    .from('absensi_pengaturan')
    .update({
      nama_lokasi: p.namaLokasi.trim() || 'Kantor',
      lat: p.lat,
      lng: p.lng,
      radius_m: Math.round(p.radiusM),
      jam_masuk: p.jamMasuk,
      jam_pulang: p.jamPulang,
      hari_kerja: p.hariKerja,
      selfie_wajib: p.selfieWajib,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
    .select('id');
  if (error) throw galat(error, 'Gagal menyimpan pengaturan.');
  if (!data || data.length === 0) throw new Error('Pengaturan tidak tersimpan. Hanya Admin yang boleh mengubahnya.');
}

/** Baris absensi milik sendiri hari ini (null bila belum absen). */
export async function getAbsensiSaya(tanggal: string): Promise<AbsensiRow | null> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error('Sesi berakhir. Silakan login ulang.');
  const { data, error } = await sb
    .from('absensi')
    .select(KOLOM_ABSENSI)
    .eq('user_id', u.user.id)
    .eq('tanggal', tanggal)
    .maybeSingle();
  if (error) throw galat(error, 'Gagal memuat absensi hari ini.');
  return data ? toRow(data as AbsensiDb) : null;
}

export async function absenMasuk(lat: number, lng: number, akurasi: number): Promise<AbsensiRow> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase().rpc('absen_masuk', {
    p_lat: lat,
    p_lng: lng,
    p_akurasi: Math.round(akurasi),
  });
  if (error) throw galat(error, 'Absen masuk gagal. Coba lagi.');
  return toRow(data as AbsensiDb);
}

export async function absenPulang(lat: number, lng: number, akurasi: number): Promise<AbsensiRow> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase().rpc('absen_pulang', {
    p_lat: lat,
    p_lng: lng,
    p_akurasi: Math.round(akurasi),
  });
  if (error) throw galat(error, 'Absen pulang gagal. Coba lagi.');
  return toRow(data as AbsensiDb);
}

const BUCKET_FOTO = 'absensi-foto';

/** Unggah selfie ke bucket privat (folder = id akun). Mengembalikan path untuk dicatat lewat catatFotoAbsen. */
export async function unggahFotoAbsen(jenis: 'masuk' | 'pulang', tanggal: string, foto: Blob): Promise<string> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error('Sesi berakhir. Silakan login ulang.');
  const path = `${u.user.id}/${tanggal}-${jenis}-${Date.now()}.jpg`;
  const { error } = await sb.storage.from(BUCKET_FOTO).upload(path, foto, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error('Foto gagal diunggah. Periksa internet lalu coba lagi.');
  return path;
}

/** Kaitkan foto yang sudah terunggah ke absen hari ini. */
export async function catatFotoAbsen(jenis: 'masuk' | 'pulang', path: string): Promise<AbsensiRow> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase().rpc('absen_set_foto', { p_jenis: jenis, p_path: path });
  if (error) throw galat(error, 'Foto gagal dicatat. Coba lagi.');
  return toRow(data as AbsensiDb);
}

/** URL sementara (5 menit) untuk menampilkan foto. Hanya pemilik foto dan Admin yang lolos RLS. */
export async function urlFotoAbsen(path: string): Promise<string> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { data, error } = await getSupabase().storage.from(BUCKET_FOTO).createSignedUrl(path, 300);
  if (error || !data?.signedUrl) throw new Error('Foto tidak dapat dimuat.');
  return data.signedUrl;
}

export interface RekapData {
  pegawai: PegawaiAbsensi[];
  rows: AbsensiRow[];
  libur: LiburRow[];
  izin: IzinRow[];
}

interface IzinDb {
  id: number;
  user_id: string;
  tanggal: string;
  jenis: JenisIzin;
  keterangan: string;
}

const toIzin = (r: IzinDb): IzinRow => ({ id: r.id, userId: r.user_id, tanggal: r.tanggal, jenis: r.jenis, keterangan: r.keterangan ?? '' });

/** Rekap semua pegawai pada rentang tanggal. Hanya Admin: RLS membatasi baris, fungsi pegawai menolak peran lain. */
export async function getRekapAbsensi(dari: string, sampai: string): Promise<RekapData> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const sb = getSupabase();
  const [pg, ab, lb, iz] = await Promise.all([
    sb.rpc('absensi_pegawai'),
    sb.from('absensi').select(KOLOM_ABSENSI).gte('tanggal', dari).lte('tanggal', sampai).order('tanggal', { ascending: false }).limit(5000),
    sb.from('absensi_libur').select('tanggal,keterangan').gte('tanggal', dari).lte('tanggal', sampai).order('tanggal'),
    sb.from('absensi_izin').select('id,user_id,tanggal,jenis,keterangan').gte('tanggal', dari).lte('tanggal', sampai).order('tanggal', { ascending: false }).limit(5000),
  ]);
  if (pg.error) throw galat(pg.error, 'Gagal memuat daftar pegawai.');
  if (ab.error) throw galat(ab.error, 'Gagal memuat rekap absensi.');
  if (lb.error) throw galat(lb.error, 'Gagal memuat hari libur.');
  if (iz.error) throw galat(iz.error, 'Gagal memuat izin/sakit/cuti.');
  const pegawai = ((pg.data ?? []) as { user_id: string; nama: string; role: string; grp: string; wajib: boolean; dibuat: string }[]).map((p) => ({
    userId: p.user_id,
    nama: p.nama,
    role: p.role,
    grup: p.grp,
    wajib: p.wajib !== false,
    dibuat: p.dibuat ?? '',
  }));
  return {
    pegawai,
    rows: ((ab.data ?? []) as AbsensiDb[]).map(toRow),
    libur: (lb.data ?? []) as LiburRow[],
    izin: ((iz.data ?? []) as IzinDb[]).map(toIzin),
  };
}

/** Info untuk kartu absensi: hari ini libur? saya izin/sakit/cuti? Gagal membaca -> kosong (kartu tetap jalan). */
export async function getInfoHariIni(tanggal: string): Promise<{ libur: string | null; izin: { jenis: JenisIzin; keterangan: string } | null }> {
  if (!ABSENSI_TERSEDIA) return { libur: null, izin: null };
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  const [lb, iz] = await Promise.all([
    sb.from('absensi_libur').select('keterangan').eq('tanggal', tanggal).maybeSingle(),
    u.user
      ? sb.from('absensi_izin').select('jenis,keterangan').eq('user_id', u.user.id).eq('tanggal', tanggal).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const libur = !lb.error && lb.data ? String((lb.data as { keterangan: string }).keterangan) : null;
  const izin = !iz.error && iz.data ? (iz.data as { jenis: JenisIzin; keterangan: string }) : null;
  return { libur, izin };
}

/** Admin: catat izin/sakit/cuti untuk satu pegawai pada rentang tanggal (maks 62 hari). Mengganti catatan hari yang sama. */
export async function tambahIzin(userId: string, dari: string, sampai: string, jenis: JenisIzin, keterangan: string): Promise<number> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  if (sampai < dari) throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.');
  const hari = daftarTanggal(dari, sampai);
  if (hari.length > 62) throw new Error('Rentang terlalu panjang (maksimal 62 hari sekali input).');
  const rowsBaru = hari.map((tanggal) => ({ user_id: userId, tanggal, jenis, keterangan: keterangan.trim().slice(0, 200) }));
  const { error } = await getSupabase().from('absensi_izin').upsert(rowsBaru, { onConflict: 'user_id,tanggal' });
  if (error) throw galat(error, 'Gagal menyimpan izin/sakit/cuti. Hanya Admin yang boleh.');
  return hari.length;
}

export async function hapusIzin(id: number): Promise<void> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { error } = await getSupabase().from('absensi_izin').delete().eq('id', id);
  if (error) throw galat(error, 'Gagal menghapus catatan.');
}

/** Admin: tambah / ubah hari libur. */
export async function simpanLibur(tanggal: string, keterangan: string): Promise<void> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { error } = await getSupabase().from('absensi_libur').upsert({ tanggal, keterangan: keterangan.trim().slice(0, 100) }, { onConflict: 'tanggal' });
  if (error) throw galat(error, 'Gagal menyimpan hari libur. Hanya Admin yang boleh.');
}

export async function hapusLibur(tanggal: string): Promise<void> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { error } = await getSupabase().from('absensi_libur').delete().eq('tanggal', tanggal);
  if (error) throw galat(error, 'Gagal menghapus hari libur.');
}

/** Apakah akun yang login wajib absen? Gagal membaca -> dianggap wajib (aman: kartu tetap tampil). */
export async function getWajibAbsenSaya(): Promise<boolean> {
  if (!ABSENSI_TERSEDIA) return true;
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return true;
  const { data, error } = await sb.from('profiles').select('wajib_absen').eq('id', u.user.id).maybeSingle();
  if (error || !data) return true; // kolom belum ada (migrasi belum dijalankan) atau galat lain
  return (data as { wajib_absen?: boolean }).wajib_absen !== false;
}

/** Hanya Admin: tandai akun wajib / tidak wajib absen. */
export async function setWajibAbsen(userId: string, wajib: boolean): Promise<void> {
  if (!ABSENSI_TERSEDIA) throw new Error(TIDAK_TERSEDIA);
  const { error } = await getSupabase().rpc('absensi_set_wajib', { p_user: userId, p_wajib: wajib });
  if (error) throw galat(error, 'Gagal mengubah status wajib absen.');
}
