import { useEffect, useState } from 'react';
import { inisialNama } from '../utils/overviewUtils';

interface AvatarProps {
  nama: string;
  fotoUrl?: string;
  /** Kelas ukuran & bingkai, mis. "w-9 h-9". */
  className?: string;
  /** Kelas ukuran teks inisial, mis. "text-xs". */
  teksClassName?: string;
}

/** Foto bulat; bila foto kosong atau gagal dimuat, tampil inisial nama. */
export function Avatar({ nama, fotoUrl, className = 'w-9 h-9', teksClassName = 'text-xs' }: AvatarProps) {
  const [gagal, setGagal] = useState(false);
  useEffect(() => setGagal(false), [fotoUrl]);

  if (fotoUrl && !gagal) {
    return (
      <img
        src={fotoUrl}
        alt={nama}
        referrerPolicy="no-referrer"
        onError={() => setGagal(true)}
        className={`${className} rounded-full object-cover bg-slate-200`}
      />
    );
  }
  // Warna latar inisial bawaan biru, kecuali teksClassName sudah menentukan sendiri (mis. "bg-white/15").
  const latar = /(^|\s)bg-/.test(teksClassName) ? '' : 'bg-blue-600';
  return (
    <span
      aria-hidden="true"
      className={`${className} ${teksClassName} ${latar} rounded-full text-white font-bold flex items-center justify-center shrink-0`}
    >
      {inisialNama(nama)}
    </span>
  );
}
