import { Capacitor } from '@capacitor/core';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';

/**
 * Login sidik jari — hanya aktif di aplikasi Android (APK). Di website semua fungsi
 * di sini mengembalikan "tidak tersedia", jadi tampilan website tidak berubah.
 *
 * Username + password disimpan terenkripsi di Android Keystore (bukan di localStorage).
 * Sebelum dibaca, pengguna wajib lolos sidik jari. Hanya satu akun per perangkat.
 */

/** Nama "server" untuk penyimpanan kredensial di Keystore. */
const SERVER = 'portal-slo.sabdaduta';
/** Penanda ringan (tanpa password) bahwa sidik jari sudah diaktifkan, berisi username-nya. */
const FLAG_KEY = 'portal-slo-bio-user';

export class BiometricError extends Error {}

function nativePluginReady(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('NativeBiometric');
  } catch {
    return false;
  }
}

/** True bila ini aplikasi Android dan HP punya sidik jari yang sudah terdaftar. */
export async function biometricSupported(): Promise<boolean> {
  if (!nativePluginReady()) return false;
  try {
    const r = await NativeBiometric.isAvailable({ useFallback: false });
    return Boolean(r.isAvailable);
  } catch {
    return false;
  }
}

/** Username yang sudah diaktifkan untuk sidik jari di HP ini, atau null. */
export function biometricUser(): string | null {
  try {
    return localStorage.getItem(FLAG_KEY) || null;
  } catch {
    return null;
  }
}

function setFlag(username: string | null): void {
  try {
    if (username) localStorage.setItem(FLAG_KEY, username);
    else localStorage.removeItem(FLAG_KEY);
  } catch {
    /* penyimpanan tidak tersedia: abaikan */
  }
}

async function askFingerprint(reason: string): Promise<void> {
  try {
    await NativeBiometric.verifyIdentity({
      reason,
      title: 'Portal SLO',
      subtitle: 'Verifikasi sidik jari',
      negativeButtonText: 'Pakai password',
      useFallback: false,
      maxAttempts: 3,
    });
  } catch {
    throw new BiometricError('Sidik jari tidak cocok atau dibatalkan. Silakan masuk dengan password.');
  }
}

/** Simpan username + password setelah pengguna memverifikasi sidik jari. */
export async function enableBiometric(username: string, password: string): Promise<void> {
  await askFingerprint('Aktifkan login sidik jari untuk Portal SLO');
  try {
    await NativeBiometric.setCredentials({ username, password, server: SERVER });
  } catch {
    throw new BiometricError('Gagal menyimpan data login dengan aman di HP ini.');
  }
  setFlag(username);
}

/** Hapus data login dari HP ini (dipakai saat dimatikan, atau password sudah berubah). */
export async function disableBiometric(): Promise<void> {
  setFlag(null);
  if (!nativePluginReady()) return;
  try {
    await NativeBiometric.deleteCredentials({ server: SERVER });
  } catch {
    /* sudah tidak ada: abaikan */
  }
}

/** Minta sidik jari, lalu kembalikan username + password tersimpan. */
export async function readBiometricCredentials(): Promise<{ username: string; password: string }> {
  await askFingerprint('Masuk ke Portal SLO');
  try {
    const c = await NativeBiometric.getCredentials({ server: SERVER });
    if (!c?.username || !c?.password) throw new Error('kosong');
    return { username: c.username, password: c.password };
  } catch {
    // Data di Keystore hilang (mis. sidik jari di HP diganti): bersihkan, minta login password.
    await disableBiometric();
    throw new BiometricError('Data login sidik jari tidak ditemukan. Masuk dengan password, lalu aktifkan lagi.');
  }
}
