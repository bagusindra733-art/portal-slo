/**
 * Fungsi murni untuk fitur Absensi (tanpa akses jaringan), supaya mudah diuji.
 * Aturan yang menentukan (terlambat, radius, jam server) dijalankan di database
 * (supabase/migrations/0006_absensi.sql); file ini hanya untuk tampilan & rekap.
 */

export const ZONA_DEFAULT = 'Asia/Makassar'; // WITA
export const JAM_MASUK_DEFAULT = '09:25';
export const JAM_PULANG_DEFAULT = '17:00';
export const RADIUS_DEFAULT_M = 100;

export interface AbsensiPengaturan {
  namaLokasi: string;
  lat: number | null;
  lng: number | null;
  radiusM: number;
  jamMasuk: string; // "HH:MM"
  jamPulang: string; // "HH:MM"
  zona: string;
  /** Hari kerja, ISO: 1 = Senin ... 7 = Minggu. */
  hariKerja: number[];
  /** true = absen masuk/pulang wajib disertai selfie. */
  selfieWajib: boolean;
}

export interface AbsensiRow {
  id: number;
  userId: string;
  tanggal: string; // YYYY-MM-DD
  masukAt: string | null;
  masukJarakM: number | null;
  terlambatMenit: number;
  pulangAt: string | null;
  pulangJarakM: number | null;
  pulangCepatMenit: number;
  /** Catatan otomatis bila pola GPS tidak wajar (kosong = normal). Bukan bukti kecurangan. */
  curiga: string;
  /** Path foto selfie di Storage (kosong = belum ada foto). */
  fotoMasuk: string;
  fotoPulang: string;
}

export interface PegawaiAbsensi {
  userId: string;
  nama: string;
  role: string;
  grup: string;
  /** false = dikecualikan dari absensi (tidak tampil di rekap, tidak bisa absen). */
  wajib: boolean;
  /** Tanggal akun dibuat (YYYY-MM-DD); hari sebelumnya tidak dihitung alpa. */
  dibuat: string;
}

export type JenisIzin = 'izin' | 'sakit' | 'cuti';
export const JENIS_IZIN: JenisIzin[] = ['izin', 'sakit', 'cuti'];
export const LABEL_IZIN: Record<JenisIzin, string> = { izin: 'Izin', sakit: 'Sakit', cuti: 'Cuti' };

export interface IzinRow {
  id: number;
  userId: string;
  tanggal: string;
  jenis: JenisIzin;
  keterangan: string;
}

export interface LiburRow {
  tanggal: string;
  keterangan: string;
}

export const HARI_KERJA_DEFAULT = [1, 2, 3, 4, 5];

export const PENGATURAN_AWAL: AbsensiPengaturan = {
  namaLokasi: 'Kantor',
  lat: null,
  lng: null,
  radiusM: RADIUS_DEFAULT_M,
  jamMasuk: JAM_MASUK_DEFAULT,
  jamPulang: JAM_PULANG_DEFAULT,
  zona: ZONA_DEFAULT,
  hariKerja: HARI_KERJA_DEFAULT,
  selfieWajib: false, // nilai sebenarnya dibaca dari server (kolom selfie_wajib, migrasi 0008)
};

/** Jarak dua titik (meter) dengan rumus haversine. */
export function jarakMeter(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

/** "09:25:00" -> "09:25" (nilai kolom time dari Postgres). */
export function potongJam(t: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : t;
}

/** Bagian tanggal & jam menurut zona kantor. */
function bagianZona(d: Date, zona: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}

/** Jam "HH:MM:SS" menurut zona kantor (untuk jam digital live). */
export function jamLive(d: Date, zona = ZONA_DEFAULT): string {
  const p = bagianZona(d, zona);
  return `${p.h}:${p.mi}:${p.s}`;
}

/** Zona waktu perangkat (mengikuti pengaturan HP/laptop; otomatis berganti bila pindah wilayah). */
export function zonaPerangkat(): string {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (z) {
      new Intl.DateTimeFormat('en-GB', { timeZone: z }).format(new Date()); // pastikan zona valid
      return z;
    }
  } catch {
    /* jatuh ke zona bawaan */
  }
  return ZONA_DEFAULT;
}

/** Selisih zona terhadap UTC, dalam menit (WIB = 420, WITA = 480, WIT = 540). */
export function offsetMenit(d: Date, zona: string): number {
  const p = bagianZona(d, zona);
  const sebagaiUtc = Date.UTC(Number(p.y), Number(p.mo) - 1, Number(p.d), Number(p.h), Number(p.mi), Number(p.s));
  const detik = Math.floor(d.getTime() / 1000) * 1000;
  return Math.round((sebagaiUtc - detik) / 60000);
}

/** Label zona: WIB (UTC+7), WITA (UTC+8), WIT (UTC+9); di luar itu ditulis UTC±jam. */
export function labelZona(d: Date, zona = ZONA_DEFAULT): string {
  const off = offsetMenit(d, zona);
  if (off === 420) return 'WIB';
  if (off === 480) return 'WITA';
  if (off === 540) return 'WIT';
  const tanda = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  const jam = Math.floor(abs / 60);
  const sisa = abs % 60;
  return `UTC${tanda}${jam}${sisa ? ':' + String(sisa).padStart(2, '0') : ''}`;
}

/** Geser \"HH:MM\" sebanyak `menit` (dibungkus 24 jam), mis. 09:25 + (-60) -> 08:25. */
export function geserJam(hhmm: string, menit: number): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  if (!m) return hhmm;
  const total = (((Number(m[1]) * 60 + Number(m[2]) + menit) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Tanggal "YYYY-MM-DD" menurut zona kantor. */
export function tanggalZona(d: Date, zona = ZONA_DEFAULT): string {
  const p = bagianZona(d, zona);
  return `${p.y}-${p.mo}-${p.d}`;
}

/** "HH:MM" dari timestamp ISO menurut zona kantor; "-" bila kosong. */
export function jamDari(iso: string | null | undefined, zona = ZONA_DEFAULT): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const p = bagianZona(d, zona);
  return `${p.h}:${p.mi}`;
}

/** Selisih menit "HH:MM" -> "HH:MM" (b - a), bisa negatif. */
export function selisihMenit(a: string, b: string): number {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  return toMin(b) - toMin(a);
}

/** Hitung mundur / selisih ke jam target untuk teks bantu di kartu. */
export function teksSelisih(menit: number): string {
  const m = Math.abs(Math.round(menit));
  if (m < 60) return `${m} menit`;
  const h = Math.floor(m / 60);
  const sisa = m % 60;
  return sisa === 0 ? `${h} jam` : `${h} jam ${sisa} menit`;
}

/** Format jarak: 85 -> "85 m", 1250 -> "1,25 km". */
export function teksJarak(m: number): string {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2).replace('.', ',')} km`;
}

export type StatusHariIni = 'belum' | 'bekerja' | 'selesai';

export function statusHariIni(row: AbsensiRow | null): StatusHariIni {
  if (!row || !row.masukAt) return 'belum';
  return row.pulangAt ? 'selesai' : 'bekerja';
}

/* ------------------------------ Rekap ------------------------------ */

export interface RekapPegawai {
  userId: string;
  nama: string;
  grup: string;
  hadir: number;
  tepatWaktu: number;
  terlambat: number;
  totalMenitTerlambat: number;
  pulangCepat: number;
  belumPulang: number;
  izin: number;
  sakit: number;
  cuti: number;
  /** Hari kerja yang sudah lewat tanpa absen dan tanpa izin/sakit/cuti. Hari ini tidak dihitung. */
  alpa: number;
  /** Jumlah hari yang absennya ditandai mencurigakan (perlu dicek Admin). */
  curiga: number;
}

/** Hari dalam seminggu ISO (1 = Senin ... 7 = Minggu) untuk tanggal "YYYY-MM-DD". */
export function hariIso(tanggal: string): number {
  const [y, m, d] = tanggal.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Minggu
  return w === 0 ? 7 : w;
}

/** "2026-12-01" -> "2026-12-02" (tanpa pengaruh zona waktu). */
export function tambahHari(tanggal: string, n: number): string {
  const [y, m, d] = tanggal.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Semua tanggal dari..sampai (inklusif). */
export function daftarTanggal(dari: string, sampai: string): string[] {
  const hasil: string[] = [];
  for (let t = dari; t <= sampai && hasil.length < 400; t = tambahHari(t, 1)) hasil.push(t);
  return hasil;
}

/** Hari kerja dalam rentang: sesuai hari kerja kantor dan bukan hari libur. */
export function hariKerjaDalam(dari: string, sampai: string, hariKerja: number[], libur: LiburRow[]): string[] {
  const liburSet = new Set(libur.map((l) => l.tanggal));
  return daftarTanggal(dari, sampai).filter((t) => hariKerja.includes(hariIso(t)) && !liburSet.has(t));
}

/** "2026-12" -> ["2026-12-01", "2026-12-31"]. */
export function rentangBulan(bulan: string): { dari: string; sampai: string } {
  const [y, m] = bulan.split('-').map(Number);
  const akhir = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { dari: `${y}-${mm}-01`, sampai: `${y}-${mm}-${String(akhir).padStart(2, '0')}` };
}

export interface RekapEkstra {
  dari: string;
  sampai: string;
  hariKerja: number[];
  libur: LiburRow[];
  izin: IzinRow[];
}

/**
 * Rekap per pegawai untuk sekumpulan baris absensi. Hanya pegawai wajib absen yang dihitung;
 * pegawai tanpa baris tetap muncul (hadir 0). Bila `ekstra` diberikan, ikut dihitung izin/sakit/cuti dan alpa.
 */
export function rekapPerPegawai(
  pegawai: PegawaiAbsensi[],
  rows: AbsensiRow[],
  hariIni?: string,
  ekstra?: RekapEkstra
): RekapPegawai[] {
  const peta = new Map<string, RekapPegawai>();
  for (const p of pegawai) {
    if (!p.wajib) continue;
    peta.set(p.userId, {
      userId: p.userId,
      nama: p.nama,
      grup: p.grup,
      hadir: 0,
      tepatWaktu: 0,
      terlambat: 0,
      totalMenitTerlambat: 0,
      pulangCepat: 0,
      belumPulang: 0,
      izin: 0,
      sakit: 0,
      cuti: 0,
      alpa: 0,
      curiga: 0,
    });
  }
  const hadirPada = new Map<string, Set<string>>(); // userId -> tanggal hadir
  for (const r of rows) {
    const x = peta.get(r.userId);
    if (!x || !r.masukAt) continue;
    x.hadir += 1;
    if (!hadirPada.has(r.userId)) hadirPada.set(r.userId, new Set());
    hadirPada.get(r.userId)!.add(r.tanggal);
    if (r.terlambatMenit > 0) {
      x.terlambat += 1;
      x.totalMenitTerlambat += r.terlambatMenit;
    } else {
      x.tepatWaktu += 1;
    }
    if (r.curiga) x.curiga += 1;
    if (r.pulangAt) {
      if (r.pulangCepatMenit > 0) x.pulangCepat += 1;
    } else if (!hariIni || r.tanggal < hariIni) {
      // lupa absen pulang (hari sebelumnya)
      x.belumPulang += 1;
    }
  }

  if (ekstra) {
    const kerja = hariKerjaDalam(ekstra.dari, ekstra.sampai, ekstra.hariKerja, ekstra.libur);
    const kerjaSet = new Set(kerja);
    const izinPada = new Map<string, Set<string>>();
    for (const z of ekstra.izin) {
      const x = peta.get(z.userId);
      if (!x || !kerjaSet.has(z.tanggal)) continue;
      x[z.jenis] += 1;
      if (!izinPada.has(z.userId)) izinPada.set(z.userId, new Set());
      izinPada.get(z.userId)!.add(z.tanggal);
    }
    for (const [id, x] of peta) {
      const p = pegawai.find((q) => q.userId === id);
      const mulai = p?.dibuat ?? '';
      for (const t of kerja) {
        if (hariIni && t >= hariIni) break; // hari ini & ke depan belum bisa alpa
        if (t < mulai) continue;
        if (hadirPada.get(id)?.has(t) || izinPada.get(id)?.has(t)) continue;
        x.alpa += 1;
      }
    }
  }
  return [...peta.values()].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

function sel(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV (pemisah titik koma agar terbuka benar di Excel berlokal Indonesia). */
export function buatCsvAbsensi(
  rows: AbsensiRow[],
  namaDari: (userId: string) => string,
  zona = ZONA_DEFAULT
): string {
  const kepala = ['Tanggal', 'Nama', 'Jam Masuk', 'Terlambat (menit)', 'Jarak Masuk (m)', 'Jam Pulang', 'Pulang Cepat (menit)', 'Jarak Pulang (m)', 'Catatan GPS'];
  const baris = [...rows]
    .sort((a, b) => (a.tanggal === b.tanggal ? namaDari(a.userId).localeCompare(namaDari(b.userId), 'id') : a.tanggal < b.tanggal ? -1 : 1))
    .map((r) =>
      [
        r.tanggal,
        namaDari(r.userId),
        jamDari(r.masukAt, zona),
        r.terlambatMenit,
        r.masukJarakM ?? '',
        jamDari(r.pulangAt, zona),
        r.pulangCepatMenit,
        r.pulangJarakM ?? '',
        r.curiga,
      ]
        .map(sel)
        .join(';')
    );
  return '\ufeff' + [kepala.join(';'), ...baris].join('\r\n');
}
