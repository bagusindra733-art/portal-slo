import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, LogIn, LogOut, MapPin, Navigation } from 'lucide-react';
import {
  ABSENSI_TERSEDIA,
  absenMasuk,
  absenPulang,
  getAbsensiSaya,
  getInfoHariIni,
  getPengaturanAbsensi,
  getWajibAbsenSaya,
  unggahFotoAbsen,
} from '../services/absensiApi';
import {
  LABEL_IZIN,
  PENGATURAN_AWAL,
  jamDari,
  jamLive,
  geserJam,
  jarakMeter,
  labelZona,
  offsetMenit,
  selisihMenit,
  statusHariIni,
  tanggalZona,
  teksJarak,
  teksSelisih,
  zonaPerangkat,
  type AbsensiPengaturan,
  type AbsensiRow,
  type JenisIzin,
} from '../utils/absensiUtils';
import { SelfieModal } from './SelfieModal';
import { useBackOverlay } from '../utils/backNavigation';

interface Props {
  onToast?: (msg: string) => void;
}

interface Posisi {
  lat: number;
  lng: number;
  akurasi: number;
}

/** GPS lewat plugin native (hanya di APK). Mengembalikan null bila plugin tidak ada di APK ini. */
async function ambilPosisiNative(): Promise<Posisi | null> {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('Geolocation')) return null;
    const { Geolocation } = await import('@capacitor/geolocation');
    let izin = await Geolocation.checkPermissions();
    if (izin.location !== 'granted') izin = await Geolocation.requestPermissions({ permissions: ['location'] });
    if (izin.location !== 'granted' && izin.coarseLocation !== 'granted') {
      throw new Error('Izin lokasi ditolak. Aktifkan izin Lokasi untuk Portal SLO di pengaturan HP, lalu coba lagi.');
    }
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
    return { lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/izin lokasi ditolak/i.test(msg)) throw e;
    if (/not implemented|unimplemented|not available/i.test(msg)) return null;
    if (/timeout/i.test(msg)) throw new Error('Lokasi belum didapat. Pindah ke area terbuka atau dekat jendela, lalu coba lagi.');
    if (/disabled|location services/i.test(msg)) throw new Error('GPS HP sedang mati. Nyalakan Lokasi dari panel notifikasi, lalu coba lagi.');
    throw new Error('Lokasi tidak tersedia (' + msg + ').');
  }
}

/** Ambil posisi GPS sekali. Di APK dipakai plugin native; di browser memakai navigator.geolocation. */
async function ambilPosisi(): Promise<Posisi> {
  const native = await ambilPosisiNative();
  if (native) return native;
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Perangkat ini tidak mendukung lokasi (GPS).'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy }),
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          reject(new Error('Izin lokasi ditolak. Aktifkan izin lokasi untuk portal ini di pengaturan browser/HP, lalu coba lagi.'));
        } else if (e.code === e.TIMEOUT) {
          reject(new Error('Lokasi belum didapat. Pindah ke area terbuka atau dekat jendela, lalu coba lagi.'));
        } else {
          reject(new Error('Lokasi tidak tersedia. Pastikan GPS aktif.'));
        }
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  });
}

/** Kartu absensi di Overview: jam live, status hari ini, tombol Absen Masuk / Pulang. */
export function AbsensiCard({ onToast }: Props) {
  const [now, setNow] = useState(() => new Date());
  const [set, setSet] = useState<AbsensiPengaturan>(PENGATURAN_AWAL);
  const [row, setRow] = useState<AbsensiRow | null>(null);
  const [loading, setLoading] = useState(ABSENSI_TERSEDIA);
  const [wajib, setWajib] = useState(true);
  const [info, setInfo] = useState<{ libur: string | null; izin: { jenis: JenisIzin; keterangan: string } | null }>({ libur: null, izin: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lokasi, setLokasi] = useState<{ jarak: number; akurasi: number } | null>(null);
  const [selfie, setSelfie] = useState<'masuk' | 'pulang' | null>(null);
  const [fotoTertunda, setFotoTertunda] = useState<{ jenis: 'masuk' | 'pulang'; blob: Blob } | null>(null);

  useBackOverlay(Boolean(selfie), () => setSelfie(null));
  const tanggalMuat = useRef<string>('');

  // Jam digital: tiap detik.
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const tanggal = tanggalZona(now, set.zona);

  const muat = useCallback(async (tgl: string) => {
    if (!ABSENSI_TERSEDIA) return;
    setError(null);
    try {
      const [p, r, w, inf] = await Promise.all([getPengaturanAbsensi(), getAbsensiSaya(tgl), getWajibAbsenSaya(), getInfoHariIni(tgl)]);
      setWajib(w);
      setInfo(inf);
      setSet(p);
      setRow(r);
      tanggalMuat.current = tgl;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat absensi.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Muat saat pertama tampil dan setiap pergantian tanggal (lewat tengah malam).
  useEffect(() => {
    if (tanggalMuat.current !== tanggal) {
      if (tanggalMuat.current !== '') setRow(null);
      void muat(tanggal);
    }
  }, [tanggal, muat]);

  const status = statusHariIni(row);
  // Perhitungan terlambat/lagi tetap memakai zona kantor; tampilan mengikuti zona perangkat (WIB/WITA/WIT).
  const jamKantor = jamLive(now, set.zona);
  const jamMenit = jamKantor.slice(0, 5);
  const zonaTampil = zonaPerangkat();
  const jam = jamLive(now, zonaTampil);
  const labelTampil = labelZona(now, zonaTampil);
  const labelKantor = labelZona(now, set.zona);
  const geser = offsetMenit(now, zonaTampil) - offsetMenit(now, set.zona);
  const masukTampil = geserJam(set.jamMasuk, geser);
  const pulangTampil = geserJam(set.jamPulang, geser);
  const kantorBelumDiatur = set.lat === null || set.lng === null;

  /** Urutan: baca GPS -> unggah selfie -> absen (server memeriksa foto). Tanpa foto yang sah, absen ditolak. */
  const proses = async (jenis: 'masuk' | 'pulang', foto: Blob | null) => {
    setBusy(true);
    setError(null);
    try {
      const pos = await ambilPosisi();
      if (!kantorBelumDiatur) {
        setLokasi({ jarak: jarakMeter(pos.lat, pos.lng, set.lat as number, set.lng as number), akurasi: pos.akurasi });
      }
      let path: string | null = null;
      if (foto) {
        try {
          path = await unggahFotoAbsen(jenis, tanggal, foto);
        } catch (e) {
          setFotoTertunda({ jenis, blob: foto }); // foto disimpan sementara agar tidak perlu selfie ulang
          throw e;
        }
      }
      setFotoTertunda(null);
      const hasil = jenis === 'masuk' ? await absenMasuk(pos.lat, pos.lng, pos.akurasi, path) : await absenPulang(pos.lat, pos.lng, pos.akurasi, path);
      setRow(hasil);
      onToast?.(jenis === 'masuk' ? 'Absen masuk tercatat.' : 'Absen pulang tercatat. Terima kasih atas kerja kerasnya.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Absen gagal. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  // Selfie diambil dulu (bila diwajibkan), baru lokasi dibaca dan absen dicatat.
  const catat = (jenis: 'masuk' | 'pulang') => {
    if (set.selfieWajib) setSelfie(jenis);
    else void proses(jenis, null);
  };

  const cekJarak = async () => {
    if (kantorBelumDiatur) return;
    setBusy(true);
    setError(null);
    try {
      const pos = await ambilPosisi();
      setLokasi({ jarak: jarakMeter(pos.lat, pos.lng, set.lat as number, set.lng as number), akurasi: pos.akurasi });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membaca lokasi.');
    } finally {
      setBusy(false);
    }
  };

  const diLuarRadius = lokasi !== null && lokasi.jarak > set.radiusM;

  // Teks bantu di bawah jam.
  let bantu = '';
  if (status === 'belum') {
    const sel = selisihMenit(jamMenit, set.jamMasuk);
    bantu = sel >= 0 ? `Jam masuk ${masukTampil} ${labelTampil} · ${sel === 0 ? 'tepat sekarang' : `${teksSelisih(sel)} lagi`}` : `Lewat jam masuk ${teksSelisih(-sel)} · akan tercatat terlambat`;
  } else if (status === 'bekerja') {
    const sel = selisihMenit(jamMenit, set.jamPulang);
    bantu = sel > 0 ? `Jam pulang ${pulangTampil} ${labelTampil} · ${teksSelisih(sel)} lagi` : `Sudah lewat jam pulang ${pulangTampil} ${labelTampil}`;
  } else {
    bantu = 'Absensi hari ini lengkap';
  }

  // Akun yang dikecualikan (mis. Direktur) tidak melihat kartu absensi sama sekali.
  if (ABSENSI_TERSEDIA && !loading && !wajib) return null;

  return (
    <section
      aria-label="Absensi kerja"
      className="order-[-2] relative overflow-hidden rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,30,61,0.05),0_12px_28px_-14px_rgba(15,30,61,0.18)]"
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#0F1E3D] to-[#172F63]" />

      <div className="relative flex flex-col lg:flex-row lg:items-stretch gap-5 p-5 pl-6 sm:p-6 sm:pl-8">
        {/* Jam live */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1E3D] px-2.5 py-1 text-xs font-bold text-yellow-300">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Absensi Kerja
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              Masuk {masukTampil} · Pulang {pulangTampil} {labelTampil}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              <MapPin className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              Radius {set.radiusM} m
            </span>
          </div>

          {(info.libur || info.izin) && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-800">
              {info.libur ? `Hari libur: ${info.libur}` : `Hari ini tercatat ${LABEL_IZIN[info.izin!.jenis].toLowerCase()}${info.izin!.keterangan ? ` (${info.izin!.keterangan})` : ''}`}
              <span className="font-normal text-sky-700">· tetap bisa absen bila Anda bekerja</span>
            </p>
          )}

          <p
            className="mt-3 font-display font-extrabold tabular-nums tracking-tight text-[#0F1E3D] text-4xl sm:text-5xl leading-none"
            aria-live="off"
            title={`Jam mengikuti zona perangkat Anda (${labelTampil}). Jam kerja kantor mengikuti ${labelKantor}.`}
          >
            {jam}
            <span className="ml-2 align-top text-xs font-bold text-slate-400">{labelTampil}</span>
          </p>
          <p className="mt-2 text-sm text-slate-500">{bantu}</p>

          {/* Status hari ini */}
          <div className="mt-4 grid grid-cols-2 gap-3 max-w-md">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Masuk</p>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#0F1E3D]">{jamDari(row?.masukAt, zonaTampil)}</p>
              {row?.masukAt && (
                <p className={`text-[11px] font-semibold ${row.terlambatMenit > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {row.terlambatMenit > 0 ? `Terlambat ${teksSelisih(row.terlambatMenit)}` : 'Tepat waktu'}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Pulang</p>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#0F1E3D]">{jamDari(row?.pulangAt, zonaTampil)}</p>
              {row?.pulangAt && (
                <p className={`text-[11px] font-semibold ${row.pulangCepatMenit > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {row.pulangCepatMenit > 0 ? `Lebih awal ${teksSelisih(row.pulangCepatMenit)}` : 'Sesuai jam'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Aksi */}
        <div className="lg:w-72 shrink-0 flex flex-col justify-center gap-2.5">
          {!ABSENSI_TERSEDIA ? (
            <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 leading-relaxed">
              Absensi memakai database Supabase. Aktifkan <b>VITE_AUTH_BACKEND=supabase</b> dan jalankan migrasi <b>0006_absensi.sql</b>.
            </p>
          ) : loading ? (
            <div className="flex items-center justify-center gap-2 text-sm text-slate-500 py-4">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat absensi…
            </div>
          ) : (
            <>
              {status === 'belum' && (
                <button
                  type="button"
                  onClick={() => catat('masuk')}
                  disabled={busy || kantorBelumDiatur}
                  className="sentuh-kecil inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-[#0F1E3D] text-yellow-300 font-bold text-sm shadow-md hover:bg-[#172F63] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LogIn className="w-4 h-4" aria-hidden="true" />}
                  {busy ? 'Membaca lokasi…' : 'Absen Masuk'}
                </button>
              )}
              {status === 'bekerja' && (
                <button
                  type="button"
                  onClick={() => catat('pulang')}
                  disabled={busy || kantorBelumDiatur}
                  className="sentuh-kecil inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-yellow-400 text-[#0F1E3D] font-bold text-sm shadow-md hover:bg-yellow-300 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LogOut className="w-4 h-4" aria-hidden="true" />}
                  {busy ? 'Membaca lokasi…' : 'Absen Pulang'}
                </button>
              )}
              {status === 'selesai' && (
                <div className="inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Absensi hari ini selesai
                </div>
              )}

              {status !== 'selesai' && !kantorBelumDiatur && (
                <button
                  type="button"
                  onClick={() => void cekJarak()}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" aria-hidden="true" /> Cek jarak saya ke kantor
                </button>
              )}

              {lokasi && status !== 'selesai' && (
                <p className={`text-center text-xs font-semibold ${diLuarRadius ? 'text-red-600' : 'text-emerald-600'}`}>
                  {diLuarRadius
                    ? `Di luar radius: ${teksJarak(lokasi.jarak)} dari kantor (maks ${set.radiusM} m)`
                    : `Di dalam radius: ${teksJarak(lokasi.jarak)} dari kantor`}
                  <span className="block font-normal text-slate-400">akurasi GPS ±{Math.round(lokasi.akurasi)} m</span>
                </p>
              )}

              {kantorBelumDiatur && (
                <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
                  Lokasi kantor belum diatur. Minta Admin mengaturnya di menu <b>Rekap Absensi</b>.
                </p>
              )}
            </>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-px" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          {fotoTertunda && !busy && (
            <button
              type="button"
              onClick={() => void proses(fotoTertunda.jenis, fotoTertunda.blob)}
              className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
            >
              Kirim ulang (foto sudah diambil)
            </button>
          )}
        </div>
      </div>

      {selfie && (
        <SelfieModal
          jenis={selfie}
          onClose={() => setSelfie(null)}
          onSelesai={(foto) => {
            const jenis = selfie;
            setSelfie(null);
            void proses(jenis, foto);
          }}
        />
      )}
    </section>
  );
}
