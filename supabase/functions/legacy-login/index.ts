// Jembatan login: pengguna yang belum pernah masuk ke Supabase memakai password lama (hash dari tab "Akun").
// Bila cocok, password itu diset sebagai password Supabase (sekali saja), lalu klien login normal.
// Deploy: supabase functions deploy legacy-login --no-verify-jwt   (dipanggil sebelum login, jadi tanpa JWT)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkLegacyPassword } from '../_shared/legacyHash.ts';

const MAX_FAIL = 5;
const LOCK_MS = 10 * 60 * 1000;
const FAIL_DELAY_MS = 800;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (obj: unknown) =>
  new Response(JSON.stringify(obj), { headers: { ...cors, 'Content-Type': 'application/json' } });
const FAIL = { ok: false, error: 'Username atau password tidak sesuai.' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json();
    const username = String(body.username ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    if (!username || !password) return reply(FAIL);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });

    const { data: cred } = await admin.from('legacy_credentials').select('*').eq('username', username).maybeSingle();
    // Sudah dimigrasi / tidak ada: jangan pernah menerima password lama lagi (mencegah "mengembalikan" password lama).
    if (!cred || cred.migrated_at) return reply(FAIL);
    if (cred.locked_until && new Date(cred.locked_until).getTime() > Date.now()) {
      return reply({ ok: false, error: 'Terlalu banyak percobaan. Coba lagi dalam beberapa menit.' });
    }

    const { data: prof } = await admin.from('profiles').select('id, aktif').eq('username', username).maybeSingle();
    if (!prof || !prof.aktif) return reply(FAIL);

    if (!(await checkLegacyPassword(String(cred.hash), password))) {
      const fails = Number(cred.fails ?? 0) + 1;
      await admin
        .from('legacy_credentials')
        .update({ fails: fails >= MAX_FAIL ? 0 : fails, locked_until: fails >= MAX_FAIL ? new Date(Date.now() + LOCK_MS).toISOString() : null })
        .eq('username', username);
      await new Promise((r) => setTimeout(r, FAIL_DELAY_MS));
      return reply(FAIL);
    }

    const { error } = await admin.auth.admin.updateUserById(prof.id, { password });
    if (error) {
      return reply({
        ok: false,
        error: 'Password lama tidak memenuhi aturan password baru. Minta Admin Teknis mereset password Anda.',
      });
    }
    await admin
      .from('legacy_credentials')
      .update({ hash: '', migrated_at: new Date().toISOString(), fails: 0, locked_until: null })
      .eq('username', username);
    return reply({ ok: true });
  } catch {
    return reply({ ok: false, error: 'Permintaan tidak valid.' });
  }
});
