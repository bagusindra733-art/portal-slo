// Simpan database proyek (setara putDb_ di Code.gs): cek versi (CONFLICT), cek hak akses per peran (FORBIDDEN),
// cadangan, lalu tulis. Pembacaan tidak lewat sini: klien membaca tabel app_db langsung (RLS).
// Deploy: supabase functions deploy put-db      (JWT diverifikasi di dalam fungsi, seperti admin-accounts)
//
// Secret opsional:  RBAC_MODE=log   -> pelanggaran hanya dicatat di Logs fungsi, tidak ditolak (setara RBAC_MODE di Apps Script).
//                   Default 'enforce'. Pakai 'log' hanya sementara bila ada alur yang tiba-tiba ditolak.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { rbacCheck } from '../_shared/rbac.ts';
import { approvalCheck } from '../_shared/approval.ts';

const ROLES = ['direktur', 'direktur_utama', 'teknis', 'sales', 'pjt', 'inspektor'];
const MAX_DB_CHARS = 20 * 1024 * 1024; // sama dengan MAX_DB_CHARS di Code.gs
const AUTH_ERR = { ok: false, code: 'AUTH', error: 'Sesi berakhir. Silakan login ulang.' };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (obj: unknown) =>
  new Response(JSON.stringify(obj), { headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });

    // ---------- Siapa pemanggilnya? Peran & inspector_id dibaca LIVE dari profiles, bukan dari isi JWT / kiriman klien ----------
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u.user) return reply(AUTH_ERR);
    const { data: me } = await admin
      .from('profiles')
      .select('username, role, aktif, inspector_id')
      .eq('id', u.user.id)
      .maybeSingle();
    if (!me || !me.aktif || !ROLES.includes(me.role)) return reply(AUTH_ERR);

    // ---------- Isi permintaan ----------
    const raw = await req.text();
    if (raw.length > MAX_DB_CHARS + 4096) return reply({ ok: false, error: 'Data database terlalu besar.' });
    let body: { state?: unknown; baseUpdatedAt?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ ok: false, error: 'Permintaan tidak valid.' });
    }
    // state boleh objek (dikirim apa adanya) atau string JSON (seperti kiriman ke Apps Script).
    let newState: unknown = body.state;
    if (typeof newState === 'string') {
      if (newState.length > MAX_DB_CHARS) return reply({ ok: false, error: 'Data database terlalu besar.' });
      try {
        newState = JSON.parse(newState);
      } catch {
        return reply({ ok: false, error: 'Data database tidak valid.' });
      }
    }
    if (!newState || typeof newState !== 'object' || Array.isArray(newState)) {
      return reply({ ok: false, error: 'Data database tidak valid.' });
    }
    const base = String(body.baseUpdatedAt ?? '');

    // ---------- Versi & hak akses terhadap isi SERVER ----------
    const { data: cur, error: readErr } = await admin.from('app_db').select('state, version').eq('id', 1).maybeSingle();
    if (readErr) return reply({ ok: false, error: 'Gagal membaca database di server.' });

    if (cur) {
      if (cur.version !== base) {
        return reply({ ok: false, code: 'CONFLICT', error: 'Data di server sudah diperbarui pengguna lain.' });
      }
      const bad =
        rbacCheck(me.role, cur.state, newState, String(me.inspector_id ?? '')) ??
        approvalCheck(me.role, cur.state, newState);
      if (bad) {
        console.log(`RBAC: ${me.username} (${me.role}) mengubah ${bad}`);
        if ((Deno.env.get('RBAC_MODE') ?? 'enforce') !== 'log') {
          return reply({ ok: false, code: 'FORBIDDEN', error: `Perubahan pada ${bad} tidak diizinkan untuk peran ini.` });
        }
      }
    }

    // ---------- Tulis (atomik; versi dicek ulang di dalam fungsi SQL bila ada penulis lain di sela-sela) ----------
    const version = new Date().toISOString();
    const { data: saved, error: putErr } = await admin.rpc('put_app_db', {
      p_state: newState,
      p_base: base,
      p_version: version,
      p_user: me.username,
    });
    if (putErr) {
      console.error('put_app_db gagal:', putErr.message);
      return reply({ ok: false, error: 'Gagal menyimpan database ke server.' });
    }
    if (saved !== true) {
      return reply({ ok: false, code: 'CONFLICT', error: 'Data di server sudah diperbarui pengguna lain.' });
    }
    return reply({ ok: true, updatedAt: version, folderUrl: '' });
  } catch (err) {
    console.error('put-db error:', err);
    return reply({ ok: false, error: 'Permintaan tidak valid.' });
  }
});
