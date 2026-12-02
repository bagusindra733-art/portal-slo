-- Portal SLO - Migrasi Supabase, Fase 3 (database proyek, pengganti database.json di Drive).
-- Jalankan SETELAH 0001_auth_files.sql, di SQL Editor (atau `supabase db push`). Aman diulang.
--
-- Rancangan (sama dengan perilaku Apps Script, supaya frontend tidak perlu berubah):
--   * Satu baris (id = 1) berisi seluruh state portal sebagai jsonb.
--   * `version` = penanda versi (string ISO waktu, seperti updatedAt di Apps Script). Klien mengirim versi yang
--     terakhir dibacanya; bila server sudah lebih baru -> CONFLICT (cegah menimpa data pengguna lain).
--   * Membaca: lewat PostgREST + RLS (semua peran aktif, sama seperti getDb di Apps Script).
--   * Menulis: HANYA lewat Edge Function `put-db` (service role). Aturan hak akses per bagian/kolom/peran
--     (rbac.ts) tidak bisa diekspresikan dengan RLS biasa, jadi penegakannya ada di fungsi itu.
--     `authenticated` sengaja tidak punya hak INSERT/UPDATE/DELETE sama sekali.
--   * Cadangan: salinan "bergulir" (paling cepat tiap 10 menit) + cadangan harian (7 hari), setara
--     database-backup.json dan "Cadangan Harian" di Drive. Berisi kondisi SEBELUM perubahan.

create table if not exists public.app_db (
  id         int primary key check (id = 1),
  state      jsonb not null check (jsonb_typeof(state) = 'object'),
  version    text not null,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.app_db enable row level security;
revoke all on public.app_db from anon;
revoke insert, update, delete, truncate on public.app_db from authenticated;
grant select on public.app_db to authenticated;

drop policy if exists app_db_select on public.app_db;
create policy app_db_select on public.app_db for select to authenticated
  using (public.app_role() is not null);   -- akun aktif saja (peran dibaca live dari profiles)

create table if not exists public.app_db_backup (
  slot     text primary key,               -- 'rolling' | 'd:YYYY-MM-DD' | 'pre-import:<waktu>'
  state    jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.app_db_backup enable row level security;   -- tanpa policy = hanya service role
revoke all on public.app_db_backup from anon, authenticated;

-- Simpan database dengan pemeriksaan versi yang atomik. Dipanggil Edge Function `put-db` SETELAH
-- pemeriksaan hak akses. Mengembalikan true bila tersimpan, false bila versi dasar sudah usang (CONFLICT).
-- `for update` menyerialkan penulis serentak (setara LockService di Apps Script).
create or replace function public.put_app_db(p_state jsonb, p_base text, p_version text, p_user text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  cur public.app_db%rowtype;
  n   int;
  today text := to_char(now() at time zone 'Asia/Makassar', 'YYYY-MM-DD');
begin
  select * into cur from public.app_db where id = 1 for update;

  if not found then
    -- Belum ada database: simpan pertama kali (setara membuat database.json). Bila dua penulis
    -- datang bersamaan, yang kalah mendapat false (CONFLICT) dan memuat ulang.
    insert into public.app_db (id, state, version, updated_by) values (1, p_state, p_version, coalesce(p_user, ''))
      on conflict (id) do nothing;
    get diagnostics n = row_count;
    return n = 1;
  end if;

  if cur.version is distinct from p_base then
    return false;
  end if;

  -- Cadangan bergulir: timpa paling cepat tiap 10 menit.
  insert into public.app_db_backup (slot, state, saved_at) values ('rolling', cur.state, now())
    on conflict (slot) do update set state = excluded.state, saved_at = excluded.saved_at
    where public.app_db_backup.saved_at < now() - interval '10 minutes';

  -- Cadangan harian: kondisi sebelum perubahan pertama hari itu (zona waktu WITA); simpan 7 hari terakhir.
  insert into public.app_db_backup (slot, state) values ('d:' || today, cur.state)
    on conflict (slot) do nothing;
  delete from public.app_db_backup
    where slot like 'd:%'
      and slot < 'd:' || to_char((now() at time zone 'Asia/Makassar') - interval '7 days', 'YYYY-MM-DD');

  update public.app_db
     set state = p_state, version = p_version, updated_by = coalesce(p_user, ''), updated_at = now()
   where id = 1;
  return true;
end $$;

-- Hanya service role (Edge Function) yang boleh memanggil; pengguna biasa tidak bisa menulis langsung.
revoke all on function public.put_app_db(jsonb, text, text, text) from public, anon, authenticated;
grant execute on function public.put_app_db(jsonb, text, text, text) to service_role;
