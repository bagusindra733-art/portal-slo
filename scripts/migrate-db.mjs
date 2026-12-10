// Pindahkan database proyek (database.json di Drive, lewat Apps Script) ke tabel app_db di Supabase (Fase 3).
// Tanpa dependensi. Butuh Node >= 18.
//
// SALIN (Apps Script -> Supabase):
//   GAS_URL=https://script.google.com/macros/s/.../exec GAS_USER=admin GAS_PASSWORD=... \
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/migrate-db.mjs [--dry-run] [--force]
//   GAS_USER = akun peran apa saja yang password-nya masih berlaku di tab "Akun" (login Apps Script), jadi jalankan
//   sebelum tab Akun dipensiunkan. Bila app_db sudah terisi, skrip berhenti kecuali --force (isi lama disimpan
//   dulu ke app_db_backup dengan slot "pre-import:<waktu>").
//
// EKSPOR (Supabase -> berkas, untuk arsip):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/migrate-db.mjs --export database-dari-supabase.json
//
// ROLLBACK (Supabase -> Apps Script/Drive), sebelum VITE_DB_BACKEND dikembalikan ke gas:
//   GAS_URL=... GAS_USER=<akun peran teknis> GAS_PASSWORD=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/migrate-db.mjs --to-gas
//   Menimpa database.json di Drive dengan isi Supabase (lewat putDb, jadi akun harus peran teknis dan tab "Akun"
//   masih dipakai). Jalankan saat tidak ada yang sedang menyimpan.
//
// Jalankan salinan saat tidak ada yang sedang memakai portal (atau minta semua orang keluar dulu): perubahan yang
// disimpan ke Apps Script SETELAH salinan tidak ikut terbawa.
import fs from 'node:fs';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const force = args.includes('--force');
const exportIdx = args.indexOf('--export');
const exportTo = exportIdx >= 0 ? args[exportIdx + 1] : null;
const toGas = args.includes('--to-gas');

const SB = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!SB || !KEY) {
  console.error('Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}
const sbH = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const jsonH = { ...sbH, 'Content-Type': 'application/json' };

async function currentRow() {
  const res = await fetch(`${SB}/rest/v1/app_db?select=state,version,updated_by&id=eq.1`, { headers: sbH });
  if (!res.ok) throw new Error(`baca app_db gagal (${res.status}): ${await res.text()} — sudah menjalankan 0002_app_db.sql?`);
  return (await res.json())[0] || null;
}

const summary = (state) => {
  const keys = Object.keys(state);
  const proj = Array.isArray(state.proj) ? state.proj.length : 0;
  return `${keys.length} bagian (${keys.slice(0, 8).join(', ')}${keys.length > 8 ? ', …' : ''}), ${proj} proyek`;
};

/* ---------------- Ekspor ---------------- */
if (exportIdx >= 0) {
  if (!exportTo) { console.error('Pakai: --export <berkas.json>'); process.exit(1); }
  const row = await currentRow();
  if (!row) { console.error('app_db masih kosong.'); process.exit(1); }
  fs.writeFileSync(exportTo, JSON.stringify(row.state));
  console.log(`Ditulis ${exportTo}: ${summary(row.state)}; versi ${row.version}, terakhir oleh ${row.updated_by || '-'}.`);
  process.exit(0);
}

/* ---------------- Apps Script ---------------- */
const GAS = process.env.GAS_URL || '';
if (!GAS || !process.env.GAS_USER || !process.env.GAS_PASSWORD) {
  console.error('Isi GAS_URL, GAS_USER, GAS_PASSWORD (atau pakai --export).');
  process.exit(1);
}
async function gas(body) {
  const res = await fetch(GAS, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  return res.json();
}

const login = await gas({ action: 'login', username: process.env.GAS_USER, password: process.env.GAS_PASSWORD });
if (!login.ok) { console.error('Login Apps Script gagal:', login.error); process.exit(1); }

/* ---------------- Rollback: Supabase -> Apps Script ---------------- */
if (toGas) {
  const row = await currentRow();
  if (!row) { console.error('app_db masih kosong: tidak ada yang bisa disalin balik.'); process.exit(1); }
  const info = await gas({ action: 'dbInfo', token: login.token });
  const base = info.ok ? info.updatedAt || '' : ''; // versi Drive saat ini (kosong bila belum ada database.json)
  console.log(`Dari Supabase: ${summary(row.state)}; versi ${row.version}. Versi Drive saat ini: ${base || '(belum ada)'}.`);
  if (dry) { console.log('[dry-run] tidak ada yang ditulis.'); process.exit(0); }
  const put = await gas({ action: 'putDb', token: login.token, state: JSON.stringify(row.state), baseUpdatedAt: base });
  if (!put.ok) {
    console.error(`putDb gagal${put.code ? ` (${put.code})` : ''}: ${put.error} ${put.code === 'FORBIDDEN' ? '— pakai akun peran teknis.' : ''}`);
    process.exit(1);
  }
  console.log(`OK. database.json di Drive kini berisi data Supabase (versi Drive ${put.updatedAt}). Sekarang set VITE_DB_BACKEND=gas dan deploy ulang.`);
  process.exit(0);
}
const got = await gas({ action: 'getDb', token: login.token });
if (!got.ok || !got.state) { console.error('getDb gagal:', got.error || '(kosong)'); process.exit(1); }

let state;
try { state = JSON.parse(got.state); } catch { console.error('database.json di Drive bukan JSON yang valid.'); process.exit(1); }
if (!state || typeof state !== 'object' || Array.isArray(state)) { console.error('Isi database.json bukan objek.'); process.exit(1); }
console.log(`Dari Apps Script: ${summary(state)}; ${(got.state.length / 1024).toFixed(0)} KB; versi ${got.updatedAt || '-'}, terakhir oleh ${got.updatedBy || '-'}.`);

const existing = await currentRow();
if (existing && !force) {
  console.error(`app_db sudah terisi (${summary(existing.state)}; versi ${existing.version}). Gunakan --force untuk menimpa (isi lama dicadangkan dulu).`);
  process.exit(2);
}
if (dry) { console.log('[dry-run] tidak ada yang ditulis.'); process.exit(0); }

if (existing) {
  const slot = `pre-import:${new Date().toISOString()}`;
  const bk = await fetch(`${SB}/rest/v1/app_db_backup`, {
    method: 'POST', headers: { ...jsonH, Prefer: 'return=minimal' }, body: JSON.stringify({ slot, state: existing.state }),
  });
  if (!bk.ok) { console.error(`cadangan isi lama gagal (${bk.status}): ${await bk.text()}`); process.exit(1); }
  console.log(`Isi lama dicadangkan ke app_db_backup (slot ${slot}).`);
}

const version = got.updatedAt || new Date().toISOString();
const up = await fetch(`${SB}/rest/v1/app_db?on_conflict=id`, {
  method: 'POST',
  headers: { ...jsonH, Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ id: 1, state, version, updated_by: got.updatedBy || `migrasi:${process.env.GAS_USER}`, updated_at: new Date().toISOString() }),
});
if (!up.ok) { console.error(`tulis app_db gagal (${up.status}): ${await up.text()}`); process.exit(1); }

// Verifikasi: baca ulang dan bandingkan seluruh isi (urutan kunci diabaikan, karena jsonb mengurutkan ulang).
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]))
  : v;
const back = await currentRow();
const same = back && JSON.stringify(canon(back.state)) === JSON.stringify(canon(state));
console.log(same ? `OK. Di Supabase: ${summary(back.state)}; versi ${back.version}.` : 'PERINGATAN: isi di Supabase tidak cocok dengan sumber — periksa manual.');
process.exit(same ? 0 : 2);
