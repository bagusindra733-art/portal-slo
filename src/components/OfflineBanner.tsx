import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';

type Status = 'online' | 'offline' | 'kembali';

/**
 * Pita pemberitahuan koneksi. Muncul saat HP/laptop kehilangan internet dan sebentar
 * ("Tersambung kembali") saat sinyal pulih. Di HP diletakkan di atas menu bawah supaya
 * tombol menu atas tidak tertutup.
 */
export default function OfflineBanner() {
  const [status, setStatus] = useState<Status>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online'
  );
  const [memeriksa, setMemeriksa] = useState(false);
  const timer = useRef<number | null>(null);

  const bersihkanTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const tandaiOnline = useCallback(() => {
    bersihkanTimer();
    setStatus((sebelumnya) => (sebelumnya === 'offline' ? 'kembali' : sebelumnya));
    timer.current = window.setTimeout(() => setStatus('online'), 2500);
  }, []);

  const tandaiOffline = useCallback(() => {
    bersihkanTimer();
    setStatus('offline');
  }, []);

  useEffect(() => {
    window.addEventListener('online', tandaiOnline);
    window.addEventListener('offline', tandaiOffline);
    return () => {
      window.removeEventListener('online', tandaiOnline);
      window.removeEventListener('offline', tandaiOffline);
      bersihkanTimer();
    };
  }, [tandaiOnline, tandaiOffline]);

  /** Cek nyata ke server sendiri: menangkap kasus tersambung Wi-Fi tapi tanpa internet. */
  const cobaLagi = async () => {
    setMemeriksa(true);
    try {
      const res = await fetch(`/?cek=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
      if (res.ok) tandaiOnline();
      else tandaiOffline();
    } catch {
      tandaiOffline();
    } finally {
      setMemeriksa(false);
    }
  };

  if (status === 'online') return null;

  const offline = status === 'offline';
  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed inset-x-3 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-[70] lg:inset-x-auto lg:bottom-4 lg:left-4 lg:max-w-md"
    >
      <div
        className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm shadow-lg ${
          offline ? 'bg-amber-100 text-amber-950 ring-1 ring-amber-300' : 'bg-emerald-100 text-emerald-950 ring-1 ring-emerald-300'
        }`}
      >
        {offline ? <WifiOff className="h-5 w-5 shrink-0" aria-hidden /> : <Wifi className="h-5 w-5 shrink-0" aria-hidden />}
        <p className="min-w-0 flex-1">
          {offline
            ? 'Tidak ada koneksi internet. Perubahan belum bisa disimpan sampai tersambung lagi.'
            : 'Tersambung kembali.'}
        </p>
        {offline && (
          <button
            type="button"
            onClick={cobaLagi}
            disabled={memeriksa}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${memeriksa ? 'animate-spin' : ''}`} aria-hidden />
            Coba lagi
          </button>
        )}
      </div>
    </div>
  );
}
