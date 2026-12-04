import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Inspector, UserSession } from '../types/portal';
import { verifyLogin } from '../services/accountApi';
import { LOGO } from '../constants/logos';

interface LoginViewProps {
  inspectors: Inspector[];
  onPortalLogin: (session: UserSession) => void;
  authError: string | null;
}

const REMEMBER_KEY = 'portal-slo-remember-user';

/** Sapaan mengikuti jam di perangkat pengguna. */
function salamWaktu(date = new Date()): string {
  const h = date.getHours();
  if (h >= 4 && h < 11) return 'Pagi';
  if (h >= 11 && h < 15) return 'Siang';
  if (h >= 15 && h < 18) return 'Sore';
  return 'Malam';
}

const LOGIN_ART = `${import.meta.env.BASE_URL}assets/login-ilustrasi.webp`;
const LOGIN_BG = `${import.meta.env.BASE_URL}assets/login-latar.webp`;

const fieldWrap =
  'flex items-center gap-2.5 h-11 rounded-lg border border-slate-300 bg-white px-3.5 text-slate-800 transition focus-within:border-[#1E3A8A] focus-within:ring-4 focus-within:ring-[#1E3A8A]/15';
const fieldInput =
  'flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder-slate-500 outline-none';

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
      setShake(true);
    } finally {
      setBusy(false);
    }
  };

  const shownError = error || authError;

  return (
    <div className="relative isolate flex min-h-dvh w-full flex-col items-center overflow-hidden bg-slate-50 px-4 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))] font-sans lg:justify-center lg:px-8 lg:py-10">
      {/* Latar: cahaya biru & amber lembut + pola titik halus (dekoratif) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20"
        style={{
          background:
            'radial-gradient(60rem 38rem at 8% -5%, rgba(30,58,138,0.13), transparent 62%), radial-gradient(52rem 34rem at 100% 105%, rgba(217,119,6,0.14), transparent 62%), linear-gradient(180deg, #f8fafc 0%, #eef2f8 100%)',
        }}
      />
      {/* Latar gardu listrik: dibuat pudar & sedikit kabur agar judul dan kartu form tetap terbaca */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          zIndex: -15,
          backgroundImage: `linear-gradient(180deg, rgba(248,250,252,0.92) 0%, rgba(248,250,252,0.7) 38%, rgba(238,242,248,0.65) 100%), url(${LOGIN_BG})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 40%',
          filter: 'blur(2.5px)',
          transform: 'scale(1.04)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage: 'radial-gradient(rgba(30,58,138,0.16) 1px, transparent 1.2px)',
          backgroundSize: '22px 22px',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 75%)',
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, #000 0%, transparent 75%)',
        }}
      />
      {/* Sambutan */}
      <header className="text-center">
        <h2 className="font-login text-2xl font-extrabold leading-[1.1] tracking-[-0.02em] text-slate-900 sm:text-3xl lg:text-[2rem]">
          Selamat {salam}, Tim Inspeksi!
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">Semoga pekerjaan hari ini lancar dan aman.</p>
      </header>

      <div className="relative mt-6 flex w-full max-w-[1100px] flex-col items-center lg:mt-8 lg:flex-row lg:items-end lg:justify-center">
        {/* Petugas: di HP mengintip dari balik kartu, di layar lebar berdiri di depan kartu */}
        <div className="relative z-0 w-full max-w-[15rem] lg:z-20 lg:-mr-20 lg:w-auto lg:max-w-none lg:shrink-0">
          <div
            aria-hidden="true"
            className="absolute bottom-2 left-1/2 hidden h-[88%] w-[120%] -translate-x-1/2 rounded-full bg-gradient-to-t from-[#1E3A8A]/10 via-white/70 to-transparent blur-2xl lg:block"
          />
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 hidden h-4 w-3/4 -translate-x-1/2 translate-y-1/2 rounded-full bg-slate-900/25 blur-md lg:block"
          />
          <img
            src={LOGIN_ART}
            alt="Dua petugas inspeksi berhelm putih sedang mengukur di lokasi proyek"
            width={760}
            height={941}
            fetchPriority="high"
            className="relative mx-auto block h-52 w-full object-cover object-top drop-shadow-[0_16px_16px_rgba(15,30,61,0.25)] lg:h-[min(52vh,470px)] lg:w-auto lg:object-contain"
          />
        </div>

        {/* Kartu form */}
        <main className="relative z-10 -mt-10 w-full max-w-[460px] lg:mt-0 lg:max-w-[520px]">
          <div aria-hidden="true" className="absolute inset-0 translate-x-3 translate-y-3 rounded-3xl bg-[#1E3A8A]/15" />
          <div className="relative rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_30px_60px_-24px_rgba(15,30,61,0.35)] sm:p-8 lg:py-9 lg:pl-24 lg:pr-10">
            <img
              src={LOGO.kiri}
              alt="PT. Sabda Duta Paramitha"
              className="mb-6 h-10 w-auto"
              width={165}
              height={44}
            />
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
                      className="shrink-0 cursor-pointer text-slate-500 hover:text-slate-700"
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
                  <label className="flex cursor-pointer select-none items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-4 w-4 accent-[#1E3A8A]"
                    />
                    Ingat saya
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfo('Untuk reset password, hubungi Admin Teknis PT. Sabda Duta Paramitha.');
                    }}
                    className="cursor-pointer font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Lupa password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1E3A8A] text-sm font-bold text-white shadow-[0_2px_0_0_#0F1E3D] transition hover:bg-[#1B3478] active:translate-y-px active:shadow-none disabled:opacity-60"
                >
                  {busy ? 'Memeriksa…' : 'Masuk'}
                </button>
              </form>
            </div>

            <p className="mt-6 text-center text-sm text-slate-600">
              Belum punya akun? <span className="font-semibold text-[#1E3A8A]">Hubungi admin</span>
            </p>
          </div>
        </main>
      </div>

      <p className="mt-10 text-center text-xs text-slate-500">
        Design by <span className="font-semibold text-slate-600">Bagus Indra</span>
      </p>
    </div>
  );
}
