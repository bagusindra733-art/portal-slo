import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, RefreshCw, X } from 'lucide-react';

interface Props {
  jenis: 'masuk' | 'pulang';
  onClose: () => void;
  /** Dipanggil dengan foto JPEG yang sudah dikompres setelah pengguna memilih "Pakai foto". */
  onSelesai: (foto: Blob) => void;
}

const SISI_MAKS = 640; // piksel, sisi terpanjang
const BYTE_MAKS = 200 * 1024;

const jadiBlob = (canvas: HTMLCanvasElement, q: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));

/** Kamera depan langsung (tanpa pilihan galeri) untuk selfie absensi. */
export function SelfieModal({ jenis, onClose, onSelesai }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [siap, setSiap] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [memproses, setMemproses] = useState(false);
  const [hasil, setHasil] = useState<{ blob: Blob; url: string } | null>(null);

  const matikanKamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let aktif = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setGalat('Kamera tidak tersedia di perangkat atau browser ini.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      .then((stream) => {
        if (!aktif) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setSiap(true);
      })
      .catch(() => {
        if (aktif) setGalat('Izin kamera ditolak atau kamera tidak bisa dibuka. Aktifkan izin Kamera untuk Portal SLO di pengaturan HP/browser, lalu coba lagi.');
      });
    return () => {
      aktif = false;
      matikanKamera();
    };
  }, [matikanKamera]);

  // Bebaskan URL pratinjau.
  useEffect(() => () => { if (hasil) URL.revokeObjectURL(hasil.url); }, [hasil]);

  const ambil = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) {
      setGalat('Kamera belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }
    setMemproses(true);
    try {
      const skala = Math.min(1, SISI_MAKS / Math.max(v.videoWidth, v.videoHeight));
      const w = Math.round(v.videoWidth * skala);
      const h = Math.round(v.videoHeight * skala);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      // Cermin, sama seperti pratinjau selfie.
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(v, 0, 0, w, h);

      let q = 0.75;
      let blob = await jadiBlob(canvas, q);
      while (blob && blob.size > BYTE_MAKS && q > 0.35) {
        q -= 0.1;
        blob = await jadiBlob(canvas, q);
      }
      if (!blob) throw new Error('blob');
      setHasil({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setGalat('Foto gagal diambil. Coba lagi.');
    } finally {
      setMemproses(false);
    }
  };

  const ulangi = () => {
    setHasil(null);
    setGalat(null);
  };

  const tutup = () => {
    matikanKamera();
    onClose();
  };

  const pakai = () => {
    if (!hasil) return;
    matikanKamera();
    onSelesai(hasil.blob);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Selfie absensi">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-slate-900">Selfie {jenis === 'masuk' ? 'Absen Masuk' : 'Absen Pulang'}</h3>
          </div>
          <button type="button" onClick={tutup} aria-label="Tutup" className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-900 rounded-xl overflow-hidden aspect-[3/4] max-h-[55vh] mx-auto flex items-center justify-center">
          {hasil ? (
            <img src={hasil.url} alt="Pratinjau selfie" className="w-full h-full object-cover" />
          ) : (
            <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover -scale-x-100" />
          )}
        </div>

        {galat ? (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700 leading-relaxed">{galat}</p>
        ) : (
          <p className="mt-3 text-xs text-slate-600 leading-relaxed">
            {hasil ? 'Pastikan wajah terlihat jelas, lalu pilih "Pakai foto".' : 'Hadapkan wajah ke kamera depan, lalu ambil foto.'}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          {hasil ? (
            <>
              <button type="button" onClick={ulangi} className="inline-flex items-center justify-center gap-1.5 px-4 h-11 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Ulangi
              </button>
              <button type="button" onClick={pakai} className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-xl bg-[#0F1E3D] text-yellow-300 text-xs font-bold hover:bg-[#172F63] cursor-pointer">
                <Check className="w-4 h-4" aria-hidden="true" /> Pakai foto
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void ambil()}
              disabled={!siap || memproses || !!galat}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-11 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {memproses ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Camera className="w-4 h-4" aria-hidden="true" />}
              Ambil foto
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
