import { Download, X } from 'lucide-react';
import type { AppVersionInfo } from '../../services/appUpdate';
import { openApkDownload } from '../../services/appUpdate';

export function UpdateApkDialog({
  localVersion,
  remoteVersion,
  onClose,
}: {
  localVersion: AppVersionInfo;
  remoteVersion: AppVersionInfo;
  onClose: () => void;
}) {
  const downloadAvailable = Boolean(remoteVersion.downloadUrl || remoteVersion.releaseUrl);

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
            aria-label="Nanti"
            className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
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
          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Nanti
            </button>
            <button
              type="button"
              disabled={!downloadAvailable}
              onClick={() => openApkDownload(remoteVersion)}
              className="flex-1 h-11 rounded-xl bg-blue-600 text-sm font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Unduh APK
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
