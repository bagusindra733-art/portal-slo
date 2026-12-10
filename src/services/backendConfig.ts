/**
 * Konfigurasi Supabase. Seluruh server portal (akun, dokumen, database proyek, penomoran, absensi)
 * berjalan di Supabase; tidak ada lagi saklar ke Google Apps Script.
 *
 *   VITE_SUPABASE_URL        URL proyek Supabase
 *   VITE_SUPABASE_ANON_KEY   anon key (publik; keamanan dijaga RLS + Edge Function)
 *   VITE_AUTH_EMAIL_DOMAIN   domain email semu untuk memetakan username -> "<username>@<domain>"
 */
const env = import.meta.env as Record<string, string | undefined>;

export const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY || '').trim();
/** Supabase Auth butuh email; username dipetakan ke "<username>@<domain>" (email kontak asli ada di tabel profiles). */
export const AUTH_EMAIL_DOMAIN = (env.VITE_AUTH_EMAIL_DOMAIN || 'portal-slo.internal').trim();
/** True bila URL dan anon key sudah diisi. */
export const SUPABASE_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
