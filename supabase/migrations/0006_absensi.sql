-- Portal SLO - Absensi kerja (masuk 09:25, pulang 17:00, dibatasi radius lokasi kantor).
-- Jalankan SETELAH 0001_auth_files.sql, di SQL Editor (atau `supabase db push`). Aman diulang.
--
-- Prinsip keamanan:
--  * Pegawai TIDAK menulis ke tabel langsung. Absen hanya lewat fungsi absen_masuk() / absen_pulang(),
--    yang memakai JAM SERVER (bukan jam HP) dan menghitung jarak ke kantor di server.
--  * Rekap hanya bisa dibaca Admin (peran 'teknis'). Pegawai lain hanya melihat baris absen miliknya sendiri,
--    supaya kartu "Absensi hari ini" di Overview bisa menampilkan status.
--  * Pengaturan (lokasi kantor, radius, jam kerja) hanya bisa diubah Admin.

-- ===================== PENGECUALIAN =====================
-- Akun yang tidak wajib absen (mis. Direktur). Kolom dibuat sekali; saat pertama dibuat, semua akun Direktur
-- otomatis dikecualikan. Setelah itu Admin mengatur sendiri di Rekap Absensi (Pengaturan > Wajib absen),
-- jadi menjalankan ulang file ini tidak menimpa pilihan Admin.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'profiles' and column_name = 'wajib_absen') then
    alter table public.profiles add column wajib_absen boolean not null default true;
    update public.profiles set wajib_absen = false where role = 'direktur';
  end if;
end $$;

-- ===================== PENGATURAN =====================
create table if not exists public.absensi_pengaturan (
  id           int primary key default 1 check (id = 1),     -- satu baris
  nama_lokasi  text not null default 'Kantor',
  lat          double precision,                              -- null = lokasi kantor belum diatur
  lng          double precision,
  radius_m     int not null default 100 check (radius_m between 10 and 5000),
  jam_masuk    time not null default '09:25',
  jam_pulang   time not null default '17:00',
  zona         text not null default 'Asia/Makassar',        -- WITA
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid()
);
insert into public.absensi_pengaturan (id) values (1) on conflict (id) do nothing;
alter table public.absensi_pengaturan enable row level security;

drop policy if exists absensi_pengaturan_select on public.absensi_pengaturan;
create policy absensi_pengaturan_select on public.absensi_pengaturan for select to authenticated
  using (public.app_role() is not null);

drop policy if exists absensi_pengaturan_update on public.absensi_pengaturan;
create policy absensi_pengaturan_update on public.absensi_pengaturan for update to authenticated
  using (public.app_role() = 'teknis') with check (public.app_role() = 'teknis');

revoke insert, delete on public.absensi_pengaturan from anon, authenticated;
revoke all on public.absensi_pengaturan from anon;

-- ===================== DATA ABSENSI =====================
create table if not exists public.absensi (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  tanggal        date not null,                               -- tanggal menurut zona kantor
  masuk_at       timestamptz,
  masuk_lat      double precision,
  masuk_lng      double precision,
  masuk_jarak_m  int,
  masuk_akurasi_m int,
  terlambat_menit int not null default 0,
  pulang_at      timestamptz,
  pulang_lat     double precision,
  pulang_lng     double precision,
  pulang_jarak_m int,
  pulang_akurasi_m int,
  pulang_cepat_menit int not null default 0,
  unique (user_id, tanggal)
);
create index if not exists absensi_tanggal_idx on public.absensi (tanggal);
alter table public.absensi enable row level security;

drop policy if exists absensi_select on public.absensi;
create policy absensi_select on public.absensi for select to authenticated
  using (user_id = auth.uid() or public.app_role() = 'teknis');

-- Tanpa policy insert/update/delete: hanya fungsi security definer di bawah yang boleh menulis.
revoke insert, update, delete on public.absensi from anon, authenticated;
revoke all on public.absensi from anon;

-- ===================== FUNGSI BANTU =====================
-- Jarak dua titik (meter), rumus haversine.
create or replace function public.jarak_meter(lat1 double precision, lng1 double precision,
                                              lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- ===================== ABSEN MASUK =====================
create or replace function public.absen_masuk(p_lat double precision, p_lng double precision, p_akurasi int default null)
returns public.absensi
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.app_role();
  s      public.absensi_pengaturan;
  v_now  timestamptz := now();
  v_lokal timestamp;
  v_jarak int;
  v_telat int := 0;
  r      public.absensi;
begin
  if auth.uid() is null or v_role is null then
    raise exception 'Akun tidak aktif atau belum login' using errcode = '42501';
  end if;
  if not coalesce((select wajib_absen from public.profiles where id = auth.uid()), true) then
    raise exception 'Akun Anda tidak wajib absen' using errcode = 'P0001';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Lokasi tidak valid' using errcode = '22023';
  end if;

  select * into s from public.absensi_pengaturan where id = 1;
  if s.lat is null or s.lng is null then
    raise exception 'Lokasi kantor belum diatur oleh Admin' using errcode = 'P0001';
  end if;

  v_jarak := round(public.jarak_meter(p_lat, p_lng, s.lat, s.lng));
  if v_jarak > s.radius_m then
    raise exception 'Anda berada % m dari kantor (batas % m)', v_jarak, s.radius_m using errcode = 'P0001';
  end if;

  v_lokal := v_now at time zone s.zona;
  if v_lokal::time > s.jam_masuk then
    v_telat := ceil(extract(epoch from (v_lokal::time - s.jam_masuk)) / 60)::int;
  end if;

  insert into public.absensi (user_id, tanggal, masuk_at, masuk_lat, masuk_lng, masuk_jarak_m, masuk_akurasi_m, terlambat_menit)
  values (auth.uid(), v_lokal::date, v_now, p_lat, p_lng, v_jarak, p_akurasi, v_telat)
  on conflict (user_id, tanggal) do nothing
  returning * into r;

  if r.id is null then
    raise exception 'Anda sudah absen masuk hari ini' using errcode = 'P0001';
  end if;
  return r;
end $$;

-- ===================== ABSEN PULANG =====================
create or replace function public.absen_pulang(p_lat double precision, p_lng double precision, p_akurasi int default null)
returns public.absensi
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.app_role();
  s      public.absensi_pengaturan;
  v_now  timestamptz := now();
  v_lokal timestamp;
  v_jarak int;
  v_cepat int := 0;
  r      public.absensi;
begin
  if auth.uid() is null or v_role is null then
    raise exception 'Akun tidak aktif atau belum login' using errcode = '42501';
  end if;
  if not coalesce((select wajib_absen from public.profiles where id = auth.uid()), true) then
    raise exception 'Akun Anda tidak wajib absen' using errcode = 'P0001';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Lokasi tidak valid' using errcode = '22023';
  end if;

  select * into s from public.absensi_pengaturan where id = 1;
  if s.lat is null or s.lng is null then
    raise exception 'Lokasi kantor belum diatur oleh Admin' using errcode = 'P0001';
  end if;

  v_jarak := round(public.jarak_meter(p_lat, p_lng, s.lat, s.lng));
  if v_jarak > s.radius_m then
    raise exception 'Anda berada % m dari kantor (batas % m)', v_jarak, s.radius_m using errcode = 'P0001';
  end if;

  v_lokal := v_now at time zone s.zona;
  if v_lokal::time < s.jam_pulang then
    v_cepat := ceil(extract(epoch from (s.jam_pulang - v_lokal::time)) / 60)::int;
  end if;

  update public.absensi
     set pulang_at = v_now, pulang_lat = p_lat, pulang_lng = p_lng, pulang_jarak_m = v_jarak,
         pulang_akurasi_m = p_akurasi, pulang_cepat_menit = v_cepat
   where user_id = auth.uid() and tanggal = v_lokal::date and masuk_at is not null and pulang_at is null
  returning * into r;

  if r.id is null then
    if exists (select 1 from public.absensi where user_id = auth.uid() and tanggal = v_lokal::date and pulang_at is not null) then
      raise exception 'Anda sudah absen pulang hari ini' using errcode = 'P0001';
    end if;
    raise exception 'Anda belum absen masuk hari ini' using errcode = 'P0001';
  end if;
  return r;
end $$;

revoke all on function public.absen_masuk(double precision, double precision, int) from public, anon;
revoke all on function public.absen_pulang(double precision, double precision, int) from public, anon;
grant execute on function public.absen_masuk(double precision, double precision, int) to authenticated;
grant execute on function public.absen_pulang(double precision, double precision, int) to authenticated;

-- ===================== PEGAWAI UNTUK REKAP (hanya Admin) =====================
-- Daftar akun aktif + nama + status wajib absen. Pegawai lain mendapat error.
drop function if exists public.absensi_pegawai();
create or replace function public.absensi_pegawai()
returns table (user_id uuid, nama text, role text, grp text, wajib boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.app_role() is distinct from 'teknis' then
    raise exception 'Hanya Admin yang boleh melihat rekap absensi' using errcode = '42501';
  end if;
  return query select p.id, p.nama, p.role, p.grp, p.wajib_absen from public.profiles p where p.aktif order by p.nama;
end $$;
revoke all on function public.absensi_pegawai() from public, anon;
grant execute on function public.absensi_pegawai() to authenticated;

-- Admin menandai akun wajib / tidak wajib absen.
create or replace function public.absensi_set_wajib(p_user uuid, p_wajib boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.app_role() is distinct from 'teknis' then
    raise exception 'Hanya Admin yang boleh mengubah pengaturan absensi' using errcode = '42501';
  end if;
  update public.profiles set wajib_absen = coalesce(p_wajib, true) where id = p_user;
end $$;
revoke all on function public.absensi_set_wajib(uuid, boolean) from public, anon;
grant execute on function public.absensi_set_wajib(uuid, boolean) to authenticated;
