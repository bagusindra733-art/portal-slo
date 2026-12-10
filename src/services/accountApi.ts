import { PortalAccount } from '../types/portal';
import {
  sbChangePassword,
  sbDbVersion,
  sbDeleteAccount,
  sbDeleteFile,
  sbGetDb,
  sbGetFile,
  sbHasSession,
  sbListAccounts,
  sbLogin,
  sbLogout,
  sbPutDb,
  sbPutFile,
  sbResetPassword,
  sbSaveAccount,
  sbSetFoto,
  sbWatchSignedOut,
  loadOwnProfile,
  type SbDbReply,
} from './supabaseBackend';

/**
 * Semua akses server lewat file ini, dan seluruhnya ke Supabase (akun, dokumen, database proyek).
 * Nama fungsi dipertahankan agar komponen yang memakainya tidak perlu diubah.
 */

/** Dipanggil saat server menyatakan sesi tidak valid / berakhir. */
let authExpiredHandler: (() => void) | null = null;
let stopWatching: (() => void) | null = null;
export const setAuthExpiredHandler = (fn: (() => void) | null): void => {
  authExpiredHandler = fn;
  stopWatching?.();
  stopWatching = null;
  // Sesi yang berakhir sendiri (token tak bisa diperbarui, dicabut) juga mengembalikan ke halaman login.
  if (fn) {
    try {
      stopWatching = sbWatchSignedOut(() => authExpiredHandler?.());
    } catch {
      /* Supabase belum dikonfigurasi: kesalahan akan muncul saat login */
    }
  }
};

export const hasSessionToken = (): boolean => sbHasSession();
export const clearSessionToken = (): void => {
  void sbLogout();
};

/** Akhiri sesi di server, lalu bersihkan sesi lokal. Tidak melempar error. */
export async function serverLogout(): Promise<void> {
  return sbLogout();
}

export class ApiAuthError extends Error {}
/** Server menolak karena perubahan di luar hak peran pengguna. */
export class ApiForbiddenError extends Error {}
export class ApiNotFoundError extends Error {}
/** Server menolak simpan (balasan AUTH) padahal akun masih login & aktif: biasanya fungsi put-db di server belum diperbarui. */
export class ApiServerRejectedError extends Error {}
export class ApiConflictError extends Error {}

/** Cek username & password lewat Supabase Auth. Yang kembali hanya data akun (tanpa password). */
export async function verifyLogin(username: string, password: string): Promise<PortalAccount> {
  return sbLogin(username, password);
}

export interface RemoteFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  savedAt: string;
  /** Kunci folder dokumen: surat-tugas | surat-jalan | jsa | scan-ttd | laporan | inventaris | skttk. */
  folder?: string;
}

/** Simpan dokumen ke Supabase Storage. */
export async function remotePutFile(file: RemoteFile): Promise<void> {
  return sbPutFile(file);
}

/** Ambil dokumen dari Supabase Storage. null bila tidak ada. */
export async function remoteGetFile(id: string): Promise<RemoteFile | null> {
  return sbGetFile(id);
}

export async function remoteDeleteFile(id: string): Promise<void> {
  await sbDeleteFile(id);
}

export interface RemoteDbInfo {
  updatedAt: string;
  updatedBy?: string;
}

/**
 * Balasan database dari Supabase. AUTH: akun dinonaktifkan / sesi tak sah (sesi yang kedaluwarsa wajar
 * ditangani sbWatchSignedOut), jadi kembalikan ke halaman login.
 */
function sbDbOk(reply: SbDbReply, fallbackMsg: string): SbDbReply {
  if (reply.ok) return reply;
  if (reply.code === 'AUTH') {
    authExpiredHandler?.();
    throw new ApiAuthError(reply.error || 'Sesi berakhir. Silakan login ulang.');
  }
  if (reply.code === 'CONFLICT') throw new ApiConflictError(reply.error);
  if (reply.code === 'FORBIDDEN') throw new ApiForbiddenError(reply.error);
  if (reply.code === 'NOT_FOUND') throw new ApiNotFoundError(reply.error);
  throw new Error(reply.error || fallbackMsg);
}

/** Simpan seluruh data portal ke server. baseUpdatedAt = versi server yang terakhir dibaca ('' bila belum ada). */
export async function remotePutDb(state: unknown, baseUpdatedAt: string): Promise<RemoteDbInfo> {
  const reply = await sbPutDb(state, baseUpdatedAt);
  if (!reply.ok && reply.code === 'AUTH') {
    // Jangan langsung logout: periksa dulu apakah sesi & akun memang bermasalah.
    // Bila sesi masih sah dan akun aktif, yang menolak adalah server (mis. fungsi put-db belum mengenal peran ini).
    let profil: Awaited<ReturnType<typeof loadOwnProfile>> = null;
    try {
      profil = await loadOwnProfile();
    } catch {
      profil = null;
    }
    if (profil && profil.aktif) {
      throw new ApiServerRejectedError(
        `Server menolak penyimpanan untuk peran "${profil.role}" (sesi Anda masih sah). ` +
          'Perubahan belum tersimpan — hubungi Admin untuk memperbarui fungsi put-db di Supabase.'
      );
    }
  }
  const r = sbDbOk(reply, 'Gagal menyimpan database ke server.');
  return { updatedAt: r.updatedAt || '' };
}

/** Muat data portal dari server. */
export async function remoteGetDb<T>(): Promise<{ state: T; info: RemoteDbInfo }> {
  const r = sbDbOk(await sbGetDb(), 'Gagal memuat database dari server.');
  return { state: r.state as T, info: { updatedAt: r.updatedAt || '', updatedBy: r.updatedBy } };
}

/** Versi terakhir di server (ringan). null bila belum ada database. */
export async function remoteDbVersion(): Promise<string | null> {
  try {
    return sbDbOk(await sbDbVersion(), 'Gagal memeriksa database server.').updatedAt || '';
  } catch (err) {
    if (err instanceof ApiNotFoundError) return null;
    throw err;
  }
}

/** Akun seperti tercatat di tabel profiles (tanpa password). Dikelola Admin Teknis. */
export interface ManagedAccount {
  username: string;
  nama: string;
  email: string;
  role: 'direktur' | 'direktur_utama' | 'teknis' | 'sales' | 'pjt' | 'inspektor';
  group?: string;
  inspectorId?: string;
  pjtName?: string;
  aktif: boolean;
  /** Hanya saat ubah akun: username sebelum diganti (dikirim bila username diubah). */
  originalUsername?: string;
}

/** Admin: daftar semua akun. */
export async function listAccounts(): Promise<ManagedAccount[]> {
  return sbListAccounts();
}

/** Admin: tambah akun baru (isNew + password) atau ubah akun yang ada. */
export async function saveAccount(
  account: ManagedAccount & { password?: string },
  isNew: boolean
): Promise<void> {
  return sbSaveAccount(account, isNew);
}

/** Admin: reset password. Password baru (acak) dikembalikan sekali untuk disampaikan ke pengguna. */
export async function resetAccountPassword(username: string): Promise<string> {
  return sbResetPassword(username);
}

/** Admin: hapus akun permanen (tidak bisa akun sendiri / Admin Teknis aktif terakhir). */
export async function deleteAccount(username: string): Promise<void> {
  return sbDeleteAccount(username);
}

/** Semua pengguna: ganti password sendiri. */
export async function changeOwnPassword(oldPassword: string, newPassword: string): Promise<void> {
  return sbChangePassword(oldPassword, newPassword);
}

/** Semua pengguna: simpan atau hapus (dataUrl '') foto profil sendiri. Tersimpan di server. */
export async function saveOwnPhoto(_username: string | undefined, dataUrl: string): Promise<'server'> {
  await sbSetFoto(dataUrl);
  return 'server';
}
