import { Download, Loader2, X } from 'lucide-react';
import type { AppVersionInfo } from '../../services/appUpdate';
import { usePembaruanAplikasi } from '../../hooks/usePembaruanAplikasi';

export function UpdateApkDialog({
  localVersion,
  remoteVersion,
  onClose,
}: {
  localVersion: AppVersionInfo;
  remoteVersion: AppVersionInfo;
  onClose: () => void;
}) {
  const downloadAvailable = Boolean(remoteVersion.apkUrl || remoteVersion.downloadUrl || remoteVersion.releaseUrl);
  const { fase, persen, pesan, perbaruiApk } = usePembaruanAplikasi();
  const mengunduh = fase === 'mengunduh';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apk-update-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Pembaruan tersedia</p>
            <h2 id="apk-update-title" className="mt-1 text-lg font-extrabold text-slate-900">
              Portal SLO {remoteVersion.versionName || remoteVersion.versionCode}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mengunduh}
            aria-label="Nanti"
            className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-5">
          <p className="text-sm text-slate-600">
            Versi terpasang: <strong>{localVersion.versionName || localVersion.versionCode}</strong>
          </p>
          {remoteVersion.releaseNotes && (
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{remoteVersion.releaseNotes}</p>
          )}
          {!downloadAvailable && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Tautan unduhan belum dikonfigurasi. Hubungi administrator.
            </p>
          )}

          {mengunduh && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-slate-800">Mengunduh pembaruan…{persen !== null ? ` ${persen}%` : ''}</p>
              <div className="mt-2 h-2.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen ?? undefined}>
                <div
                  className={`h-full rounded-full bg-blue-600 transition-[width] duration-200 ${persen === null ? 'w-1/3 animate-pulse' : ''}`}
                  style={persen === null ? undefined : { width: `${persen}%` }}
                />
              </div>
            </div>
          )}
          {fase === 'dipasang' && <p className="mt-4 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-800">{pesan}</p>}
          {fase === 'diam' && pesan && <p className="mt-4 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-700">{pesan}</p>}
          {fase === 'gagal' && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{pesan}</p>
          )}

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={mengunduh}
              className="flex-1 h-11 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Nanti
            </button>
            <button
              type="button"
              disabled={!downloadAvailable || mengunduh}
              onClick={() => void perbaruiApk(remoteVersion)}
              className="flex-1 h-11 rounded-xl bg-blue-600 text-sm font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {mengunduh ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {mengunduh ? 'Mengunduh…' : fase === 'gagal' ? 'Coba lagi' : 'Perbarui sekarang'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
