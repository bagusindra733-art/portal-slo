import { useCallback, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  periksaApk,
  periksaPembaruanWeb,
  sudahDicobaPasangApk,
  terapkanPembaruanWeb,
  unduhDanPasangApk,
  type AppVersionInfo,
} from '../services/appUpdate';

export type FasePembaruan = 'diam' | 'memeriksa' | 'terbaru' | 'mengunduh' | 'dipasang' | 'memuat-ulang' | 'gagal' | 'apk-tidak-cocok';

/**
 * Alur "Periksa Pembaruan": cek APK (di Android) dan build web. Bila ada yang baru,
 * langsung diunduh / diterapkan tanpa langkah tambahan dari pengguna.
 */
export function usePembaruanAplikasi() {
  const [fase, setFase] = useState<FasePembaruan>('diam');
  const [persen, setPersen] = useState<number | null>(null);
  const [pesan, setPesan] = useState('');
  const [versiBaru, setVersiBaru] = useState<string | null>(null);
  const [apkTertunda, setApkTertunda] = useState<AppVersionInfo | null>(null);
  const sibuk = useRef(false);

  /** Unduh APK `info`, timpa unduhan lama, lalu buka pemasang Android. */
  const perbaruiApk = useCallback(async (info: AppVersionInfo) => {
    if (sibuk.current) return;
    sibuk.current = true;
    setVersiBaru(info.versionName || String(info.versionCode));
    setFase('mengunduh');
    setPersen(0);
    setPesan('');
    try {
      const hasil = await unduhDanPasangApk(info, setPersen);
      if (hasil === 'dibuka-di-browser') {
        setFase('diam');
        setPesan('Halaman unduhan dibuka di browser. Setelah selesai, buka berkas APK untuk memasang.');
      } else {
        setFase('dipasang');
        setPesan('Layar pemasangan Android sudah terbuka. Tekan Perbarui / Pasang untuk menimpa versi lama.');
      }
    } catch (e) {
      setFase('gagal');
      setPesan(e instanceof Error ? e.message : 'Pembaruan gagal. Coba lagi.');
    } finally {
      sibuk.current = false;
    }
  }, []);

  const periksa = useCallback(async () => {
    if (sibuk.current) return;
    sibuk.current = true;
    setFase('memeriksa');
    setPesan('');
    setPersen(null);
    setVersiBaru(null);
    setApkTertunda(null);

    const native = Capacitor.isNativePlatform();
    let apk: Awaited<ReturnType<typeof periksaApk>> = null;
    let apkGagal = false;
    let webGagal = false;
    let web: Awaited<ReturnType<typeof periksaPembaruanWeb>> = { tersedia: false, buildBaru: null };

    try {
      apk = await periksaApk();
    } catch {
      apkGagal = true;
    }
    try {
      web = await periksaPembaruanWeb();
    } catch {
      webGagal = true;
    }

    // 1) APK Android lebih baru: unduh & pasang (setelah itu aplikasi memuat web terbaru sendiri).
    if (apk?.tersedia) {
      // Sudah pernah dipasang tetapi versi terpasang tetap lama: jangan unduh ulang tanpa konfirmasi.
      if (sudahDicobaPasangApk(apk.remote.versionCode)) {
        setApkTertunda(apk.remote);
        setFase('apk-tidak-cocok');
        setPesan(
          `Versi terpasang (kode ${apk.local.versionCode}) masih lebih lama dari yang diumumkan (kode ${apk.remote.versionCode}), padahal APK terbaru sudah pernah dipasang. ` +
            'Kemungkinan berkas APK di GitHub Releases dibuat dengan versionCode lama. Bangun ulang APK dari versi terbaru lalu unggah ulang, atau turunkan versionCode di app-version.json.'
        );
        sibuk.current = false;
        return;
      }
      sibuk.current = false;
      await perbaruiApk(apk.remote);
      return;
    }
    // 2) Build web lebih baru: buang cache lama lalu muat ulang.
    if (web.tersedia) {
      setVersiBaru(web.buildBaru ? web.buildBaru.slice(0, 7) : null);
      setFase('memuat-ulang');
      setPesan('Versi baru ditemukan. Memperbarui dan memuat ulang…');
      await new Promise((r) => setTimeout(r, 900));
      await terapkanPembaruanWeb();
      return; // halaman dimuat ulang
    }

    if (webGagal && (!native || apkGagal)) {
      setFase('gagal');
      setPesan('Tidak dapat memeriksa pembaruan. Periksa koneksi internet lalu coba lagi.');
    } else {
      setFase('terbaru');
      setPesan('Aplikasi Anda sudah versi terbaru.');
    }
    sibuk.current = false;
  }, [perbaruiApk]);

  return { fase, persen, pesan, versiBaru, apkTertunda, periksa, perbaruiApk };
}
