import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import type { UserSession } from '../types/portal';
import { inisialNama, tanggalPanjang, waktuSapaan, type WaktuSapaan } from '../utils/overviewUtils';

type Role = UserSession['role'];

const PERAN_SINGKAT: Record<Role, string> = {
  direktur: 'Direktur Utama',
  teknis: 'Admin',
  sales: 'Marketing',
  inspektor: 'Tenaga Teknik',
  pjt: 'Penanggung Jawab Teknik',
};

const PESAN: Record<WaktuSapaan, string> = {
  pagi: 'Semoga pagi Anda penuh semangat dan produktif.',
  siang: 'Semoga pekerjaan siang ini berjalan lancar.',
  sore: 'Semoga pekerjaan hari ini berjalan lancar hingga selesai.',
  malam: 'Terima kasih atas kerja keras Anda hari ini.',
};

interface GreetingBannerProps {
  nama: string;
  role: Role;
  /** Foto profil (bila ada, mis. akun Google); bila kosong atau gagal dimuat dipakai inisial nama. */
  fotoUrl?: string;
}

/** Sapaan di bagian atas dashboard: waktu (pagi/siang/sore/malam), tanggal, nama & peran user yang login. */
export function GreetingBanner({ nama, role, fotoUrl }: GreetingBannerProps) {
  const [now, setNow] = useState(() => new Date());
  const [fotoGagal, setFotoGagal] = useState(false);

  // Perbarui tiap menit agar sapaan ikut berganti bila halaman dibiarkan terbuka.
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const waktu = waktuSapaan(now);
  const tampilFoto = Boolean(fotoUrl) && !fotoGagal;
  const namaTampil = nama?.trim() || 'Pengguna';

  return (
    <section
      aria-label="Sapaan"
      className="order-[-2] rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-5 sm:p-6 shadow-sm text-white"
    >
      <div className="flex items-center gap-4 sm:gap-5">
        <div className="relative shrink-0">
          {tampilFoto ? (
            <img
              src={fotoUrl}
              alt={namaTampil}
              referrerPolicy="no-referrer"
              onError={() => setFotoGagal(true)}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-4 border-white/80 bg-white/20"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-4 border-white/80 bg-white/15 flex items-center justify-center font-display text-xl sm:text-2xl font-extrabold tracking-wide"
            >
              {inisialNama(namaTampil)}
            </div>
          )}
          <span
            title="Sedang aktif"
            className="absolute bottom-0.5 right-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-400 border-2 border-white"
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              {tanggalPanjang(now)}
            </span>
            <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
              {PERAN_SINGKAT[role]}
            </span>
          </div>
          <h1 className="mt-2 font-display text-xl sm:text-3xl font-extrabold leading-tight break-words">
            Selamat {waktu.charAt(0).toUpperCase() + waktu.slice(1)}, {namaTampil}!
          </h1>
          <p className="mt-1 text-sm text-blue-100">{PESAN[waktu]}</p>
        </div>
      </div>
    </section>
  );
}
