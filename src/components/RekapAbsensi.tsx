import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarCheck, Download, ExternalLink, Loader2, LocateFixed, Plus, RefreshCw, Save, Search, Trash2 } from 'lucide-react';
import {
  ABSENSI_TERSEDIA,
  getPengaturanAbsensi,
  getRekapAbsensi,
  hapusIzin,
  hapusLibur,
  setWajibAbsen,
  simpanLibur,
  simpanPengaturanAbsensi,
  tambahIzin,
} from '../services/absensiApi';
import { isNativeApp, saveBlobNative } from '../utils/nativeFile';
import { FotoAbsenLink } from './FotoAbsenLink';
import {
  JENIS_IZIN,
  LABEL_IZIN,
  PENGATURAN_AWAL,
  buatCsvAbsensi,
  jamDari,
  rekapPerPegawai,
  rentangBulan,
  tanggalZona,
  teksSelisih,
  type AbsensiPengaturan,
  type AbsensiRow,
  type IzinRow,
  type JenisIzin,
  type LiburRow,
  type PegawaiAbsensi,
} from '../utils/absensiUtils';

interface Props {
  onToast: (msg: string) => void;
}

const CARD = 'rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs';
const H3 = 'font-display text-sm font-bold text-slate-900';
const INPUT =
  'w-full h-9 rounded-lg border border-slate-200 bg-slate-50/80 px-3 text-xs text-slate-800 focus:bg-white focus:border-blue-500 outline-none';
const LABEL = 'block text-[11px] font-semibold text-slate-600 mb-1';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const NAMA_HARI_PENDEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']; // indeks 0 = ISO 1

function tanggalId(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const hari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${hari}, ${d} ${NAMA_BULAN[m - 1].slice(0, 3)} ${y}`;
}

function Stat({ label, nilai, warna }: { label: string; nilai: number | string; warna: string }) {
  return (
    <div className={CARD}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 font-display text-3xl font-extrabold tabular-nums ${warna}`}>{nilai}</p>
    </div>
  );
}

/** Rekap absensi seluruh pegawai + pengaturan lokasi/jam. Hanya Admin (dijaga juga oleh RLS di database). */
export function RekapAbsensi({ onToast }: Props) {
  const [set, setSet] = useState<AbsensiPengaturan>(PENGATURAN_AWAL);
  const [draft, setDraft] = useState<{ lat: string; lng: string; radius: string; nama: string; masuk: string; pulang: string; hari: number[]; selfie: boolean }>({
    lat: '',
    lng: '',
    radius: String(PENGATURAN_AWAL.radiusM),
    nama: PENGATURAN_AWAL.namaLokasi,
    masuk: PENGATURAN_AWAL.jamMasuk,
    pulang: PENGATURAN_AWAL.jamPulang,
    hari: PENGATURAN_AWAL.hariKerja,
    selfie: PENGATURAN_AWAL.selfieWajib,
  });
  const hariIni = tanggalZona(new Date(), set.zona);
  const [bulan, setBulan] = useState(() => hariIni.slice(0, 7));
  const [pegawai, setPegawai] = useState<PegawaiAbsensi[]>([]);
  const [rows, setRows] = useState<AbsensiRow[]>([]);
  const [libur, setLibur] = useState<LiburRow[]>([]);
  const [izin, setIzin] = useState<IzinRow[]>([]);
  const [formIzin, setFormIzin] = useState<{ userId: string; jenis: JenisIzin; dari: string; sampai: string; ket: string }>({ userId: '', jenis: 'sakit', dari: '', sampai: '', ket: '' });
  const [formLibur, setFormLibur] = useState<{ tanggal: string; ket: string }>({ tanggal: '', ket: '' });
  const [kerja, setKerja] = useState(false);
  const [loading, setLoading] = useState(ABSENSI_TERSEDIA);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [simpan, setSimpan] = useState(false);
  const [lokasiBusy, setLokasiBusy] = useState(false);

  const isiDraft = (p: AbsensiPengaturan) =>
    setDraft({
      lat: p.lat === null ? '' : String(p.lat),
      lng: p.lng === null ? '' : String(p.lng),
      radius: String(p.radiusM),
      nama: p.namaLokasi,
      masuk: p.jamMasuk,
      pulang: p.jamPulang,
      hari: p.hariKerja,
      selfie: p.selfieWajib,
    });

  const muat = useCallback(async (b: string) => {
    if (!ABSENSI_TERSEDIA) return;
    setLoading(true);
    setError(null);
    try {
      const { dari, sampai } = rentangBulan(b);
      const [p, rekap] = await Promise.all([getPengaturanAbsensi(), getRekapAbsensi(dari, sampai)]);
      setSet(p);
      setPegawai(rekap.pegawai);
      setRows(rekap.rows);
      setLibur(rekap.libur);
      setIzin(rekap.izin);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat rekap absensi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void muat(bulan);
  }, [bulan, muat]);

  // Isi formulir pengaturan sekali, saat pengaturan pertama kali dimuat (jangan menimpa ketikan saat ganti bulan).
  const [draftSiap, setDraftSiap] = useState(false);
  useEffect(() => {
    if (!loading && !draftSiap) {
      isiDraft(set);
      setDraftSiap(true);
    }
  }, [loading, draftSiap, set]);

  const nama = useMemo(() => new Map(pegawai.map((p) => [p.userId, p.nama])), [pegawai]);
  const wajibList = useMemo(() => pegawai.filter((p) => p.wajib), [pegawai]);
  const idWajib = useMemo(() => new Set(wajibList.map((p) => p.userId)), [wajibList]);
  const [ubahWajib, setUbahWajib] = useState<string | null>(null);
  const rentang = useMemo(() => rentangBulan(bulan), [bulan]);
  const rekap = useMemo(
    () => rekapPerPegawai(pegawai, rows, hariIni, { dari: rentang.dari, sampai: rentang.sampai, hariKerja: set.hariKerja, libur, izin }),
    [pegawai, rows, hariIni, rentang, set.hariKerja, libur, izin]
  );
  const jumlahCuriga = useMemo(() => rows.filter((r) => r.curiga && idWajib.has(r.userId)).length, [rows, idWajib]);

  const barisRekap = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rekap.filter((r) => r.nama.toLowerCase().includes(q)) : rekap;
  }, [rekap, query]);
  const barisLog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => idWajib.has(r.userId))
      .filter((r) => !q || (nama.get(r.userId) ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.tanggal === b.tanggal ? (nama.get(a.userId) ?? '').localeCompare(nama.get(b.userId) ?? '', 'id') : a.tanggal < b.tanggal ? 1 : -1));
  }, [rows, nama, query, idWajib]);

  const bulanIni = bulan === hariIni.slice(0, 7);
  const hadirHariIni = rows.filter((r) => r.tanggal === hariIni && r.masukAt && idWajib.has(r.userId));
  const terlambatHariIni = hadirHariIni.filter((r) => r.terlambatMenit > 0).length;
  const belumHariIni = Math.max(0, wajibList.length - hadirHariIni.length);

  const pakaiLokasiSaya = () => {
    if (!('geolocation' in navigator)) {
      onToast('Perangkat ini tidak mendukung lokasi.');
      return;
    }
    setLokasiBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setDraft((d) => ({ ...d, lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) }));
        setLokasiBusy(false);
        onToast(`Lokasi diambil (akurasi ±${Math.round(p.coords.accuracy)} m). Klik Simpan untuk menerapkan.`);
      },
      () => {
        setLokasiBusy(false);
        onToast('Lokasi gagal dibaca. Izinkan akses lokasi lalu coba lagi.');
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  };

  const simpanPengaturan = async () => {
    const lat = draft.lat.trim() === '' ? null : Number(draft.lat.replace(',', '.'));
    const lng = draft.lng.trim() === '' ? null : Number(draft.lng.replace(',', '.'));
    const radius = Number(draft.radius);
    if ((lat === null) !== (lng === null)) return onToast('Isi latitude dan longitude sekaligus.');
    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) return onToast('Latitude harus antara -90 dan 90.');
    if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) return onToast('Longitude harus antara -180 dan 180.');
    if (!Number.isFinite(radius) || radius < 10 || radius > 5000) return onToast('Radius harus antara 10 dan 5000 meter.');
    if (!/^\d{2}:\d{2}$/.test(draft.masuk) || !/^\d{2}:\d{2}$/.test(draft.pulang)) return onToast('Jam kerja tidak valid.');
    if (draft.hari.length === 0) return onToast('Pilih minimal satu hari kerja.');
    setSimpan(true);
    try {
      const baru: AbsensiPengaturan = { ...set, namaLokasi: draft.nama, lat, lng, radiusM: radius, jamMasuk: draft.masuk, jamPulang: draft.pulang, hariKerja: [...draft.hari].sort(), selfieWajib: draft.selfie };
      await simpanPengaturanAbsensi(baru);
      setSet(baru);
      onToast('Pengaturan absensi disimpan.');
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSimpan(false);
    }
  };

  const gantiWajib = async (p: PegawaiAbsensi) => {
    setUbahWajib(p.userId);
    try {
      await setWajibAbsen(p.userId, !p.wajib);
      setPegawai((list) => list.map((x) => (x.userId === p.userId ? { ...x, wajib: !p.wajib } : x)));
      onToast(p.wajib ? `${p.nama} dikecualikan dari absensi.` : `${p.nama} kembali wajib absen.`);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal mengubah status wajib absen.');
    } finally {
      setUbahWajib(null);
    }
  };

  const simpanIzin = async () => {
    const { userId, jenis, dari, sampai, ket } = formIzin;
    if (!userId) return onToast('Pilih pegawai.');
    if (!dari) return onToast('Isi tanggal mulai.');
    setKerja(true);
    try {
      const n = await tambahIzin(userId, dari, sampai || dari, jenis, ket);
      onToast(`${LABEL_IZIN[jenis]} dicatat untuk ${n} hari.`);
      setFormIzin((f) => ({ ...f, dari: '', sampai: '', ket: '' }));
      await muat(bulan);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setKerja(false);
    }
  };

  const hapusSatuIzin = async (id: number) => {
    setKerja(true);
    try {
      await hapusIzin(id);
      setIzin((l) => l.filter((x) => x.id !== id));
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal menghapus.');
    } finally {
      setKerja(false);
    }
  };

  const tambahLibur = async () => {
    if (!formLibur.tanggal) return onToast('Isi tanggal libur.');
    if (!formLibur.ket.trim()) return onToast('Isi keterangan libur.');
    setKerja(true);
    try {
      await simpanLibur(formLibur.tanggal, formLibur.ket);
      onToast('Hari libur disimpan.');
      setFormLibur({ tanggal: '', ket: '' });
      await muat(bulan);
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setKerja(false);
    }
  };

  const hapusSatuLibur = async (tanggal: string) => {
    setKerja(true);
    try {
      await hapusLibur(tanggal);
      setLibur((l) => l.filter((x) => x.tanggal !== tanggal));
    } catch (e) {
      onToast(e instanceof Error ? e.message : 'Gagal menghapus.');
    } finally {
      setKerja(false);
    }
  };

  const unduhCsv = async () => {
    const csv = buatCsvAbsensi(rows.filter((r) => idWajib.has(r.userId)), (id) => nama.get(id) ?? '(akun dihapus)', set.zona);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const file = `rekap-absensi-${bulan}.csv`;
    try {
      if (isNativeApp()) {
        await saveBlobNative(blob, file);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      onToast('Gagal menyimpan berkas.');
    }
  };

  if (!ABSENSI_TERSEDIA) {
    return (
      <div className={CARD}>
        <p className="text-sm text-slate-600">
          Absensi memakai database Supabase. Aktifkan <b>VITE_AUTH_BACKEND=supabase</b> dan jalankan migrasi <b>0006_absensi.sql</b>.
        </p>
      </div>
    );
  }

  const [by, bm] = bulan.split('-').map(Number);

  return (
    <div className="flex flex-col gap-5">
      {/* Bilah atas */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className={LABEL} htmlFor="abs-bulan">Bulan</label>
            <input
              id="abs-bulan"
              type="month"
              value={bulan}
              max={hariIni.slice(0, 7)}
              onChange={(e) => e.target.value && setBulan(e.target.value)}
              className={`${INPUT} w-44`}
            />
          </div>
          <div className="relative">
            <label className={LABEL} htmlFor="abs-cari">Cari nama</label>
            <Search className="absolute left-2.5 bottom-2.5 w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <input id="abs-cari" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nama pegawai" className={`${INPUT} w-52 pl-8`} />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void muat(bulan)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Muat ulang
          </button>
          <button
            type="button"
            onClick={() => void unduhCsv()}
            disabled={loading || barisLog.length === 0}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#0F1E3D] px-3 text-xs font-bold text-yellow-300 hover:bg-[#172F63] disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Unduh CSV
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          {error}
        </p>
      )}

      {/* Ringkasan hari ini */}
      {bulanIni && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Pegawai wajib absen" nilai={wajibList.length} warna="text-[#0F1E3D]" />
          <Stat label="Hadir hari ini" nilai={hadirHariIni.length} warna="text-emerald-600" />
          <Stat label="Terlambat hari ini" nilai={terlambatHariIni} warna="text-amber-600" />
          <Stat label="Belum absen" nilai={belumHariIni} warna="text-slate-500" />
        </div>
      )}

      {/* Rekap per pegawai */}
      <section className={CARD}>
        <div className="flex items-center gap-2 mb-3">
          <CalendarCheck className="w-4 h-4 text-[#0F1E3D]" aria-hidden="true" />
          <h3 className={H3}>Rekap {NAMA_BULAN[bm - 1]} {by}</h3>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-6 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Memuat…
          </div>
        ) : (
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Nama</th>
                  <th className="py-2 px-2 font-semibold text-center">Hadir</th>
                  <th className="py-2 px-2 font-semibold text-center">Tepat waktu</th>
                  <th className="py-2 px-2 font-semibold text-center">Terlambat</th>
                  <th className="py-2 px-2 font-semibold text-center">Total telat</th>
                  <th className="py-2 px-2 font-semibold text-center">Pulang awal</th>
                  <th className="py-2 px-2 font-semibold text-center">Lupa pulang</th>
                  <th className="py-2 px-2 font-semibold text-center" title="Izin / Sakit / Cuti">I / S / C</th>
                  <th className="py-2 px-2 font-semibold text-center" title="Hari kerja tanpa absen dan tanpa izin/sakit/cuti (hari ini tidak dihitung)">Alpa</th>
                  <th className="py-2 pl-2 font-semibold text-center" title="Absen dengan pola GPS tidak wajar">Dicek</th>
                </tr>
              </thead>
              <tbody>
                {barisRekap.map((r) => (
                  <tr key={r.userId} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-slate-800">{r.nama}</span>
                      <span className="ml-2 text-[11px] text-slate-400">{r.grup}</span>
                    </td>
                    <td className="py-2 px-2 text-center font-bold tabular-nums text-[#0F1E3D]">{r.hadir}</td>
                    <td className="py-2 px-2 text-center tabular-nums text-emerald-600">{r.tepatWaktu}</td>
                    <td className={`py-2 px-2 text-center tabular-nums ${r.terlambat ? 'font-bold text-amber-600' : 'text-slate-400'}`}>{r.terlambat}</td>
                    <td className="py-2 px-2 text-center tabular-nums text-slate-600">{r.totalMenitTerlambat ? teksSelisih(r.totalMenitTerlambat) : '-'}</td>
                    <td className="py-2 px-2 text-center tabular-nums text-slate-600">{r.pulangCepat || '-'}</td>
                    <td className={`py-2 px-2 text-center tabular-nums ${r.belumPulang ? 'font-bold text-red-600' : 'text-slate-400'}`}>{r.belumPulang || '-'}</td>
                    <td className="py-2 px-2 text-center tabular-nums text-slate-600">{r.izin + r.sakit + r.cuti ? `${r.izin} / ${r.sakit} / ${r.cuti}` : '-'}</td>
                    <td className={`py-2 px-2 text-center tabular-nums ${r.alpa ? 'font-bold text-red-600' : 'text-slate-400'}`}>{r.alpa || '-'}</td>
                    <td className={`py-2 pl-2 text-center tabular-nums ${r.curiga ? 'font-bold text-amber-600' : 'text-slate-400'}`}>{r.curiga || '-'}</td>
                  </tr>
                ))}
                {barisRekap.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-6 text-center text-slate-400">Tidak ada data.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {!loading && (
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Alpa = hari kerja yang sudah lewat tanpa absen dan tanpa izin/sakit/cuti (hari libur dan hari non-kerja tidak dihitung).
            {jumlahCuriga > 0 && (
              <span className="ml-1 font-semibold text-amber-700">
                {jumlahCuriga} absen bulan ini ditandai pola GPS tidak wajar; lihat ikon peringatan di Log harian. Penanda ini bahan pemeriksaan, bukan bukti kecurangan.
              </span>
            )}
          </p>
        )}
      </section>

      {/* Log harian */}
      <section className={CARD}>
        <h3 className={`${H3} mb-3`}>Log harian</h3>
        {loading ? null : (
          <div className="overflow-x-auto -mx-1 px-1 max-h-[28rem] overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-200">
                  <th className="py-2 pr-3 font-semibold">Tanggal</th>
                  <th className="py-2 px-2 font-semibold">Nama</th>
                  <th className="py-2 px-2 font-semibold">Masuk</th>
                  <th className="py-2 px-2 font-semibold">Pulang</th>
                  <th className="py-2 px-2 font-semibold">Foto</th>
                  <th className="py-2 pl-2 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {barisLog.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{tanggalId(r.tanggal)}</td>
                    <td className="py-2 px-2 font-semibold text-slate-800">{nama.get(r.userId) ?? '(akun dihapus)'}</td>
                    <td className="py-2 px-2 tabular-nums">{jamDari(r.masukAt, set.zona)}</td>
                    <td className="py-2 px-2 tabular-nums">{r.pulangAt ? jamDari(r.pulangAt, set.zona) : r.tanggal < hariIni ? <span className="text-red-600 font-semibold">lupa</span> : '-'}</td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {r.fotoMasuk && <FotoAbsenLink path={r.fotoMasuk} label="Masuk" />}
                        {r.fotoPulang && <FotoAbsenLink path={r.fotoPulang} label="Pulang" />}
                        {set.selfieWajib && ((r.masukAt && !r.fotoMasuk) || (r.pulangAt && !r.fotoPulang)) && (
                          <span className="text-[11px] font-semibold text-amber-600">
                            {r.masukAt && !r.fotoMasuk && r.pulangAt && !r.fotoPulang ? 'tanpa foto' : r.masukAt && !r.fotoMasuk ? 'masuk tanpa foto' : 'pulang tanpa foto'}
                          </span>
                        )}
                        {!r.fotoMasuk && !r.fotoPulang && !set.selfieWajib && <span className="text-slate-300">-</span>}
                      </div>
                    </td>
                    <td className="py-2 pl-2 text-slate-600">
                      {r.terlambatMenit > 0 && <span className="mr-2 text-amber-600 font-semibold">Terlambat {teksSelisih(r.terlambatMenit)}</span>}
                      {r.pulangCepatMenit > 0 && <span className="text-slate-500">Pulang {teksSelisih(r.pulangCepatMenit)} lebih awal</span>}
                      {r.terlambatMenit === 0 && r.pulangCepatMenit === 0 && <span className="text-emerald-600">Tepat waktu</span>}
                      {r.curiga && (
                        <span className="ml-2 inline-flex items-center gap-1 text-amber-700" title={r.curiga}>
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="text-[11px]">{r.curiga}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {barisLog.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">Belum ada absensi pada bulan ini.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pengaturan */}
      <section className={CARD}>
        <h3 className={`${H3} mb-1`}>Pengaturan absensi</h3>
        <p className="text-xs text-slate-500 mb-4">
          Berdiri di kantor, klik <b>Pakai lokasi saya</b>, lalu <b>Simpan</b>. Radius umum 50–100 m; di dalam gedung GPS HP bisa meleset 10–50 m,
          jadi jangan diset terlalu kecil.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className={LABEL} htmlFor="abs-nama">Nama lokasi</label>
            <input id="abs-nama" value={draft.nama} onChange={(e) => setDraft({ ...draft, nama: e.target.value })} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="abs-lat">Latitude</label>
            <input id="abs-lat" inputMode="decimal" value={draft.lat} onChange={(e) => setDraft({ ...draft, lat: e.target.value })} placeholder="-3.123456" className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="abs-lng">Longitude</label>
            <input id="abs-lng" inputMode="decimal" value={draft.lng} onChange={(e) => setDraft({ ...draft, lng: e.target.value })} placeholder="122.123456" className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="abs-radius">Radius (meter)</label>
            <input id="abs-radius" inputMode="numeric" value={draft.radius} onChange={(e) => setDraft({ ...draft, radius: e.target.value })} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="abs-masuk">Jam masuk</label>
            <input id="abs-masuk" type="time" value={draft.masuk} onChange={(e) => setDraft({ ...draft, masuk: e.target.value })} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="abs-pulang">Jam pulang</label>
            <input id="abs-pulang" type="time" value={draft.pulang} onChange={(e) => setDraft({ ...draft, pulang: e.target.value })} className={INPUT} />
          </div>
        </div>
        <fieldset className="mt-4">
          <legend className={LABEL}>Hari kerja</legend>
          <div className="flex flex-wrap gap-2">
            {NAMA_HARI_PENDEK.map((h, i) => {
              const iso = i + 1;
              const on = draft.hari.includes(iso);
              return (
                <button
                  key={h}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setDraft((d) => ({ ...d, hari: on ? d.hari.filter((x) => x !== iso) : [...d.hari, iso] }))}
                  className={`h-8 w-12 rounded-lg border text-xs font-semibold cursor-pointer ${on ? 'bg-[#0F1E3D] border-[#0F1E3D] text-yellow-300' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}
                >
                  {h}
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="mt-4 flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={draft.selfie}
            onChange={(e) => setDraft({ ...draft, selfie: e.target.checked })}
            className="mt-0.5 h-4 w-4 cursor-pointer"
          />
          <span>
            <b>Wajib selfie</b> saat absen masuk dan pulang. Foto disimpan privat dan hanya bisa dilihat Admin dan pemiliknya.
          </span>
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={pakaiLokasiSaya}
            disabled={lokasiBusy}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            {lokasiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />}
            Pakai lokasi saya
          </button>
          {draft.lat && draft.lng && (
            <a
              href={`https://www.google.com/maps?q=${encodeURIComponent(`${draft.lat.replace(',', '.')},${draft.lng.replace(',', '.')}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Cek di peta <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => void simpanPengaturan()}
            disabled={simpan}
            className="ml-auto inline-flex items-center gap-1.5 h-9 rounded-lg bg-yellow-400 px-4 text-xs font-bold text-[#0F1E3D] hover:bg-yellow-300 disabled:opacity-60 cursor-pointer"
          >
            {simpan ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Save className="w-3.5 h-3.5" aria-hidden="true" />}
            Simpan
          </button>
        </div>
      </section>

      {/* Izin / Sakit / Cuti */}
      <section className={CARD}>
        <h3 className={`${H3} mb-1`}>Izin, sakit &amp; cuti</h3>
        <p className="text-xs text-slate-500 mb-4">
          Dicatat Admin. Hari yang tercatat tidak dihitung alpa. Pegawai tetap bisa absen bila ternyata masuk kerja.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className={LABEL} htmlFor="iz-peg">Pegawai</label>
            <select id="iz-peg" value={formIzin.userId} onChange={(e) => setFormIzin({ ...formIzin, userId: e.target.value })} className={INPUT}>
              <option value="">Pilih pegawai…</option>
              {wajibList.map((p) => (
                <option key={p.userId} value={p.userId}>{p.nama}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="iz-jenis">Jenis</label>
            <select id="iz-jenis" value={formIzin.jenis} onChange={(e) => setFormIzin({ ...formIzin, jenis: e.target.value as JenisIzin })} className={INPUT}>
              {JENIS_IZIN.map((j) => (
                <option key={j} value={j}>{LABEL_IZIN[j]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="iz-dari">Dari</label>
            <input id="iz-dari" type="date" value={formIzin.dari} onChange={(e) => setFormIzin({ ...formIzin, dari: e.target.value, sampai: formIzin.sampai || e.target.value })} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="iz-sampai">Sampai</label>
            <input id="iz-sampai" type="date" min={formIzin.dari || undefined} value={formIzin.sampai} onChange={(e) => setFormIzin({ ...formIzin, sampai: e.target.value })} className={INPUT} />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className={LABEL} htmlFor="iz-ket">Keterangan (opsional)</label>
            <input id="iz-ket" maxLength={200} value={formIzin.ket} onChange={(e) => setFormIzin({ ...formIzin, ket: e.target.value })} className={INPUT} />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void simpanIzin()}
              disabled={kerja}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-yellow-400 px-4 text-xs font-bold text-[#0F1E3D] hover:bg-yellow-300 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Catat
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <tbody>
              {izin
                .filter((z) => idWajib.has(z.userId))
                .map((z) => (
                  <tr key={z.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{tanggalId(z.tanggal)}</td>
                    <td className="py-2 px-2 font-semibold text-slate-800">{nama.get(z.userId) ?? '(akun dihapus)'}</td>
                    <td className="py-2 px-2 font-semibold text-[#0F1E3D]">{LABEL_IZIN[z.jenis]}</td>
                    <td className="py-2 px-2 text-slate-500">{z.keterangan}</td>
                    <td className="py-2 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => void hapusSatuIzin(z.id)}
                        disabled={kerja}
                        aria-label={`Hapus ${LABEL_IZIN[z.jenis]} ${tanggalId(z.tanggal)}`}
                        className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-60 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              {izin.filter((z) => idWajib.has(z.userId)).length === 0 && (
                <tr>
                  <td className="py-4 text-center text-slate-400">Belum ada catatan pada bulan ini.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hari libur */}
      <section className={CARD}>
        <h3 className={`${H3} mb-1`}>Hari libur</h3>
        <p className="text-xs text-slate-500 mb-4">
          Libur nasional, cuti bersama, atau libur perusahaan. Hari libur tidak dihitung alpa. Tanggalnya diisi Admin
          (tidak otomatis), jadi periksa kalender resmi.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className={LABEL} htmlFor="lb-tgl">Tanggal</label>
            <input id="lb-tgl" type="date" value={formLibur.tanggal} onChange={(e) => setFormLibur({ ...formLibur, tanggal: e.target.value })} className={INPUT} />
          </div>
          <div className="sm:col-span-2">
            <label className={LABEL} htmlFor="lb-ket">Keterangan</label>
            <input id="lb-ket" maxLength={100} value={formLibur.ket} onChange={(e) => setFormLibur({ ...formLibur, ket: e.target.value })} placeholder="mis. Hari Raya" className={INPUT} />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void tambahLibur()}
              disabled={kerja}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-yellow-400 px-4 text-xs font-bold text-[#0F1E3D] hover:bg-yellow-300 disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tambah
            </button>
          </div>
        </div>
        <ul className="mt-4 divide-y divide-slate-100">
          {libur.map((l) => (
            <li key={l.tanggal} className="flex items-center justify-between gap-3 py-2 text-xs">
              <span>
                <span className="text-slate-600">{tanggalId(l.tanggal)}</span>
                <span className="ml-3 font-semibold text-slate-800">{l.keterangan}</span>
              </span>
              <button
                type="button"
                onClick={() => void hapusSatuLibur(l.tanggal)}
                disabled={kerja}
                aria-label={`Hapus libur ${tanggalId(l.tanggal)}`}
                className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
          {libur.length === 0 && <li className="py-4 text-center text-xs text-slate-400">Belum ada hari libur pada bulan ini.</li>}
        </ul>
      </section>

      {/* Wajib absen */}
      <section className={CARD}>
        <h3 className={`${H3} mb-1`}>Wajib absen</h3>
        <p className="text-xs text-slate-500 mb-4">
          Matikan untuk akun yang tidak perlu absen (mis. Direktur). Akun itu tidak melihat kartu absensi, tidak bisa absen,
          dan tidak muncul di rekap. Data lamanya tidak dihapus.
        </p>
        {loading ? null : (
          <ul className="divide-y divide-slate-100">
            {pegawai.map((p) => (
              <li key={p.userId} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-slate-800">{p.nama}</span>
                  <span className="ml-2 text-[11px] text-slate-400">{p.grup}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.wajib}
                  aria-label={`Wajib absen: ${p.nama}`}
                  disabled={ubahWajib === p.userId}
                  onClick={() => void gantiWajib(p)}
                  className={`relative shrink-0 w-11 h-6 rounded-full transition-colors disabled:opacity-60 cursor-pointer ${p.wajib ? 'bg-[#0F1E3D]' : 'bg-slate-300'}`}
                >
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${p.wajib ? 'translate-x-5' : ''}`} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
