/**
 * Implementasi Supabase untuk akun & dokumen. Dipanggil dari accountApi.ts sesuai saklar di backendConfig.ts;
 * komponen lain tidak perlu tahu backend mana yang aktif.
 */
import type { PortalAccount } from '../types/portal';
import { AUTH_EMAIL_DOMAIN } from './backendConfig';
import { AUTH_STORAGE_KEY, getSupabase } from './supabaseClient';
import type { ManagedAccount, RemoteFile } from './accountApi';

const BAD_LOGIN = 'Username atau password tidak sesuai.';
const MIN_PASSWORD = 8;
const BUCKET = 'dokumen';
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface ProfileRow {
  id: string;
  username: string;
  nama: string;
  email: string;
  role: ManagedAccount['role'];
  grp: PortalAccount['group'];
  inspector_id: string;
  pjt_name: string;
  aktif: boolean;
  /** Foto profil (data-URL JPEG); '' bila belum ada. Kolom baru (migrasi 0005), jadi bisa tidak ada di database lama. */
  foto?: string;
}

const toEmail = (username: string) => `${username.trim().toLowerCase()}@${AUTH_EMAIL_DOMAIN}`;

/* ---------------- Sesi ---------------- */

export function sbHasSession(): boolean {
  try {
    return sessionStorage.getItem(AUTH_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

export async function sbAccessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession(); // memperbarui token bila hampir kedaluwarsa
  return data.session?.access_token ?? null;
}

/** true bila sesi Supabase masih valid menurut server. */
export async function sbSessionValid(): Promise<boolean> {
  const { data, error } = await getSupabase().auth.getUser();
  return !error && Boolean(data.user);
}

let intentionalSignOut = false;

export async function sbLogout(): Promise<void> {
  intentionalSignOut = true;
  try {
    await getSupabase().auth.signOut({ scope: 'local' }); // hanya perangkat ini, seperti logout Apps Script
  } catch {
    /* abaikan */
  } finally {
    intentionalSignOut = false;
  }
}

/** Panggil cb bila sesi berakhir bukan karena logout kita (token tidak bisa diperbarui, dicabut, dsb.). Mengembalikan fungsi berhenti. */
export function sbWatchSignedOut(cb: () => void): () => void {
  const { data } = getSupabase().auth.onAuthStateChange((event: string) => {
    if (event === 'SIGNED_OUT' && !intentionalSignOut) cb();
  });
  return () => data.subscription.unsubscribe();
}

/* ---------------- Login & akun ---------------- */

export async function loadOwnProfile(): Promise<ProfileRow | null> {
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from('profiles').select('*').eq('id', u.user.id).maybeSingle();
  return (data as ProfileRow | null) ?? null;
}

export async function sbLogin(username: string, password: string): Promise<PortalAccount> {
  const sb = getSupabase();
  const email = toEmail(username);
  let { error } = await sb.auth.signInWithPassword({ email, password });

  if (error && /invalid/i.test(`${error.code ?? ''} ${error.message}`)) {
    // Jembatan migrasi: pengguna yang belum pernah masuk ke Supabase -> cek password lama (hash dari tab "Akun").
    const bridge = await sb.functions.invoke('legacy-login', { body: { username: username.trim().toLowerCase(), password } });
    const reply = bridge.data as { ok?: boolean; error?: string } | null;
    if (reply?.ok) {
      ({ error } = await sb.auth.signInWithPassword({ email, password }));
    } else if (reply?.error && reply.error !== BAD_LOGIN) {
      throw new Error(reply.error);
    }
  }
  if (error) {
    if (/invalid/i.test(`${error.code ?? ''} ${error.message}`)) throw new Error(BAD_LOGIN);
    throw new Error('Tidak dapat menghubungi server akun. Periksa internet dan konfigurasi Supabase.');
  }

  const p = await loadOwnProfile();
  if (!p || !p.aktif) {
    await sbLogout();
    throw new Error(BAD_LOGIN);
  }
  return {
    id: `acc-${p.username}`,
    username: p.username,
    name: p.nama || p.username,
    email: p.email,
    role: p.role,
    group: p.grp,
    ...(p.inspector_id ? { inspectorId: p.inspector_id } : {}),
    ...(p.pjt_name ? { pjtName: p.pjt_name } : {}),
    ...(p.foto ? { photoURL: p.foto } : {}),
  };
}

/** Simpan / hapus (dataUrl '') foto profil milik sendiri lewat fungsi database set_my_foto (migrasi 0005). */
export async function sbSetFoto(dataUrl: string): Promise<void> {
  const { error } = await getSupabase().rpc('set_my_foto', { p_foto: dataUrl });
  if (!error) return;
  if (error.code === 'PGRST202' || error.code === '42883') {
    throw new Error('Fitur foto profil belum aktif di server. Jalankan migrasi 0005_foto_profil.sql di Supabase.');
  }
  if (error.code === '42501') throw new Error('Akun Anda tidak berwenang mengubah foto.');
  throw new Error('Gagal menyimpan foto. Periksa internet lalu coba lagi.');
}

export async function sbChangePassword(oldPw: string, newPw: string): Promise<void> {
  if (newPw.length < MIN_PASSWORD) throw new Error(`Password baru minimal ${MIN_PASSWORD} karakter.`);
  if (newPw === oldPw) throw new Error('Password baru harus berbeda dari password lama.');
  const sb = getSupabase();
  const { data: u } = await sb.auth.getUser();
  if (!u.user?.email) throw new Error('Sesi berakhir. Silakan login ulang.');
  // Password lama wajib benar: verifikasi dengan login ulang (dibatasi laju oleh Supabase Auth)
  const { error: chk } = await sb.auth.signInWithPassword({ email: u.user.email, password: oldPw });
  if (chk) throw new Error('Password lama tidak sesuai.');
  const { error } = await sb.auth.updateUser({ password: newPw });
  if (error) throw new Error('Gagal mengganti password.');
}

const toManaged = (p: ProfileRow): ManagedAccount => ({
  username: p.username,
  nama: p.nama,
  email: p.email,
  role: p.role,
  group: p.grp,
  inspectorId: p.inspector_id,
  pjtName: p.pjt_name,
  aktif: p.aktif,
});

export async function sbListAccounts(): Promise<ManagedAccount[]> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id, username, nama, email, role, grp, inspector_id, pjt_name, aktif')
    .order('username');
  if (error) throw new Error('Gagal memuat daftar akun.');
  return (data as ProfileRow[]).map(toManaged);
}

async function callAdmin(body: Record<string, unknown>): Promise<{ ok?: boolean; error?: string; password?: string }> {
  const { data, error } = await getSupabase().functions.invoke('admin-accounts', { body });
  if (error && !data) throw new Error('Tidak dapat menghubungi server akun.');
  return (data ?? {}) as { ok?: boolean; error?: string; password?: string };
}

export async function sbSaveAccount(account: ManagedAccount & { password?: string }, isNew: boolean): Promise<void> {
  const r = await callAdmin({ action: 'save', account, isNew });
  if (!r.ok) throw new Error(r.error || 'Gagal menyimpan akun.');
}

export async function sbResetPassword(username: string): Promise<string> {
  const r = await callAdmin({ action: 'reset', username });
  if (!r.ok) throw new Error(r.error || 'Gagal mereset password.');
  return r.password || '';
}

export async function sbDeleteAccount(username: string): Promise<void> {
  const r = await callAdmin({ action: 'delete', username });
  if (!r.ok) throw new Error(r.error || 'Gagal menghapus akun.');
}

/* ---------------- Dokumen ---------------- */

const KNOWN_FOLDERS = new Set(['surat-tugas', 'surat-jalan', 'jsa', 'scan-ttd', 'laporan', 'inventaris', 'skttk', 'sales-order']);

/** Sama dengan folderKeyFor_ di Code.gs: petunjuk dari aplikasi, atau tebak dari awalan ID. */
export function folderFor(id: string, hint?: string): string {
  if (hint && KNOWN_FOLDERS.has(hint)) return hint;
  const m = /^vault-pdf-doc-(surat-tugas|surat-jalan|jsa)-/.exec(id);
  if (m) return m[1];
  if (/^scan-/.test(id)) return 'scan-ttd';
  if (/^rpt-/.test(id)) return 'laporan';
  if (/^cdoc-/.test(id)) return 'inventaris';
  if (/^sopo-/.test(id)) return 'sales-order';
  return '';
}

const objectPath = (folder: string, id: string) => `${folder || '_root'}/${id}`;
const FORBIDDEN_FILE = 'Peran Anda tidak boleh mengakses dokumen ini.';

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m || !m[2]) throw new Error('Format file tidak valid.');
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType || m[1] || 'application/octet-stream' });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error || new Error('Gagal membaca file.'));
    r.readAsDataURL(blob);
  });
}

export async function sbPutFile(f: RemoteFile): Promise<void> {
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(f.id)) throw new Error('ID file tidak valid.');
  const mime = f.mimeType || 'application/octet-stream';
  const blob = dataUrlToBlob(f.dataUrl, mime);
  if (blob.size > MAX_FILE_BYTES) throw new Error('File melebihi batas 5 MB.');
  const folder = folderFor(f.id, f.folder);
  const sb = getSupabase();
  // 1) Catatan metadata dulu: di sinilah hak tulis peran diperiksa (RLS), sebelum berkas diunggah.
  const { error: rowErr } = await sb.from('files').upsert(
    { id: f.id, folder, name: f.name || f.id, mime_type: mime, size: blob.size, saved_at: f.savedAt || new Date().toISOString() },
    { onConflict: 'id' }
  );
  if (rowErr) throw new Error(rowErr.code === '42501' ? FORBIDDEN_FILE : 'Gagal menyimpan dokumen ke server.');
  // 2) Isi berkas (menimpa bila ID sama)
  const { error } = await sb.storage.from(BUCKET).upload(objectPath(folder, f.id), blob, { upsert: true, contentType: mime });
  if (error) throw new Error('Gagal menyimpan dokumen ke server.');
}

/** null bila tidak ada di Supabase (atau tidak boleh dibaca peran ini). */
export async function sbGetFile(id: string): Promise<RemoteFile | null> {
  const sb = getSupabase();
  const { data: row, error } = await sb.from('files').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error('Gagal mengambil dokumen dari server.');
  if (!row) return null;
  const { data: blob, error: dlErr } = await sb.storage.from(BUCKET).download(objectPath(row.folder as string, id));
  if (dlErr || !blob) throw new Error('Gagal mengambil dokumen dari server.');
  return {
    id,
    name: row.name as string,
    mimeType: row.mime_type as string,
    size: Number(row.size),
    savedAt: row.saved_at as string,
    folder: (row.folder as string) || undefined,
    dataUrl: await blobToDataUrl(blob),
  };
}

export async function sbDeleteFile(id: string): Promise<void> {
  const sb = getSupabase();
  const { data: row } = await sb.from('files').select('folder').eq('id', id).maybeSingle();
  if (!row) return;
  // RLS menolak hapus dengan diam-diam (0 baris), jadi periksa baris yang benar-benar terhapus.
  const { data: gone, error } = await sb.from('files').delete().eq('id', id).select('id');
  if (error) throw new Error('Gagal menghapus dokumen di server.');
  if (!gone?.length) throw new Error(FORBIDDEN_FILE);
  // Berkas yatim di Storage tidak mengganggu portal bila langkah ini gagal.
  await sb.storage.from(BUCKET).remove([objectPath(row.folder as string, id)]);
}

/* ---------------- Database proyek (Fase 3) ---------------- */

/**
 * Bentuk balasan sengaja sama dengan balasan Apps Script (ok/code/error), supaya accountApi.ts
 * memetakannya ke kelas error yang sama (ApiConflictError, ApiForbiddenError, ApiNotFoundError, ApiAuthError).
 */
export interface SbDbReply {
  ok: boolean;
  code?: 'AUTH' | 'NOT_FOUND' | 'CONFLICT' | 'FORBIDDEN';
  error?: string;
  state?: unknown;
  updatedAt?: string;
  updatedBy?: string;
}

/** Tabel kosong (null) bisa berarti belum ada database, atau akun nonaktif yang diam-diam ditolak RLS. */
async function emptyDbReply(): Promise<SbDbReply> {
  const p = await loadOwnProfile();
  if (!p || !p.aktif) return { ok: false, code: 'AUTH', error: 'Sesi berakhir. Silakan login ulang.' };
  return { ok: false, code: 'NOT_FOUND', error: 'Belum ada database di server. Simpan dulu dari akun Admin.' };
}

export async function sbGetDb(): Promise<SbDbReply> {
  const { data, error, status } = await getSupabase()
    .from('app_db')
    .select('state, version, updated_by')
    .eq('id', 1)
    .maybeSingle();
  if (status === 401) return { ok: false, code: 'AUTH', error: 'Sesi berakhir. Silakan login ulang.' };
  if (error) return { ok: false, error: 'Gagal memuat database dari server.' };
  if (!data) return emptyDbReply();
  return { ok: true, state: data.state, updatedAt: data.version as string, updatedBy: data.updated_by as string };
}

/** Hanya versi (ringan), untuk pengecekan berkala. */
export async function sbDbVersion(): Promise<SbDbReply> {
  const { data, error, status } = await getSupabase().from('app_db').select('version').eq('id', 1).maybeSingle();
  if (status === 401) return { ok: false, code: 'AUTH', error: 'Sesi berakhir. Silakan login ulang.' };
  if (error) return { ok: false, error: 'Gagal memeriksa database server.' };
  if (!data) return emptyDbReply();
  return { ok: true, updatedAt: data.version as string };
}

export async function sbPutDb(state: unknown, baseUpdatedAt: string): Promise<SbDbReply> {
  const { data, error } = await getSupabase().functions.invoke('put-db', { body: { state, baseUpdatedAt } });
  if (error || !data) return { ok: false, error: 'Gagal menyimpan database ke server.' };
  return data as SbDbReply;
}
