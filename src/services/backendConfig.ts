/**
 * Saklar migrasi Google Apps Script -> Supabase. Tiap domain bisa dipindah (dan dikembalikan) sendiri-sendiri
 * lewat variabel lingkungan; default-nya 'gas' sehingga tanpa konfigurasi perilaku aplikasi tidak berubah.
 *
 *   VITE_AUTH_BACKEND   = gas | supabase   Fase 1: login & kelola akun
 *   VITE_FILES_BACKEND  = gas | supabase   Fase 2: dokumen (hanya berlaku bila AUTH = supabase)
 *   VITE_DB_BACKEND     = gas | supabase   Fase 3: database proyek (hanya berlaku bila AUTH = supabase)
 */
export type Backend = 'gas' | 'supabase';

const pick = (v: unknown): Backend => (String(v ?? '').trim().toLowerCase() === 'supabase' ? 'supabase' : 'gas');
const env = import.meta.env as Record<string, string | undefined>;

export const SUPABASE_URL = (env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY || '').trim();
/** Supabase Auth butuh email; username dipetakan ke "<username>@<domain>" (email kontak asli ada di tabel profiles). */
export const AUTH_EMAIL_DOMAIN = (env.VITE_AUTH_EMAIL_DOMAIN || 'portal-slo.internal').trim();

export const AUTH_BACKEND: Backend = pick(env.VITE_AUTH_BACKEND);
/** Dokumen di Supabase membutuhkan identitas Supabase, jadi mengikuti AUTH. */
export const FILES_BACKEND: Backend = AUTH_BACKEND === 'supabase' ? pick(env.VITE_FILES_BACKEND) : 'gas';
/** Database proyek di Supabase membutuhkan identitas Supabase (RLS + Edge Function put-db), jadi mengikuti AUTH. */
export const DB_BACKEND: Backend = AUTH_BACKEND === 'supabase' ? pick(env.VITE_DB_BACKEND) : 'gas';
/** Selama masa transisi, dokumen yang belum disalin ke Supabase masih dibaca dari Drive. Isi '0' bila migrasi file selesai. */
export const FILES_GAS_FALLBACK = (env.VITE_FILES_GAS_FALLBACK ?? '1').trim() !== '0';
