// Salin semua dokumen dari Google Drive (lewat Apps Script) ke Supabase Storage (Fase 2). Tanpa dependensi.
// Pakai:
//   GAS_URL=https://script.google.com/macros/s/.../exec GAS_USER=admin GAS_PASSWORD=... \
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/migrate-files.mjs [--dry-run]
// GAS_USER harus akun peran teknis dan password yang MASIH berlaku di tab "Akun" (login Apps Script), jadi jalankan
// sebelum menonaktifkan Apps Script. Aman diulang: file yang sudah ada di Supabase dilewati.
const GAS = process.env.GAS_URL || '';
const SB = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const dry = process.argv.includes('--dry-run');
if (!GAS || !process.env.GAS_USER || !process.env.GAS_PASSWORD || !SB || !KEY) {
  console.error('Isi GAS_URL, GAS_USER, GAS_PASSWORD, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}
const BUCKET = 'dokumen';
const KNOWN = new Set(['surat-tugas', 'surat-jalan', 'jsa', 'scan-ttd', 'laporan', 'inventaris', 'skttk', 'sales-order']);

// Sama dengan folderKeyFor_ di Code.gs
function folderFor(id, hint) {
  if (hint && KNOWN.has(hint)) return hint;
  const m = /^vault-pdf-doc-(surat-tugas|surat-jalan|jsa)-/.exec(id);
  if (m) return m[1];
  if (/^scan-/.test(id)) return 'scan-ttd';
  if (/^rpt-/.test(id)) return 'laporan';
  if (/^cdoc-/.test(id)) return 'inventaris';
  if (/^sopo-/.test(id)) return 'sales-order';
  return '';
}

async function gas(body) {
  const res = await fetch(GAS, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' });
  return res.json();
}
const sbH = { apikey: KEY, Authorization: `Bearer ${KEY}` };

const login = await gas({ action: 'login', username: process.env.GAS_USER, password: process.env.GAS_PASSWORD });
if (!login.ok) { console.error('Login Apps Script gagal:', login.error); process.exit(1); }
const listing = await gas({ action: 'listFiles', token: login.token });
if (!listing.ok) { console.error('listFiles gagal (sudah deploy Code.gs terbaru? akun teknis?):', listing.error); process.exit(1); }
console.log(`${listing.files.length} berkas di Drive.`);

let copied = 0, skipped = 0, failed = 0;
for (const f of listing.files) {
  const folder = folderFor(f.id, f.folder);
  const path = `${folder || '_root'}/${f.id}`;
  try {
    const head = await fetch(`${SB}/rest/v1/files?select=id&id=eq.${encodeURIComponent(f.id)}`, { headers: sbH });
    if ((await head.json()).length) { skipped++; continue; }
    if (dry) { console.log(`[dry] ${path} (${f.size} B)`); continue; }
    const got = await gas({ action: 'getFile', id: f.id, token: login.token });
    if (!got.ok) throw new Error(got.error);
    const m = /^data:([^;,]*);base64,(.*)$/s.exec(got.file.dataUrl);
    const bytes = Buffer.from(m[2], 'base64');
    const mime = got.file.mimeType || m[1] || 'application/octet-stream';
    const up = await fetch(`${SB}/storage/v1/object/${BUCKET}/${path}`, {
      method: 'POST', headers: { ...sbH, 'Content-Type': mime, 'x-upsert': 'true' }, body: bytes,
    });
    if (!up.ok) throw new Error(`storage ${up.status} ${await up.text()}`);
    const row = await fetch(`${SB}/rest/v1/files`, {
      method: 'POST', headers: { ...sbH, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ id: f.id, folder, name: got.file.name || f.id, mime_type: mime, size: bytes.length,
        saved_at: got.file.savedAt || new Date().toISOString() }),
    });
    if (!row.ok) throw new Error(`files ${row.status} ${await row.text()}`);
    copied++;
    console.log(`OK ${path}`);
  } catch (e) {
    failed++;
    console.error(`GAGAL ${f.id}: ${e.message}`);
  }
}
console.log(`Selesai. Disalin: ${copied}, dilewati (sudah ada): ${skipped}, gagal: ${failed}.`);
process.exit(failed ? 2 : 0);
