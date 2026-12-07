import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { versiTerpasang, type VersiTerpasang } from '../services/appUpdate';
import { usePembaruanAplikasi } from '../hooks/usePembaruanAplikasi';

/** Pengaturan → Update Aplikasi: satu tombol memeriksa, mengunduh, dan menimpa versi lama. */
export function UpdateAplikasiPanel() {
  const [versi, setVersi] = useState<VersiTerpasang | null>(null);
  const { fase, persen, pesan, versiBaru, apkTertunda, periksa, perbaruiApk } = usePembaruanAplikasi();

  useEffect(() => {
    let batal = false;
    void versiTerpasang().then((v) => {
      if (!batal) setVersi(v);
    });
    return () => {
      batal = true;
    };
  }, []);

  const sibuk = fase === 'memeriksa' || fase === 'mengunduh' || fase === 'memuat-ulang';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-[#0F1E3D] text-yellow-300 inline-flex items-center justify-center">
            <Smartphone className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-slate-900">Versi terpasang</h2>
            {versi ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">Perangkat</dt>
                <dd className="font-semibold text-slate-800">{versi.platform === 'Android' ? 'Aplikasi Android' : 'Web / browser'}</dd>
                <dt className="text-slate-500">Versi</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">
                  {versi.nama}
                  {versi.kode ? ` (kode ${versi.kode})` : ''}
                </dd>
                <dt className="text-slate-500">Build web</dt>
                <dd className="font-semibold text-slate-800 tabular-nums">{versi.build.slice(0, 7)}</dd>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Membaca versi…</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void periksa()}
          disabled={sibuk}
          className="sentuh-kecil mt-5 w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 px-6 rounded-xl bg-[#0F1E3D] text-yellow-300 font-bold text-sm shadow-md hover:bg-[#172F63] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
        >
          {sibuk ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
          {fase === 'memeriksa' ? 'Memeriksa…' : fase === 'mengunduh' ? 'Mengunduh…' : fase === 'memuat-ulang' ? 'Memperbarui…' : 'Periksa Pembaruan'}
        </button>

        {/* Status */}
        <div aria-live="polite" className="mt-4 space-y-3">
          {fase === 'mengunduh' && (
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Download className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Mengunduh versi {versiBaru ?? 'terbaru'}…{persen !== null ? ` ${persen}%` : ''}
              </p>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={persen ?? undefined}
                className="mt-2 h-2.5 rounded-full bg-slate-100 overflow-hidden"
              >
                <div
                  className={`h-full rounded-full bg-blue-600 transition-[width] duration-200 ${persen === null ? 'w-1/3 animate-pulse' : ''}`}
                  style={persen === null ? undefined : { width: `${persen}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">Jangan tutup aplikasi sampai unduhan selesai.</p>
            </div>
          )}
          {fase === 'memuat-ulang' && (
            <p className="flex items-center gap-2 text-sm font-semibold text-blue-700">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {pesan}
            </p>
          )}
          {fase === 'dipasang' && (
            <p className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {pesan}
            </p>
          )}
          {fase === 'terbaru' && (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" /> {pesan}
            </p>
          )}
          {fase === 'diam' && pesan && <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-700">{pesan}</p>}
          {fase === 'apk-tidak-cocok' && (
            <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 space-y-3">
              <p className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {pesan}
              </p>
              {apkTertunda && (
                <button
                  type="button"
                  onClick={() => void perbaruiApk(apkTertunda)}
                  className="sentuh-kecil inline-flex items-center justify-center h-10 px-4 rounded-lg border border-amber-300 bg-white font-semibold text-amber-900 cursor-pointer"
                >
                  Tetap unduh ulang
                </button>
              )}
            </div>
          )}
          {fase === 'gagal' && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {pesan}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-sm text-slate-600 leading-relaxed space-y-2">
        <p className="font-semibold text-slate-800">Cara kerja</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Tekan <b>Periksa Pembaruan</b>. Bila ada versi baru, berkas baru diunduh otomatis dan menimpa berkas lama, tanpa perlu menekan tombol lain.</li>
          <li><b>Di browser</b>: halaman dimuat ulang dengan berkas terbaru dan cache lama dibuang.</li>
          <li><b>Di aplikasi Android</b>: APK baru diunduh, lalu layar pemasangan Android terbuka. Tekan <b>Perbarui</b> / <b>Pasang</b>; data Anda tetap ada karena versi lama ditimpa. Android selalu meminta konfirmasi ini, tidak bisa dilewati oleh aplikasi.</li>
          <li>Bila Android meminta izin <b>pasang aplikasi dari sumber ini</b>, aktifkan sekali, lalu kembali ke aplikasi dan periksa pembaruan lagi.</li>
        </ul>
      </div>
    </div>
  );
}
