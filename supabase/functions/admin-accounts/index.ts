// Kelola akun (setara saveAccount_ / resetPassword_ di Code.gs). Hanya Admin Teknis aktif.
// Deploy: supabase functions deploy admin-accounts      (JWT diverifikasi di dalam fungsi)
import { createClient } from 'npm:@supabase/supabase-js@2';

const ROLES = ['direktur', 'direktur_utama', 'teknis', 'sales', 'pjt', 'inspektor'];
const GROUP_BY_ROLE: Record<string, string> = {
  direktur: 'Direktur',
  direktur_utama: 'Direktur Utama',
  teknis: 'Admin',
  sales: 'Marketing',
  pjt: 'PJT',
  inspektor: 'Tenaga Teknik',
};
const MIN_PASSWORD = 8;
const AUTH_DOMAIN = Deno.env.get('AUTH_EMAIL_DOMAIN') ?? 'portal-slo.internal';
const FORBIDDEN = { ok: false, code: 'FORBIDDEN', error: 'Hanya Admin Teknis yang boleh mengelola akun.' };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (obj: unknown) =>
  new Response(JSON.stringify(obj), { headers: { ...cors, 'Content-Type': 'application/json' } });

function randomPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u.user) return reply({ ok: false, code: 'AUTH', error: 'Sesi berakhir. Silakan login ulang.' });
    const { data: me } = await admin.from('profiles').select('username, role, aktif').eq('id', u.user.id).maybeSingle();
    if (!me || !me.aktif || me.role !== 'teknis') return reply(FORBIDDEN);

    const body = await req.json();
    const action = String(body.action ?? '');

    // ---------- Reset password: acak, ditampilkan sekali ----------
    if (action === 'reset') {
      const username = String(body.username ?? '').trim().toLowerCase();
      if (!username) return reply({ ok: false, error: 'Username kosong.' });
      const { data: p } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
      if (!p) return reply({ ok: false, error: 'Akun tidak ditemukan.' });
      const pw = randomPassword();
      const { error } = await admin.auth.admin.updateUserById(p.id, { password: pw });
      if (error) return reply({ ok: false, error: 'Gagal mereset password.' });
      await admin.from('legacy_credentials').delete().eq('username', username); // password lama tak berlaku lagi
      return reply({ ok: true, password: pw });
    }

    // ---------- Hapus akun permanen ----------
    if (action === 'delete') {
      const username = String(body.username ?? '').trim().toLowerCase();
      if (!username) return reply({ ok: false, error: 'Username kosong.' });
      if (username === me.username) return reply({ ok: false, error: 'Anda tidak bisa menghapus akun Anda sendiri.' });
      const { data: p } = await admin.from('profiles').select('id, role, aktif').eq('username', username).maybeSingle();
      if (!p) return reply({ ok: false, error: 'Akun tidak ditemukan.' });
      if (p.role === 'teknis' && p.aktif) {
        const { count } = await admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'teknis')
          .eq('aktif', true)
          .neq('username', username);
        if (!count) return reply({ ok: false, error: 'Harus tersisa minimal satu Admin Teknis aktif.' });
      }
      // Hapus login di Auth; baris profiles ikut terhapus (on delete cascade).
      const { error: de } = await admin.auth.admin.deleteUser(p.id);
      if (de) return reply({ ok: false, error: 'Gagal menghapus akun.' });
      await admin.from('profiles').delete().eq('id', p.id); // jaga-jaga bila cascade tidak aktif
      await admin.from('legacy_credentials').delete().eq('username', username);
      return reply({ ok: true });
    }

    // ---------- Tambah / ubah akun ----------
    if (action === 'save') {
      const a = body.account ?? {};
      const isNew = !!body.isNew;
      const username = String(a.username ?? '').trim().toLowerCase();
      // Username lama (hanya saat ubah akun). Bila berbeda dari username baru = ganti username.
      const original = isNew ? username : String(a.originalUsername ?? a.username ?? '').trim().toLowerCase();
      const renaming = !isNew && original !== username;
      const nama = String(a.nama ?? '').trim();
      const role = String(a.role ?? '').trim().toLowerCase();
      const aktif = a.aktif !== false;
      if (!/^[a-z0-9._-]{3,30}$/.test(username))
        return reply({ ok: false, error: 'Username 3-30 karakter: huruf kecil, angka, titik, minus, atau garis bawah.' });
      if (!nama) return reply({ ok: false, error: 'Nama wajib diisi.' });
      if (!ROLES.includes(role)) return reply({ ok: false, error: 'Peran tidak valid.' });
      if (renaming && original === me.username)
        return reply({ ok: false, error: 'Username akun Anda sendiri tidak bisa diganti. Minta Admin Teknis lain melakukannya.' });
      if (original === me.username && (!aktif || role !== 'teknis'))
        return reply({ ok: false, error: 'Anda tidak bisa menonaktifkan atau mengubah peran akun Anda sendiri.' });

      const fields = {
        nama,
        email: String(a.email ?? '').trim(),
        role,
        grp: GROUP_BY_ROLE[role],
        inspector_id: String(a.inspectorId ?? '').trim(),
        pjt_name: role === 'pjt' ? String(a.pjtName || nama).trim() : '',
        aktif,
      };
      const { data: found } = await admin.from('profiles').select('id, role, aktif').eq('username', original).maybeSingle();

      if (isNew) {
        if (found) return reply({ ok: false, error: `Username "${username}" sudah dipakai.` });
        const password = String(a.password ?? '');
        if (password.length < MIN_PASSWORD) return reply({ ok: false, error: `Password minimal ${MIN_PASSWORD} karakter.` });
        const { data: created, error: ce } = await admin.auth.admin.createUser({
          email: `${username}@${AUTH_DOMAIN}`,
          password,
          email_confirm: true,
        });
        if (ce || !created.user) return reply({ ok: false, error: 'Gagal membuat akun login.' });
        const { error: pe } = await admin.from('profiles').insert({ id: created.user.id, username, ...fields });
        if (pe) {
          await admin.auth.admin.deleteUser(created.user.id);
          return reply({ ok: false, error: 'Gagal menyimpan profil akun.' });
        }
        await admin.from('legacy_credentials').delete().eq('username', username);
        return reply({ ok: true });
      }

      if (!found) return reply({ ok: false, error: 'Akun tidak ditemukan.' });
      // Pastikan masih ada minimal satu Admin Teknis aktif
      if (found.role === 'teknis' && found.aktif && (role !== 'teknis' || !aktif)) {
        const { count } = await admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'teknis')
          .eq('aktif', true)
          .neq('username', original);
        if (!count) return reply({ ok: false, error: 'Harus tersisa minimal satu Admin Teknis aktif.' });
      }

      // ---------- Ganti username: ID akun (UUID) tetap, jadi seluruh riwayat data ikut utuh ----------
      if (renaming) {
        const { data: taken } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
        if (taken) return reply({ ok: false, error: `Username \"${username}\" sudah dipakai.` });
        // 1) email login di Auth dulu (bila gagal, profil belum berubah)
        const { error: ee } = await admin.auth.admin.updateUserById(found.id, {
          email: `${username}@${AUTH_DOMAIN}`,
          email_confirm: true,
        });
        if (ee) return reply({ ok: false, error: 'Gagal mengganti username login.' });
        // 2) profil; bila gagal, kembalikan email login
        const { error: pe } = await admin.from('profiles').update({ username, ...fields }).eq('id', found.id);
        if (pe) {
          await admin.auth.admin.updateUserById(found.id, { email: `${original}@${AUTH_DOMAIN}`, email_confirm: true });
          return reply({ ok: false, error: 'Gagal menyimpan akun.' });
        }
        await admin.from('legacy_credentials').update({ username }).eq('username', original);
        await admin.auth.admin.updateUserById(found.id, { ban_duration: aktif ? 'none' : '876000h' });
        return reply({ ok: true });
      }

      const { error: upErr } = await admin.from('profiles').update(fields).eq('id', found.id);
      if (upErr) return reply({ ok: false, error: 'Gagal menyimpan akun.' });
      // Akun nonaktif juga diblokir di Auth (tidak bisa login / memperbarui token)
      await admin.auth.admin.updateUserById(found.id, { ban_duration: aktif ? 'none' : '876000h' });
      return reply({ ok: true });
    }

    return reply({ ok: false, error: 'Aksi tidak dikenal.' });
  } catch {
    return reply({ ok: false, error: 'Permintaan tidak valid.' });
  }
});
