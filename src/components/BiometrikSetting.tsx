import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Fingerprint, Loader2 } from 'lucide-react';
import { verifyLogin } from '../services/accountApi';
import { biometricSupported, biometricUser, disableBiometric, enableBiometric, BiometricError } from '../services/biometricLogin';
import { useBackOverlay } from '../utils/backNavigation';

/**
 * Pengaturan → "Masuk dengan Biometrik": tombol geser hijau (ON) / abu-abu (OFF).
 * ON: minta password sekali (untuk disimpan terenkripsi di Keystore), lalu verifikasi sidik jari.
 * OFF: data login di HP dihapus. Hanya berfungsi di aplikasi Android.
 */
export function BiometrikSetting({ username, onToast }: { username: string; onToast?: (msg: string) => void }) {
  const [didukung, setDidukung] = useState<boolean | null>(null);
  const [aktif, setAktif] = useState(() => biometricUser() === username);
  const [sibuk, setSibuk] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [password, setPassword] = useState('');
  const [lihat, setLihat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    let batal = false;
    void biometricSupported().then((ok) => {
      if (!batal) setDidukung(ok);
    });
    return () => {
      batal = true;
    };
  }, []);

  const tutupDialog = () => {
    setDialog(false);
    setPassword('');
    setGalat(null);
    setLihat(false);
  };
  useBackOverlay(dialog, tutupDialog);

  const geser = async () => {
    if (sibuk || !didukung) return;
    if (aktif) {
      setSibuk(true);
      await disableBiometric();
      setAktif(false);
      setSibuk(false);
      onToast?.('Masuk dengan biometrik dimatikan');
      return;
    }
    setDialog(true);
  };

  const aktifkan = async (e: FormEvent) => {
    e.preventDefault();
    if (!password || sibuk) return;
    setSibuk(true);
    setGalat(null);
    try {
      const akun = await verifyLogin(username, password);
      await enableBiometric(akun.username, password);
      setAktif(true);
      tutupDialog();
      onToast?.('Masuk dengan biometrik diaktifkan');
    } catch (err) {
      setGalat(err instanceof BiometricError || err instanceof Error ? err.message : 'Gagal mengaktifkan biometrik.');
    } finally {
      setSibuk(false);
    }
  };

  const keterangan =
    didukung === false
      ? 'Hanya tersedia di aplikasi Android dengan sidik jari/biometrik yang sudah terdaftar di HP.'
      : aktif
        ? 'Aktif — masuk cukup dengan sidik jari.'
        : 'Mati — masuk dengan username dan password.';

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={aktif}
        disabled={didukung !== true || sibuk}
        onClick={() => void geser()}
        className="sentuh-kecil w-full flex items-center gap-3 px-4 sm:px-5 py-4 text-left cursor-pointer hover:bg-slate-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
      >
        <span className="w-10 h-10 shrink-0 rounded-xl bg-[#0F1E3D] text-yellow-300 inline-flex items-center justify-center">
          <Fingerprint className="w-5 h-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Masuk dengan Biometrik</span>
          <span className="block mt-0.5 text-xs text-slate-500">{keterangan}</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative shrink-0 w-12 h-7 rounded-full transition-colors ${aktif ? 'bg-green-500' : 'bg-slate-300'} ${
            didukung !== true ? 'opacity-50' : ''
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${aktif ? 'translate-x-5' : ''}`}
          />
        </span>
      </button>

      {dialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bio-set-judul"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4"
        >
          <form onSubmit={(e) => void aktifkan(e)} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#1E3A8A]/10 text-[#1E3A8A]">
              <Fingerprint className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 id="bio-set-judul" className="text-center text-lg font-bold text-slate-900">
              Aktifkan masuk dengan biometrik
            </h2>
            <p className="mt-2 text-center text-sm text-slate-600">
              Masukkan password akun <b>{username}</b> sekali. Password disimpan terenkripsi di HP ini dan hanya terbuka lewat sidik jari. Satu akun per HP.
            </p>
            <div className="relative mt-4">
              <input
                type={lihat ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="Password"
                aria-label="Password"
                className="w-full h-11 rounded-xl border border-slate-200 pl-3.5 pr-11 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button
                type="button"
                onClick={() => setLihat((v) => !v)}
                aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-slate-500"
              >
                {lihat ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {galat && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-600">
                {galat}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="submit"
                disabled={!password || sibuk}
                className="h-11 inline-flex items-center justify-center gap-2 cursor-pointer rounded-lg bg-[#1E3A8A] text-sm font-bold text-white hover:bg-[#1B3478] disabled:opacity-60"
              >
                {sibuk && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {sibuk ? 'Memeriksa…' : 'Aktifkan'}
              </button>
              <button
                type="button"
                onClick={tutupDialog}
                className="h-11 cursor-pointer rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
