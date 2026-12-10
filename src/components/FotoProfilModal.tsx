import { useRef, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { saveOwnPhoto } from '../services/accountApi';
import { bacaFotoProfil } from '../utils/fotoProfil';

interface Props {
  nama: string;
  username?: string;
  /** Foto yang sedang dipakai (kosong bila belum ada). */
  fotoUrl?: string;
  /** Dipanggil setelah tersimpan; url '' = foto dihapus. */
  onSaved: (url: string) => void;
  onClose: () => void;
  onToast: (m: string) => void;
}

export function FotoProfilModal({ nama, username, fotoUrl, onSaved, onClose, onToast }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [baru, setBaru] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pilih = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      setBaru(await bacaFotoProfil(file));
    } catch (err) {
      setBaru('');
      setError(err instanceof Error ? err.message : 'Gambar tidak dapat diproses.');
    }
  };

  const simpan = async (dataUrl: string) => {
    setBusy(true);
    setError(null);
    try {
      const where = await saveOwnPhoto(username, dataUrl);
      onSaved(dataUrl);
      onToast(
        dataUrl
          ? where === 'server'
            ? 'Foto profil disimpan'
            : 'Foto profil disimpan di browser ini'
          : 'Foto profil dihapus'
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan foto.');
    } finally {
      setBusy(false);
    }
  };

  const tampil = baru || fotoUrl;

  return (
    <div role="dialog" aria-modal="true" aria-label="Foto profil" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl p-5 space-y-4 text-slate-900">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold">Foto Profil</h3>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          <Avatar nama={nama} fotoUrl={tampil} className="w-28 h-28" teksClassName="text-3xl" />
          <p className="text-xs text-slate-500 text-center">
            Foto dipotong otomatis menjadi persegi. Gunakan foto wajah yang jelas dan sopan (JPG, PNG, atau WebP).
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              void pilih(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <Camera className="w-4 h-4" />
            {tampil ? 'Pilih foto lain' : 'Pilih foto'}
          </button>
        </div>

        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

        <div className="flex items-center justify-between gap-2 pt-1">
          {fotoUrl && !baru ? (
            <button
              type="button"
              onClick={() => void simpan('')}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              Hapus foto
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
              Batal
            </button>
            <button
              type="button"
              onClick={() => void simpan(baru)}
              disabled={busy || !baru}
              className="px-4 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
