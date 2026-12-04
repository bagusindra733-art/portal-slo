import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Fingerprint } from 'lucide-react';
import { Inspector, PortalAccount, UserSession } from '../types/portal';
import { verifyLogin } from '../services/accountApi';
import {
  biometricSupported,
  biometricUser,
  disableBiometric,
  enableBiometric,
  readBiometricCredentials,
  BiometricError,
} from '../services/biometricLogin';
import { useBackOverlay } from '../utils/backNavigation';

interface LoginViewProps {
  inspectors: Inspector[];
  onPortalLogin: (session: UserSession) => void;
  authError: string | null;
}

const REMEMBER_KEY = 'portal-slo-remember-user';
/** Sidik jari otomatis muncul hanya sekali per pembukaan aplikasi (bukan setelah logout manual). */
let bioAutoPrompted = false;
const BAD_LOGIN_RE = /tidak sesuai/i;

/** Sapaan mengikuti jam di perangkat pengguna. */
function salamWaktu(date = new Date()): string {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'Pagi';
  if (h >= 11 && h < 15) return 'Siang';
  if (h >= 15 && h < 18) return 'Sore';
  return 'Malam';
}

const LOGIN_ART = `${import.meta.env.BASE_URL}assets/login-gardu.webp`;

const fieldWrap =
  'flex items-center gap-2.5 h-12 rounded-lg sm:h-11 border border-slate-300 bg-white px-3.5 text-slate-800 transition focus-within:border-[#1E3A8A] focus-within:ring-4 focus-within:ring-[#1E3A8A]/15';
const fieldInput =
  'flex-1 min-w-0 bg-transparent text-base text-slate-900 placeholder-slate-500 outline-none sm:text-sm';

/** Keyboard HP menutupi bagian bawah layar: geser kolom yang sedang diisi ke tengah. */
function scrollKeLayar(e: React.FocusEvent<HTMLElement>) {
  const el = e.currentTarget;
  if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
  window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
}

export function LoginView({ onPortalLogin, authError }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [capsOn, setCapsOn] = useState(false);
  /** Menyala sebentar tiap gagal masuk, untuk animasi getar pada form. */
  const [shake, setShake] = useState(false);
  const [salam] = useState(() => salamWaktu());
  /** Sidik jari: tersedia di HP ini & sudah diaktifkan. */
  const [bioReady, setBioReady] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  /** Login password sudah berhasil; menunggu jawaban "aktifkan sidik jari?". */
  const [askBio, setAskBio] = useState<{ account: PortalAccount; password: string } | null>(null);

  useBackOverlay(Boolean(askBio), () => {
    if (askBio) {
      const acc = askBio.account;
      setAskBio(null);
      finishLogin(acc);
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) {
        setUsername(saved);
        setRemember(true);
      }
    } catch {
      /* penyimpanan browser tidak tersedia: abaikan */
    }
  }, []);

  const finishLogin = (matched: PortalAccount) => {
    onPortalLogin({
      mode: 'portal',
      username: matched.username,
      name: matched.name,
      email: matched.email,
      role: matched.role,
      inspectorId: matched.inspectorId,
      pjtName: matched.pjtName,
      photoURL: matched.photoURL,
    });
  };

  const handleBiometric = async () => {
    setError(null);
    setInfo(null);
    setBioBusy(true);
    try {
      const cred = await readBiometricCredentials();
      const matched = await verifyLogin(cred.username, cred.password);
      finishLogin(matched);
    } catch (err) {
      if (err instanceof BiometricError) {
        setInfo(err.message);
        if (!biometricUser()) setBioReady(false);
      } else if (err instanceof Error && BAD_LOGIN_RE.test(err.message)) {
        // Password sudah diganti / akun dinonaktifkan: data tersimpan tidak berlaku lagi.
        await disableBiometric();
        setBioReady(false);
        setError('Password berubah. Masuk dengan password, lalu aktifkan sidik jari lagi.');
        setShake(true);
      } else {
        setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleMatikanBio = async () => {
    await disableBiometric();
    setBioReady(false);
    setError(null);
    setInfo('Login sidik jari dimatikan. Masuk dengan password.');
  };

  const jawabBio = async (aktifkan: boolean) => {
    const pending = askBio;
    if (!pending) return;
    setAskBio(null);
    if (aktifkan) {
      try {
        await enableBiometric(pending.account.username, pending.password);
      } catch (err) {
        // Gagal mengaktifkan tidak boleh menghalangi login.
        window.alert(err instanceof Error ? err.message : 'Gagal mengaktifkan sidik jari.');
      }
    }
    finishLogin(pending.account);
  };

  const handlePortalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const matched = await verifyLogin(username.trim(), password);
      try {
        if (remember) localStorage.setItem(REMEMBER_KEY, matched.username);
        else localStorage.removeItem(REMEMBER_KEY);
      } catch {
        /* abaikan */
      }
      // Tawarkan sidik jari bila HP mendukung dan akun ini belum diaktifkan.
      if ((await biometricSupported()) && biometricUser() !== matched.username) {
        setAskBio({ account: matched, password });
        return;
      }
      finishLogin(matched);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
      setShake(true);
    } finally {
      setBusy(false);
    }
  };

  // Cek sidik jari saat halaman dibuka; langsung munculkan prompt sekali per pembukaan aplikasi.
  useEffect(() => {
    let batal = false;
    (async () => {
      const bioUser = biometricUser();
      if (!bioUser || !(await biometricSupported())) return;
      if (batal) return;
      setBioReady(true);
      setUsername((u) => u || bioUser);
      if (!bioAutoPrompted && !authError) {
        bioAutoPrompted = true;
        void handleBiometric();
      }
    })();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shownError = error || authError;

  return (
    <div className="min-h-dvh w-full bg-white font-sans lg:grid lg:grid-cols-[1.1fr_1fr]">
      {/* Panel gambar: di HP jadi header dengan lengkung, di layar lebar jadi panel kiri penuh */}
      <aside className="relative overflow-hidden bg-[#0F1E3D] lg:min-h-dvh">
        <img
          src={LOGIN_ART}
          alt="Petugas inspeksi berhelm sedang bekerja di gardu induk"
          width={848}
          height={1264}
          fetchPriority="high"
          className="h-[calc(clamp(10rem,28dvh,16rem)+env(safe-area-inset-top))] w-full object-cover object-[50%_35%] sm:h-[clamp(14rem,30dvh,20rem)] lg:absolute lg:inset-0 lg:h-full"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F1E3D]/80 via-[#0F1E3D]/10 to-transparent before:absolute before:inset-x-0 before:top-0 before:h-16 before:bg-gradient-to-b before:from-black/35 before:to-transparent before:content-[''] lg:before:hidden"
        />
        <div className="absolute inset-x-0 bottom-0 hidden p-10 text-white lg:block xl:p-14">
          <h2 className="font-login text-4xl font-extrabold leading-[1.1] tracking-[-0.02em] xl:text-[2.75rem]">
            Selamat {salam}, Tim Inspeksi!
          </h2>
          <p className="mt-2 max-w-md text-base text-white/85">Semoga pekerjaan hari ini lancar dan aman.</p>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="absolute -bottom-px left-0 h-8 w-full text-white sm:h-10 lg:hidden"
        >
          <path d="M0 42 C240 92 480 0 720 30 C960 60 1200 92 1440 28 V80 H0Z" fill="currentColor" />
        </svg>
      </aside>

      {/* Form */}
      <main className="flex min-h-0 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:px-12 lg:min-h-dvh lg:px-14">
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-6">
          <p className="mb-1 text-sm font-medium text-slate-600 lg:hidden">Selamat {salam}, Tim Inspeksi!</p>
          <h1 className="font-login text-4xl font-extrabold leading-[1.05] tracking-[-0.025em] text-slate-900">
            Masuk ke <span className="text-amber-600">Portal SLO</span>
          </h1>
          <p className="mb-6 mt-2 text-sm text-slate-600">
            Gunakan username dan password dari Admin.
          </p>

          {shownError && (
            <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {shownError}
            </div>
          )}
          {info && (
            <div role="status" className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm font-medium text-sky-800">
              {info}
            </div>
          )}

          {bioReady && (
            <div className="mb-5">
              <button
                type="button"
                onClick={() => void handleBiometric()}
                disabled={bioBusy || busy}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-[#1E3A8A] bg-white text-sm font-bold text-[#1E3A8A] transition hover:bg-[#1E3A8A]/5 active:translate-y-px disabled:opacity-60 sm:h-11"
              >
                <Fingerprint className="h-5 w-5" aria-hidden="true" />
                {bioBusy ? 'Memeriksa…' : 'Masuk dengan sidik jari'}
              </button>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>atau masuk dengan password di bawah</span>
                <button
                  type="button"
                  onClick={() => void handleMatikanBio()}
                  className="cursor-pointer font-semibold text-slate-600 hover:underline"
                >
                  Matikan sidik jari
                </button>
              </div>
            </div>
          )}

          <div className={shake ? 'login-shake' : ''} onAnimationEnd={() => setShake(false)}>
            <form onSubmit={handlePortalSubmit} className="space-y-4" autoComplete="on">
              <div>
                <label htmlFor="login-username" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Username <span className="text-red-500">*</span>
                </label>
                <div className={fieldWrap}>
                  <input
                    id="login-username"
                    type="text"
                    name="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  onFocus={scrollKeLayar}
                    placeholder="Masukkan username"
                    autoComplete="username"
                    autoCapitalize="none"
                    required
                    className={fieldInput}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Password <span className="text-red-500">*</span>
                </label>
                <div className={fieldWrap}>
                  <input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  onFocus={scrollKeLayar}
                    onKeyUp={(e) => setCapsOn(e.getModifierState('CapsLock'))}
                    onBlur={() => setCapsOn(false)}
                    placeholder="Masukkan password"
                    autoComplete="current-password"
                    required
                    className={fieldInput}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                    aria-pressed={showPass}
                    className="-mr-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center text-slate-500 hover:text-slate-700"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {capsOn && (
                  <p role="status" className="mt-1.5 text-sm font-medium text-amber-700">
                    Caps Lock sedang aktif.
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-sm">
                <label className="flex min-h-11 cursor-pointer select-none items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-5 w-5 accent-[#1E3A8A] sm:h-4 sm:w-4"
                  />
                  Ingat saya
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo('Untuk reset password, hubungi Admin Teknis PT. Sabda Duta Paramitha.');
                  }}
                  className="min-h-11 cursor-pointer px-1 font-semibold text-[#1E3A8A] hover:underline"
                >
                  Lupa password?
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex h-12 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1E3A8A] sm:h-11 text-sm font-bold text-white shadow-[0_2px_0_0_#0F1E3D] transition hover:bg-[#1B3478] active:translate-y-px active:shadow-none disabled:opacity-60"
              >
                {busy ? 'Memeriksa…' : 'Masuk'}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-slate-600">
            Belum punya akun? <span className="font-semibold text-[#1E3A8A]">Hubungi admin</span>
          </p>
        </div>

        <p className="pt-2 text-center text-xs text-slate-500">
          Design by <span className="font-semibold text-slate-600">Bagus Indra</span>
        </p>
      </main>
      {askBio && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bio-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#1E3A8A]/10 text-[#1E3A8A]">
              <Fingerprint className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 id="bio-title" className="text-center text-lg font-bold text-slate-900">
              Mau login pakai sidik jari lain kali?
            </h2>
            <p className="mt-2 text-center text-sm text-slate-600">
              Tinggal tempelkan jari, tanpa mengetik password. Password tetap bisa dipakai kapan saja.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void jawabBio(true)}
                className="h-11 cursor-pointer rounded-lg bg-[#1E3A8A] text-sm font-bold text-white hover:bg-[#1B3478]"
              >
                Ya, aktifkan
              </button>
              <button
                type="button"
                onClick={() => void jawabBio(false)}
                className="h-11 cursor-pointer rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Nanti saja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
