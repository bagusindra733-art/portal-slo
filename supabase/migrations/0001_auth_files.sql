-- Portal SLO - Migrasi Supabase, Fase 1 (akun) & Fase 2 (dokumen).
-- Jalankan di Supabase Dashboard > SQL Editor (atau `supabase db push`).
-- Hak akses dokumen = salinan FILE_ROLES di google-apps-script/Code.gs.
-- Peran dibaca LIVE dari tabel profiles (bukan dari isi JWT), jadi menonaktifkan akun
-- atau mengubah peran langsung berlaku tanpa menunggu token kedaluwarsa.

-- ===================== AKUN =====================
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  nama         text not null,
  email        text not null default '',          -- email kontak (BUKAN email login)
  role         text not null check (role in ('direktur','teknis','sales','pjt','inspektor')),
  grp          text not null,                     -- Direktur | Admin | Marketing | PJT | Tenaga Teknik
  inspector_id text not null default '',
  pjt_name     text not null default '',
  aktif        boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Hash password lama dari tab "Akun" (hanya untuk jembatan login; dihapus setelah semua pengguna masuk sekali).
-- RLS aktif TANPA policy = hanya service role (Edge Function) yang bisa membaca.
create table if not exists public.legacy_credentials (
  username     text primary key,
  hash         text not null,
  migrated_at  timestamptz,
  fails        int not null default 0,
  locked_until timestamptz
);

alter table public.profiles enable row level security;
alter table public.legacy_credentials enable row level security;
revoke all on public.legacy_credentials from anon, authenticated;

-- Peran pengguna yang sedang login (null bila akun nonaktif / tidak ada).
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and aktif
$$;
revoke all on function public.app_role() from public, anon;
grant execute on function public.app_role() to authenticated;

-- Dipakai Apps Script untuk memvalidasi token Supabase (dipanggil dengan token pengguna).
create or replace function public.my_profile() returns setof public.profiles
language sql stable as $$
  select * from public.profiles where id = auth.uid()
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- Pengguna membaca profilnya sendiri; Admin Teknis membaca semua. Tulis hanya lewat Edge Function (service role).
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.app_role() = 'teknis');

-- ===================== DOKUMEN =====================
-- Salinan FILE_ROLES (Code.gs). mode: 'r' baca, 'w' tulis/hapus. Folder tak dikenal / '' = hanya teknis.
create or replace function public.can_file(r text, folder text, mode text) returns boolean
language sql immutable as $$
  select coalesce(case
    when folder in ('surat-tugas','surat-jalan','jsa','scan-ttd')
      then r in ('teknis','pjt','inspektor','direktur')
    when folder = 'laporan'
      then case when mode = 'r' then r in ('teknis','pjt','inspektor','direktur')
                else r in ('teknis','pjt','inspektor') end
    when folder in ('inventaris','skttk')
      then case when mode = 'r' then r in ('direktur','teknis','sales','pjt','inspektor')
                else r in ('teknis','sales','pjt','inspektor') end
    when folder = 'sales-order'
      then r in ('teknis','sales','direktur')
    else r = 'teknis'
  end, false)
$$;

-- Salinan folderKeyFor_ (Code.gs): folder menurut awalan ID file.
create or replace function public.folder_for_id(id text) returns text
language sql immutable as $$
  select case
    when id like 'vault-pdf-doc-surat-tugas-%' then 'surat-tugas'
    when id like 'vault-pdf-doc-surat-jalan-%' then 'surat-jalan'
    when id like 'vault-pdf-doc-jsa-%'         then 'jsa'
    when id like 'scan-%'                      then 'scan-ttd'
    when id like 'rpt-%'                       then 'laporan'
    when id like 'cdoc-%'                      then 'inventaris'
    when id like 'sopo-%'                      then 'sales-order'
    else ''
  end
$$;

-- Path objek Storage: "<folder>/<id>" ('_root' untuk folder kosong).
create or replace function public.folder_of_path(name text) returns text
language sql immutable as $$
  select case split_part(name, '/', 1) when '_root' then '' else split_part(name, '/', 1) end
$$;
create or replace function public.id_of_path(name text) returns text
language sql immutable as $$
  select split_part(name, '/', 2)
$$;

create table if not exists public.files (
  id         text primary key check (id ~ '^[A-Za-z0-9._-]{1,120}$'),
  folder     text not null default '',
  name       text not null,
  mime_type  text not null,
  size       bigint not null check (size >= 0 and size <= 5242880),   -- 5 MB, sama dengan MAX_FILE_BYTES
  saved_at   timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.files enable row level security;

drop policy if exists files_select on public.files;
create policy files_select on public.files for select to authenticated
  using (public.can_file(public.app_role(), folder, 'r')
     and public.can_file(public.app_role(), public.folder_for_id(id), 'r'));

drop policy if exists files_insert on public.files;
create policy files_insert on public.files for insert to authenticated
  with check (public.can_file(public.app_role(), folder, 'w')
          and public.can_file(public.app_role(), public.folder_for_id(id), 'w'));

-- Menimpa: peran harus boleh menulis di folder LAMA (using) dan folder BARU (with check).
drop policy if exists files_update on public.files;
create policy files_update on public.files for update to authenticated
  using (public.can_file(public.app_role(), folder, 'w'))
  with check (public.can_file(public.app_role(), folder, 'w')
          and public.can_file(public.app_role(), public.folder_for_id(id), 'w'));

drop policy if exists files_delete on public.files;
create policy files_delete on public.files for delete to authenticated
  using (public.can_file(public.app_role(), folder, 'w')
     and public.can_file(public.app_role(), public.folder_for_id(id), 'w'));

-- Bucket privat (tanpa URL publik); semua akses lewat policy di bawah.
insert into storage.buckets (id, name, public, file_size_limit)
values ('dokumen', 'dokumen', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;

drop policy if exists dokumen_select on storage.objects;
create policy dokumen_select on storage.objects for select to authenticated
  using (bucket_id = 'dokumen'
     and public.can_file(public.app_role(), public.folder_of_path(name), 'r')
     and public.can_file(public.app_role(), public.folder_for_id(public.id_of_path(name)), 'r'));

drop policy if exists dokumen_insert on storage.objects;
create policy dokumen_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'dokumen'
     and public.can_file(public.app_role(), public.folder_of_path(name), 'w')
     and public.can_file(public.app_role(), public.folder_for_id(public.id_of_path(name)), 'w'));

drop policy if exists dokumen_update on storage.objects;
create policy dokumen_update on storage.objects for update to authenticated
  using (bucket_id = 'dokumen' and public.can_file(public.app_role(), public.folder_of_path(name), 'w'))
  with check (bucket_id = 'dokumen'
     and public.can_file(public.app_role(), public.folder_of_path(name), 'w')
     and public.can_file(public.app_role(), public.folder_for_id(public.id_of_path(name)), 'w'));

drop policy if exists dokumen_delete on storage.objects;
create policy dokumen_delete on storage.objects for delete to authenticated
  using (bucket_id = 'dokumen'
     and public.can_file(public.app_role(), public.folder_of_path(name), 'w')
     and public.can_file(public.app_role(), public.folder_for_id(public.id_of_path(name)), 'w'));
