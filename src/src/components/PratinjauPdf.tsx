import { bisaPratinjauPdf } from '../utils/nativeFile';
import { triggerDataUrlDownload } from '../utils/fileVault';

/** Pratinjau PDF di PC; di Android diganti tombol buka/unduh. */
export function PratinjauPdf({ src, name }: { src: string; name: string }) {
  if (bisaPratinjauPdf()) {
    return <iframe src={src} title={name} className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white" />;
  }
  return (
    <div className="py-12 text-center">
      <p className="mb-4 text-sm text-slate-500">PDF tidak bisa ditampilkan langsung di perangkat ini.</p>
      <button
        type="button"
        onClick={() => triggerDataUrlDownload(src, name)}
        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
      >
        Buka / Unduh PDF
      </button>
    </div>
  );
}
