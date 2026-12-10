import { useEffect, useState } from 'react';
import { CalendarDays, Camera, Moon, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react';
import type { UserSession } from '../types/portal';
import { tanggalPanjang, waktuSapaan, type WaktuSapaan } from '../utils/overviewUtils';
import { Avatar } from './Avatar';

type Role = UserSession['role'];

const PERAN_SINGKAT: Record<Role, string> = {
  direktur: 'Direktur',
  direktur_utama: 'Direktur Utama',
  teknis: 'Admin',
  sales: 'Marketing',
  inspektor: 'Tenaga Teknik',
  pjt: 'Penanggung Jawab Teknik',
};

const IKON_WAKTU: Record<WaktuSapaan, LucideIcon> = {
  pagi: Sunrise,
  siang: Sun,
  sore: Sunset,
  malam: Moon,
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

  const IkonWaktu = IKON_WAKTU[waktu];
  const salam = `Selamat ${waktu.charAt(0).toUpperCase() + waktu.slice(1)}`;

  return (
    <section
      aria-label="Sapaan"
      className="order-[-2] relative overflow-hidden rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,30,61,0.05),0_12px_28px_-14px_rgba(15,30,61,0.18)]"
    >
      {/* Aksen kuning logo di sisi kiri + pola titik halus di kanan: kartu terang ini sengaja kontras
          dengan panel navy di bawahnya dan dengan sidebar. */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-yellow-300 to-yellow-500" />
      <span aria-hidden="true" className="greeting-pattern pointer-events-none absolute inset-y-0 right-0 w-3/5" />

      <div className="relative flex items-center gap-4 sm:gap-5 p-5 pl-6 sm:p-6 sm:pl-8">
        <div className="shrink-0 flex flex-col items-center gap-2">
          <div className="relative">
            <Avatar
              nama={namaTampil}
              fotoUrl={fotoUrl}
              className="w-16 h-16 sm:w-20 sm:h-20 border-[3px] border-white ring-2 ring-[#0F1E3D] shadow-md"
              teksClassName="text-xl sm:text-2xl bg-[#0F1E3D]"
            />
            <span
              title="Sedang aktif"
              className="absolute bottom-0.5 right-0.5 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-500 border-2 border-white"
            />
          </div>
          {/* Tombol ubah foto di bawah foto (bukan di atasnya) agar foto tidak tertutup, terutama di HP. */}
          {onUbahFoto && (
            <button
              type="button"
              onClick={onUbahFoto}
              title="Ubah foto profil"
              aria-label="Ubah foto profil"
              className="sentuh-kecil inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 h-7 text-[11px] font-semibold text-[#0F1E3D] shadow-xs hover:bg-slate-50 cursor-pointer"
            >
              <Camera className="w-3 h-3" aria-hidden="true" />
              Ubah
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              <CalendarDays className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              {tanggalPanjang(now)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F1E3D] px-2.5 py-1 text-xs font-bold text-yellow-300">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-yellow-300" />
              {PERAN_SINGKAT[role]}
            </span>
          </div>
          <h1 className="mt-2.5 font-display text-xl sm:text-[1.75rem] leading-tight tracking-tight break-words text-[#0F1E3D]">
            <span className="font-medium text-slate-500">{salam},</span>{' '}
            <span className="font-extrabold">{namaTampil}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">{PESAN[waktu]}</p>
        </div>

        <div
          aria-hidden="true"
          className="hidden sm:flex shrink-0 w-14 h-14 items-center justify-center rounded-2xl bg-gradient-to-br from-yellow-100 to-yellow-200 text-[#0F1E3D] ring-1 ring-yellow-300/70 shadow-sm"
        >
          <IkonWaktu className="w-7 h-7" strokeWidth={1.75} />
        </div>
      </div>
    </section>
  );
}
