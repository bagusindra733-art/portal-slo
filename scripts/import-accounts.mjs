// Impor akun dari tab "Akun" ke Supabase (Fase 1). Tanpa dependensi (hanya fetch).
// Pakai:
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/import-accounts.mjs akun.json [--dry-run]
// akun.json = hasil fungsi exportAkunSupabase() di Apps Script. Aman dijalankan berulang (idempotent).
// Tiap akun: dibuat di Supabase Auth (password acak sementara), profil diisi, dan hash lama disimpan di
// legacy_credentials. Pengguna tetap login dengan password lama; saat login pertama password itu diset ke Supabase.
import { readFileSync } from 'node:fs';

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const DOMAIN = process.env.AUTH_EMAIL_DOMAIN || 'portal-slo.internal';
const file = process.argv[2];
const dry = process.argv.includes('--dry-run');
if (!URL_ || !KEY || !file) {
  console.error('Isi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan beri path akun.json.');
  process.exit(1);
}
const GROUP = { direktur: 'Direktur', direktur_utama: 'Direktur Utama', teknis: 'Admin', sales: 'Marketing', pjt: 'PJT', inspektor: 'Tenaga Teknik' };
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function api(method, path, body, extra = {}) {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...H, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* bukan JSON */ }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`);
  return json;
}

const rows = JSON.parse(readFileSync(file, 'utf8'));
const randomPw = () => Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url');

// Peta email -> id untuk akun Auth yang sudah ada
const existing = new Map();
for (let page = 1; ; page++) {
  const r = await api('GET', `/auth/v1/admin/users?page=${page}&per_page=200`);
  const users = r?.users ?? [];
  users.forEach((u) => existing.set(String(u.email).toLowerCase(), u.id));
  if (users.length < 200) break;
}

let made = 0, kept = 0;
for (const a of rows) {
  const username = String(a.username).trim().toLowerCase();
  const role = String(a.role).trim().toLowerCase();
  if (!GROUP[role] || !/^[a-z0-9._-]{3,30}$/.test(username)) { console.warn(`LEWATI ${username}: username/peran tidak valid`); continue; }
  const email = `${username}@${DOMAIN}`;
  let id = existing.get(email);
  if (dry) { console.log(`[dry] ${username} (${role}) ${id ? 'sudah ada' : 'akan dibuat'}`); continue; }
  if (!id) {
    const u = await api('POST', '/auth/v1/admin/users', { email, password: randomPw(), email_confirm: true });
    id = u.id;
    made++;
  } else kept++;
  await api('POST', '/rest/v1/profiles?on_conflict=id', {
    id, username, nama: a.nama || username, email: a.email || '', role, grp: GROUP[role],
    inspector_id: a.inspectorId || '', pjt_name: a.pjtName || '', aktif: a.aktif !== false,
  }, { Prefer: 'resolution=merge-duplicates,return=minimal' });
  if (a.hash) {
    // Jangan menimpa kredensial yang sudah dimigrasi (ignore-duplicates)
    await api('POST', '/rest/v1/legacy_credentials?on_conflict=username', { username, hash: a.hash },
      { Prefer: 'resolution=ignore-duplicates,return=minimal' });
  }
  if (a.aktif === false) await api('PUT', `/auth/v1/admin/users/${id}`, { ban_duration: '876000h' });
  console.log(`OK ${username}`);
}
console.log(dry ? 'Dry-run selesai.' : `Selesai. Baru: ${made}, sudah ada: ${kept}.`);
