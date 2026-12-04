import { PortalAccount } from '../types/portal';
import { simpanFotoLokal } from '../utils/fotoProfil';
import { AUTH_BACKEND, DB_BACKEND, FILES_BACKEND, FILES_GAS_FALLBACK } from './backendConfig';
import {
  sbAccessToken,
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
  sbSessionValid,
  sbSetFoto,
  sbWatchSignedOut,
  type SbDbReply,
} from './supabaseBackend';

const useSbAuth = AUTH_BACKEND === 'supabase';
const useSbFiles = FILES_BACKEND === 'supabase';
const useSbDb = DB_BACKEND === 'supabase';

/**
 * Semua akses server lewat file ini. Saklar di backendConfig.ts menentukan backend tiap domain:
 * akun (Fase 1), dokumen (Fase 2), dan database proyek (Fase 3: putDb/getDb/dbInfo) bisa di Supabase.
 * Selama ada domain yang masih di Apps Script, Apps Script menerima token Supabase (lihat supabaseSession_ di Code.gs).
 */

/** URL Web App Google Apps Script (lihat PANDUAN_AKUN_SHEET.md). Diisi lewat VITE_LOGIN_API_URL. */
const LOGIN_API_URL = ((import.meta.env.VITE_LOGIN_API_URL as string | undefined) || '').trim();

const TOKEN_KEY = 'slo_session_token';

/** Token sesi hasil login. Disimpan di sessionStorage: bertahan saat refresh, hilang saat tab ditutup / logout. */
let sessionToken: string | null = (() => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
})();

const setToken = (t: string | null): void => {
  sessionToken = t;
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, t);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* abaikan */
  }
};

/** Dipanggil saat server menyatakan token tidak valid / kedaluwarsa. */
let authExpiredHandler: (() => void) | null = null;
let stopWatching: (() => void) | null = null;
export const setAuthExpiredHandler = (fn: (() => void) | null): void => {
  authExpiredHandler = fn;
  stopWatching?.();
  stopWatching = null;
  // Supabase: sesi yang berakhir sendiri (token tak bisa diperbarui, dicabut) juga mengembalikan ke halaman login.
  if (fn && useSbAuth) {
    try {
      stopWatching = sbWatchSignedOut(() => authExpiredHandler?.());
    } catch {
      /* Supabase belum dikonfigurasi: kesalahan akan muncul saat login */
    }
  }
};

export const hasSessionToken = (): boolean => (useSbAuth ? sbHasSession() : Boolean(sessionToken));
export const clearSessionToken = (): void => {
  if (useSbAuth) void sbLogout();
  else setToken(null);
};

/** Akhiri sesi di server (token dihapus), lalu bersihkan token di memori. Tidak melempar error. */
export async function serverLogout(): Promise<void> {
  if (useSbAuth) return sbLogout();
  const token = sessionToken;
  setToken(null);
  if (!token) return;
  try {
    await callApi({ action: 'logout', token }, 8000);
  } catch {
    /* abaikan: token tetap kedaluwarsa sendiri */
  }
}

export class ApiAuthError extends Error {}
/** Server menolak karena perubahan di luar hak peran pengguna. */
export class ApiForbiddenError extends Error {}

interface ApiReply {
  ok?: boolean;
  error?: string;
  code?: string;
  account?: PortalAccount;
  accounts?: ManagedAccount[];
  password?: string;
  token?: string;
  file?: unknown;
  state?: string;
  updatedAt?: string;
  updatedBy?: string;
  folderUrl?: string;
}

/** Kirim satu permintaan ke Apps Script. Semua aksi lewat satu pintu, satu akun pemilik. */
async function callApi(body: Record<string, unknown>, timeoutMs = 20000): Promise<ApiReply> {
  if (!LOGIN_API_URL) {
    throw new Error('Server akun belum dikonfigurasi. Isi VITE_LOGIN_API_URL (lihat PANDUAN_AKUN_SHEET.md).');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // text/plain menghindari preflight CORS yang tidak didukung Apps Script
    const res = await fetch(LOGIN_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow',
      signal: ctrl.signal,
    });
    return (await res.json()) as ApiReply;
  } catch {
    throw new Error('Tidak dapat menghubungi server akun. Periksa internet dan URL Apps Script.');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Cek username & password ke tab "Akun" di Google Sheet lewat Apps Script.
 * Password dicek di sisi Google; yang kembali hanya data akun (tanpa password) dan token sesi.
 */
export async function verifyLogin(username: string, password: string): Promise<PortalAccount> {
  if (useSbAuth) return sbLogin(username, password);
  const data = await callApi({ action: 'login', username, password });
  if (!data.ok || !data.account) {
    throw new Error(data.error || 'Username atau password tidak sesuai.');
  }
  setToken(data.token || null);
  return data.account;
}

async function callWithSession(body: Record<string, unknown>, timeoutMs?: number): Promise<ApiReply> {
  const token = useSbAuth ? await sbAccessToken() : sessionToken;
  if (!token) throw new ApiAuthError('Belum login.');
  const data = await callApi({ ...body, token }, timeoutMs);
  if (!data.ok && data.code === 'AUTH' && useSbAuth) {
    // Apps Script menolak token Supabase. Sesi Supabase sendiri masih sah? Maka ini salah konfigurasi, bukan sesi habis.
    if (await sbSessionValid()) {
      throw new Error(
        'Apps Script menolak token Supabase. Periksa Script Properties SUPABASE_URL & SUPABASE_ANON_KEY dan deploy ulang Code.gs.'
      );
    }
    authExpiredHandler?.();
    throw new ApiAuthError(data.error || 'Sesi berakhir. Silakan login ulang.');
  }
  if (!data.ok && data.code === 'AUTH') {
    setToken(null);
    authExpiredHandler?.();
    throw new ApiAuthError(data.error || 'Sesi berakhir. Silakan login ulang.');
  }
  return data;
}

export interface RemoteFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  savedAt: string;
  /** Kunci subfolder di Drive: surat-tugas | surat-jalan | jsa | scan-ttd | laporan | inventaris | skttk. */
  folder?: string;
}

/** Simpan file ke Google Drive akun pemilik script. */
export async function remotePutFile(file: RemoteFile): Promise<void> {
  if (useSbFiles) return sbPutFile(file); // dokumen baru hanya ditulis ke Supabase
  const data = await callWithSession({ action: 'putFile', file }, 60000);
  if (!data.ok) throw new Error(data.error || 'Gagal menyimpan dokumen ke server.');
}

async function gasGetFile(id: string): Promise<RemoteFile | null> {
  const data = await callWithSession({ action: 'getFile', id }, 60000);
  if (data.ok && data.file) return data.file as RemoteFile;
  if (data.code === 'NOT_FOUND') return null;
  throw new Error(data.error || 'Gagal mengambil dokumen dari server.');
}

/** Ambil file dari Drive pemilik script / Supabase Storage. null bila tidak ada. */
export async function remoteGetFile(id: string): Promise<RemoteFile | null> {
  if (!useSbFiles) return gasGetFile(id);
  const found = await sbGetFile(id);
  if (found || !FILES_GAS_FALLBACK) return found;
  // Masa transisi: dokumen lama yang belum disalin ke Supabase masih dibaca dari Drive.
  try {
    return await gasGetFile(id);
  } catch {
    return null;
  }
}

export async function remoteDeleteFile(id: string): Promise<void> {
  if (useSbFiles) {
    await sbDeleteFile(id);
    if (FILES_GAS_FALLBACK) {
      try {
        await callWithSession({ action: 'deleteFile', id }); // bersihkan salinan lama di Drive (bila ada)
      } catch {
        /* abaikan: file yatim di Drive tidak mengganggu portal */
      }
    }
    return;
  }
  const data = await callWithSession({ action: 'deleteFile', id });
  if (!data.ok) throw new Error(data.error || 'Gagal menghapus dokumen di server.');
}

export class ApiNotFoundError extends Error {}
export class ApiConflictError extends Error {}

export interface RemoteDbInfo {
  updatedAt: string;
  updatedBy?: string;
  folderUrl: string;
}

/**
 * Balasan database dari Supabase -> sikap yang sama dengan Apps Script. AUTH: akun dinonaktifkan / sesi tak sah
 * (sesi yang kedaluwarsa wajar ditangani sbWatchSignedOut), jadi kembalikan ke halaman login.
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
  if (useSbDb) {
    const r = sbDbOk(await sbPutDb(state, baseUpdatedAt), 'Gagal menyimpan database ke server.');
    return { updatedAt: r.updatedAt || '', folderUrl: '' };
  }
  const data = await callWithSession(
    { action: 'putDb', state: JSON.stringify(state), baseUpdatedAt },
    60000
  );
  if (!data.ok) {
    if (data.code === 'CONFLICT') throw new ApiConflictError(data.error);
    if (data.code === 'FORBIDDEN') throw new ApiForbiddenError(data.error);
    throw new Error(data.error || 'Gagal menyimpan database ke server.');
  }
  return { updatedAt: data.updatedAt || '', folderUrl: data.folderUrl || '' };
}

/** Muat data portal dari server. */
export async function remoteGetDb<T>(): Promise<{ state: T; info: RemoteDbInfo }> {
  if (useSbDb) {
    const r = sbDbOk(await sbGetDb(), 'Gagal memuat database dari server.');
    return { state: r.state as T, info: { updatedAt: r.updatedAt || '', updatedBy: r.updatedBy, folderUrl: '' } };
  }
  const data = await callWithSession({ action: 'getDb' }, 60000);
  if (!data.ok || !data.state) {
    if (data.code === 'NOT_FOUND') throw new ApiNotFoundError(data.error);
    throw new Error(data.error || 'Gagal memuat database dari server.');
  }
  return {
    state: JSON.parse(data.state) as T,
    info: { updatedAt: data.updatedAt || '', updatedBy: data.updatedBy, folderUrl: data.folderUrl || '' },
  };
}

/** Versi terakhir di server (ringan). null bila belum ada database. */
export async function remoteDbVersion(): Promise<string | null> {
  if (useSbDb) {
    try {
      return sbDbOk(await sbDbVersion(), 'Gagal memeriksa database server.').updatedAt || '';
    } catch (err) {
      if (err instanceof ApiNotFoundError) return null;
      throw err;
    }
  }
  const data = await callWithSession({ action: 'dbInfo' });
  if (data.ok) return data.updatedAt || '';
  if (data.code === 'NOT_FOUND') return null;
  throw new Error(data.error || 'Gagal memeriksa database server.');
}

/** Akun seperti tercatat di tab "Akun" (tanpa password). Dikelola Admin Teknis. */
export interface ManagedAccount {
  username: string;
  nama: string;
  email: string;
  role: 'direktur' | 'teknis' | 'sales' | 'pjt' | 'inspektor';
  group?: string;
  inspectorId?: string;
  pjtName?: string;
  aktif: boolean;
}

const needOk = (data: ApiReply, fallback: string): void => {
  if (!data.ok) throw new Error(data.error || fallback);
};

/** Admin: daftar semua akun. */
export async function listAccounts(): Promise<ManagedAccount[]> {
  if (useSbAuth) return sbListAccounts();
  const data = await callWithSession({ action: 'listAccounts' });
  needOk(data, 'Gagal memuat daftar akun.');
  return data.accounts || [];
}

/** Admin: tambah akun baru (isNew + password) atau ubah akun yang ada. */
export async function saveAccount(
  account: ManagedAccount & { password?: string },
  isNew: boolean
): Promise<void> {
  if (useSbAuth) return sbSaveAccount(account, isNew);
  const data = await callWithSession({ action: 'saveAccount', account, isNew });
  needOk(data, 'Gagal menyimpan akun.');
}

/** Admin: reset password. Password baru (acak) dikembalikan sekali untuk disampaikan ke pengguna. */
export async function resetAccountPassword(username: string): Promise<string> {
  if (useSbAuth) return sbResetPassword(username);
  const data = await callWithSession({ action: 'resetPassword', username });
  needOk(data, 'Gagal mereset password.');
  return data.password || '';
}

/** Admin: hapus akun permanen (tidak bisa akun sendiri / Admin Teknis aktif terakhir). */
export async function deleteAccount(username: string): Promise<void> {
  if (useSbAuth) return sbDeleteAccount(username);
  const data = await callWithSession({ action: 'deleteAccount', username });
  needOk(data, 'Gagal menghapus akun.');
}

/** Semua pengguna: ganti password sendiri. */
export async function changeOwnPassword(oldPassword: string, newPassword: string): Promise<void> {
  if (useSbAuth) return sbChangePassword(oldPassword, newPassword);
  const data = await callWithSession({ action: 'changePassword', oldPassword, newPassword });
  needOk(data, 'Gagal mengganti password.');
}

/**
 * Semua pengguna: simpan atau hapus (dataUrl '') foto profil sendiri.
 * Mode Supabase -> tersimpan di server (ikut terbaca di perangkat lain). Mode Google Sheet -> hanya di browser ini.
 */
export async function saveOwnPhoto(username: string | undefined, dataUrl: string): Promise<'server' | 'perangkat'> {
  if (useSbAuth) {
    await sbSetFoto(dataUrl);
    return 'server';
  }
  simpanFotoLokal(username, dataUrl);
  return 'perangkat';
}
