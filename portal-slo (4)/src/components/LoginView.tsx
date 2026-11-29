import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, User } from 'lucide-react';
import { Inspector, UserSession } from '../types/portal';
import { verifyLogin } from '../services/accountApi';
import { LOGO } from '../constants/logos';
import { LoginDiagram, LoginDiagramMini, type DiagramLevel } from './LoginDiagram';

interface LoginViewProps {
  inspectors: Inspector[];
  onPortalLogin: (session: UserSession) => void;
  authError: string | null;
}

const REMEMBER_KEY = 'portal-slo-remember-user';

const fieldWrap =
  'flex items-center gap-2.5 h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-slate-800 transition focus-within:border-[#1E3A8A] focus-within:ring-4 focus-within:ring-[#1E3A8A]/15';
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
  /** Naik tiap gagal masuk, supaya animasi pemutus trip diputar ulang. */
  const [tripKey, setTripKey] = useState(0);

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
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Coba lagi.');
      setTripKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const shownError = error || authError;

  // Seberapa jauh diagram menyala: username terisi, lalu password terisi, lalu proses masuk.
  const level: DiagramLevel = busy ? 3 : username.trim() ? (password ? 2 : 1) : 0;

  return (
    <div className="min-h-dvh w-full bg-[#F4F6FA] font-sans lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Panel diagram: header ringkas di HP, panel penuh di layar lebar */}
      <aside className="bg-[#0B1221] text-white lg:flex lg:min-h-dvh lg:flex-col lg:justify-between lg:px-12 lg:py-12 xl:px-16">
        <div className="px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-5 lg:p-0">
          <LoginDiagramMini
            key={`m${tripKey}`}
            level={level}
            busy={busy}
            className={`mx-auto block h-14 w-full max-w-sm lg:hidden ${tripKey > 0 && !busy ? 'sld-trip' : ''}`}
          />
          <h2 className="hidden max-w-lg font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.02em] text-white lg:block xl:text-5xl">
            Dari surat tugas sampai SLO terbit.
          </h2>
          <p className="mt-4 hidden max-w-md text-base leading-relaxed text-slate-300 lg:block">
            Setiap pekerjaan inspeksi tercatat dan terpantau dalam satu alur, di HP maupun di komputer.
          </p>
        </div>

        <LoginDiagram
          key={`d${tripKey}`}
          level={level}
          busy={busy}
          className={`mx-auto hidden h-[min(52vh,520px)] w-auto lg:block ${tripKey > 0 && !busy ? 'sld-trip' : ''}`}
        />

        {/* Kotak judul gambar teknik */}
        <dl className="hidden max-w-md grid-cols-2 border border-white/15 text-sm lg:grid">
          <div className="border-r border-white/15 px-3.5 py-2.5">
            <dt className="text-xs text-slate-400">Gambar</dt>
            <dd className="mt-0.5 font-semibold text-white">Diagram satu garis</dd>
          </div>
          <div className="px-3.5 py-2.5">
            <dt className="text-xs text-slate-400">Pemilik</dt>
            <dd className="mt-0.5 font-semibold text-white">PT. Sabda Duta Paramitha</dd>
          </div>
        </dl>
      </aside>

      {/* Form */}
      <main className="flex min-h-[calc(100dvh-6rem)] flex-col items-center justify-center px-5 py-8 lg:min-h-dvh lg:px-10">
        <div className="w-full max-w-[400px]">
          <img
            src={LOGO.kiri}
            alt="PT. Sabda Duta Paramitha"
            className="mb-8 h-11 w-auto"
            width={165}
            height={44}
          />
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.02em] text-slate-900">
            Masuk ke Portal SLO
          </h1>
          <p className="mb-6 mt-2 text-base text-slate-600">
            Gunakan username dan password dari Admin.
          </p>

          {shownError && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {shownError}
            </div>
          )}
          {info && (
            <div role="status" className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm font-medium text-sky-800">
              {info}
            </div>
          )}

          <form onSubmit={handlePortalSubmit} className="space-y-4" autoComplete="on">
            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Username
              </label>
              <div className={fieldWrap}>
                <User className="h-4 w-4 shrink-0 text-slate-500" />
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
                Password
              </label>
              <div className={fieldWrap}>
                <Lock className="h-4 w-4 shrink-0 text-slate-500" />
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
                  className="h-4 w-4 accent-[#0F1E3D]"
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
              className="flex h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-yellow-400 text-base font-bold text-[#0F1E3D] shadow-[0_2px_0_0_#CA9A04] transition hover:bg-yellow-300 active:translate-y-px active:shadow-none disabled:opacity-60"
            >
              {busy ? 'Memeriksa…' : 'Masuk'}
            </button>
          </form>

          <p className="mt-6 text-sm text-slate-600">
            Akun dikelola Admin Teknis. Belum punya akun? Hubungi admin.
          </p>
        </div>
        <p className="mt-10 text-center text-xs text-slate-500">
          Design by <span className="font-semibold text-slate-600">Bagus Indra</span>
        </p>
      </main>
    </div>
  );
}
