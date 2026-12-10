import { useState } from 'react';
import { Image as ImageIcon, Loader2, X } from 'lucide-react';
import { urlFotoAbsen } from '../services/absensiApi';
import { useBackOverlay } from '../utils/backNavigation';

interface Props {
  path: string;
  label: string;
}

/** Tombol kecil yang membuka foto selfie absensi (URL sementara dari Storage privat). */
export function FotoAbsenLink({ path, label }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [buka, setBuka] = useState(false);

  useBackOverlay(buka, () => {
    setBuka(false);
    setUrl(null);
  });

  const klik = async () => {
    setBuka(true);
    setGalat(null);
    setMemuat(true);
    try {
      setUrl(await urlFotoAbsen(path));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Foto tidak dapat dimuat.');
    } finally {
      setMemuat(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => void klik()} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-blue-600 hover:bg-slate-50 cursor-pointer">
        <ImageIcon className="w-3 h-3" aria-hidden="true" /> {label}
      </button>
      {buka && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-label={`Foto ${label}`}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">Foto {label}</h4>
              <button type="button" onClick={() => { setBuka(false); setUrl(null); }} aria-label="Tutup" className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {memuat && <div className="flex justify-center py-10 text-slate-500"><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /></div>}
            {galat && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">{galat}</p>}
            {url && <img src={url} alt={`Selfie ${label}`} className="w-full rounded-xl" />}
          </div>
        </div>
      )}
    </>
  );
}
