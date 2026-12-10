import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';

export interface AppVersionInfo {
  versionCode: number;
  versionName?: string;
  downloadUrl?: string;
  releaseUrl?: string;
  /** Tautan langsung ke berkas .apk (opsional; bila kosong dicari dari releaseUrl / downloadUrl). */
  apkUrl?: string;
  releaseNotes?: string;
}

export function isNewerVersion(localVersionCode: number, remoteVersionCode: number): boolean {
  return Number.isFinite(localVersionCode)
    && Number.isFinite(remoteVersionCode)
    && remoteVersionCode > localVersionCode;
}

/* ------------------------------------------------------------------ */
/* Identitas versi yang sedang berjalan                                */
/* ------------------------------------------------------------------ */

/** ID build web yang sedang dipakai (diisi saat `vite build`; "dev" saat pengembangan). */
export const BUILD_ID: string = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';
const NAMA_VERSI_WEB: string = typeof __APP_VERSION_NAME__ !== 'undefined' ? __APP_VERSION_NAME__ : '';
const KODE_VERSI_WEB: number = typeof __APP_VERSION_CODE__ !== 'undefined' ? __APP_VERSION_CODE__ : 0;

export interface VersiTerpasang {
  platform: 'Android' | 'Web';
  nama: string;
  kode: number | null;
  build: string;
}

/** Versi yang terpasang di perangkat ini (APK di Android, atau build web di browser). */
export async function versiTerpasang(): Promise<VersiTerpasang> {
  if (Capacitor.isNativePlatform()) {
    try {
      const info = await App.getInfo();
      const kode = Number.parseInt(info.build, 10);
      return { platform: 'Android', nama: info.version, kode: Number.isFinite(kode) ? kode : null, build: BUILD_ID };
    } catch {
      /* jatuh ke info web */
    }
  }
  return { platform: 'Web', nama: NAMA_VERSI_WEB || '-', kode: KODE_VERSI_WEB || null, build: BUILD_ID };
}

/* ------------------------------------------------------------------ */
/* Metadata versi (public/app-version.json)                            */
/* ------------------------------------------------------------------ */

async function ambilMetadataVersi(): Promise<AppVersionInfo> {
  const response = await fetch(`${import.meta.env.BASE_URL}app-version.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Metadata versi gagal dimuat (${response.status})`);

  const remote = (await response.json()) as Partial<AppVersionInfo>;
  const remoteVersionCode = Number(remote.versionCode);
  if (!Number.isFinite(remoteVersionCode)) throw new Error('Metadata versi tidak valid');

  const teks = (v: unknown) => (typeof v === 'string' ? v : undefined);
  return {
    versionCode: remoteVersionCode,
    versionName: teks(remote.versionName),
    downloadUrl: teks(remote.downloadUrl),
    releaseUrl: teks(remote.releaseUrl),
    apkUrl: teks(remote.apkUrl),
    releaseNotes: teks(remote.releaseNotes),
  };
}

export interface StatusApk {
  local: AppVersionInfo;
  remote: AppVersionInfo;
  tersedia: boolean;
}

/** Bandingkan APK terpasang dengan metadata terbaru. `null` bila bukan aplikasi Android. */
export async function periksaApk(): Promise<StatusApk | null> {
  if (!Capacitor.isNativePlatform()) return null;

  const localInfo = await App.getInfo();
  const localVersionCode = Number.parseInt(localInfo.build, 10);
  if (!Number.isFinite(localVersionCode)) return null;

  const remote = await ambilMetadataVersi();
  return {
    local: { versionCode: localVersionCode, versionName: localInfo.version },
    remote,
    tersedia: isNewerVersion(localVersionCode, remote.versionCode),
  };
}

/** Dipakai saat aplikasi dibuka: hanya mengembalikan data bila ada APK yang lebih baru. */
export async function checkForApkUpdate(): Promise<{ local: AppVersionInfo; remote: AppVersionInfo } | null> {
  const status = await periksaApk();
  if (!status || !status.tersedia) return null;
  return { local: status.local, remote: status.remote };
}

/* ------------------------------------------------------------------ */
/* Pembaruan web (berlaku di browser dan di dalam aplikasi Android)    */
/* ------------------------------------------------------------------ */

/** Ada build baru bila ID build di server berbeda dengan yang sedang dipakai. */
export function adaBuildBaru(buildLokal: string, buildServer: string | null | undefined): boolean {
  if (!buildServer || buildLokal === 'dev') return false;
  return buildServer !== buildLokal;
}

export async function periksaPembaruanWeb(): Promise<{ tersedia: boolean; buildBaru: string | null }> {
  if (BUILD_ID === 'dev') return { tersedia: false, buildBaru: null };
  const response = await fetch(`${import.meta.env.BASE_URL}build-info.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Info build gagal dimuat (${response.status})`);
  const data = (await response.json()) as { buildId?: unknown };
  const buildBaru = typeof data.buildId === 'string' ? data.buildId : null;
  return { tersedia: adaBuildBaru(BUILD_ID, buildBaru), buildBaru };
}

/** Buang cache lama lalu muat ulang agar file web terbaru menimpa yang lama. */
export async function terapkanPembaruanWeb(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const daftar = await navigator.serviceWorker.getRegistrations();
      await Promise.all(daftar.map((r) => r.unregister()));
    }
  } catch {
    /* abaikan */
  }
  try {
    if ('caches' in window) {
      const kunci = await caches.keys();
      await Promise.all(kunci.map((k) => caches.delete(k)));
    }
  } catch {
    /* abaikan */
  }
  window.location.reload();
}

/* ------------------------------------------------------------------ */
/* Pembaruan APK: unduh -> timpa berkas lama -> buka pemasang Android  */
/* ------------------------------------------------------------------ */

interface ApkInstallerPlugin {
  install(options: { path: string }): Promise<void>;
}
const ApkInstaller = registerPlugin<ApkInstallerPlugin>('ApkInstaller');

const BERKAS_UPDATE = 'update/portal-slo-update.apk';
const UKURAN_APK_MIN = 100_000; // di bawah ini hampir pasti unduhan rusak / halaman galat

/** Tautan langsung ke berkas .apk, atau undefined bila hanya ada halaman rilis. */
export function urlApkLangsung(info: AppVersionInfo): string | undefined {
  const calon = [info.apkUrl, info.releaseUrl, info.downloadUrl];
  return calon.find((u): u is string => typeof u === 'string' && /^https:\/\/.+\.apk(\?.*)?$/i.test(u));
}

export function persenUnduh(bytes: number, total: number): number | null {
  if (!Number.isFinite(bytes) || !Number.isFinite(total) || total <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((bytes / total) * 100)));
}

export type HasilPembaruanApk = 'installer-dibuka' | 'dibuka-di-browser';

/* ------------------------------------------------------------------ */
/* Pengaman "unduh berulang": ingat APK yang sudah pernah dipasangkan  */
/* ------------------------------------------------------------------ */

const KUNCI_PERCOBAAN = 'portal-slo:apk-percobaan';
/** Berubah setiap aplikasi dijalankan ulang (Android mematikan proses saat APK ditimpa). */
const ID_SESI = Date.now().toString(36);

export interface RekamPercobaanApk {
  kode: number;
  sesi: string;
}

/**
 * True bila APK versi `kodeRemote` sudah pernah dibuka di pemasang, aplikasi sudah dijalankan ulang
 * sesudahnya, tetapi versi terpasang tetap lebih lama. Artinya berkas APK di server tidak punya
 * versionCode yang dijanjikan app-version.json, dan mengunduh lagi hanya mengulang masalah yang sama.
 */
export function apkSudahDicoba(rekam: RekamPercobaanApk | null, kodeRemote: number, sesiSekarang: string): boolean {
  return !!rekam && rekam.kode === kodeRemote && rekam.sesi !== sesiSekarang;
}

export function bacaPercobaanApk(): RekamPercobaanApk | null {
  try {
    const mentah = localStorage.getItem(KUNCI_PERCOBAAN);
    if (!mentah) return null;
    const v = JSON.parse(mentah) as Partial<RekamPercobaanApk>;
    return typeof v.kode === 'number' && typeof v.sesi === 'string' ? { kode: v.kode, sesi: v.sesi } : null;
  } catch {
    return null;
  }
}

function catatPercobaanApk(kode: number): void {
  try {
    localStorage.setItem(KUNCI_PERCOBAAN, JSON.stringify({ kode, sesi: ID_SESI } satisfies RekamPercobaanApk));
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

export function sudahDicobaPasangApk(kodeRemote: number): boolean {
  return apkSudahDicoba(bacaPercobaanApk(), kodeRemote, ID_SESI);
}

/**
 * Mengunduh APK terbaru ke cache perangkat (berkas bernama tetap, jadi unduhan lama selalu tertimpa),
 * lalu membuka pemasang Android. Android tetap meminta konfirmasi pengguna sebelum aplikasi ditimpa.
 * Pada APK lama yang belum punya komponen pemasang, jatuh ke cara lama: buka tautan unduhan.
 */
export async function unduhDanPasangApk(
  info: AppVersionInfo,
  onProgress?: (persen: number | null) => void
): Promise<HasilPembaruanApk> {
  const url = urlApkLangsung(info);
  if (!url || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('ApkInstaller')) {
    openApkDownload(info);
    return 'dibuka-di-browser';
  }

  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const opsi = { path: BERKAS_UPDATE, directory: Directory.Cache };

  try {
    await Filesystem.deleteFile(opsi); // singkirkan unduhan lama (bila ada)
  } catch {
    /* belum ada */
  }

  onProgress?.(0);
  const pendengar = await Filesystem.addListener('progress', (p) => {
    if (p.url === url) onProgress?.(persenUnduh(p.bytes, p.contentLength));
  });
  try {
    await Filesystem.downloadFile({ url, ...opsi, recursive: true, progress: true });
  } catch {
    throw new Error('Unduhan gagal. Periksa koneksi internet lalu coba lagi.');
  } finally {
    await pendengar.remove();
  }

  const { size } = await Filesystem.stat(opsi);
  if (!(size >= UKURAN_APK_MIN)) {
    try {
      await Filesystem.deleteFile(opsi);
    } catch {
      /* abaikan */
    }
    throw new Error('Berkas pembaruan tidak lengkap. Coba lagi beberapa saat lagi.');
  }
  onProgress?.(100);

  const { uri } = await Filesystem.getUri(opsi);
  try {
    catatPercobaanApk(info.versionCode);
    await ApkInstaller.install({ path: uri.replace(/^file:\/\//, '') });
  } catch (e) {
    const kode = (e as { code?: string } | null)?.code;
    if (kode === 'IZIN_PASANG') {
      throw new Error('Izinkan Portal SLO memasang aplikasi pada layar pengaturan yang terbuka, lalu kembali dan tekan Periksa Pembaruan lagi.');
    }
    throw new Error('Pemasang Android tidak dapat dibuka. Coba lagi atau unduh APK secara manual.');
  }
  return 'installer-dibuka';
}

/** Cara lama / cadangan: buka tautan unduhan di browser perangkat. */
export function openApkDownload(info: AppVersionInfo): void {
  const url = urlApkLangsung(info) || info.downloadUrl || info.releaseUrl;
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}
