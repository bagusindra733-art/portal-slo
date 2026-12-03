import { useEffect, useState } from 'react';
import { CalendarDays, Camera } from 'lucide-react';
import type { UserSession } from '../types/portal';
import { tanggalPanjang, waktuSapaan, type WaktuSapaan } from '../utils/overviewUtils';
import { Avatar } from './Avatar';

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
  /** Bila diisi, tampil tombol kamera di foto untuk mengganti foto profil. */
  onUbahFoto?: () => void;
}

/** Sapaan di bagian atas dashboard: waktu (pagi/siang/sore/malam), tanggal, nama & peran user yang login. */
export function GreetingBanner({ nama, role, fotoUrl, onUbahFoto }: GreetingBannerProps) {
  const [now, setNow] = useState(() => new Date());

  // Perbarui tiap menit agar sapaan ikut berganti bila halaman dibiarkan terbuka.
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const waktu = waktuSapaan(now);
  const namaTampil = nama?.trim() || 'Pengguna';

  return (
    <section
      aria-label="Sapaan"
      className="order-[-2] rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-5 sm:p-6 shadow-sm text-white"
    >
      <div className="flex items-center gap-4 sm:gap-5">
        <div className="relative shrink-0">
          <Avatar
            nama={namaTampil}
            fotoUrl={fotoUrl}
            className="w-16 h-16 sm:w-20 sm:h-20 border-4 border-white/80"
            teksClassName="text-xl sm:text-2xl bg-white/15"
          />
          <span
            title="Sedang aktif"
            className="absolute bottom-0.5 right-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-400 border-2 border-white"
          />
          {onUbahFoto && (
            <button
              type="button"
              onClick={onUbahFoto}
              title="Ubah foto profil"
              aria-label="Ubah foto profil"
              className="absolute top-0 right-0 w-6 h-6 rounded-full bg-white text-blue-700 shadow flex items-center justify-center hover:bg-blue-50 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          )}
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
