-- Portal SLO - Absensi lanjutan: izin/sakit/cuti, hari libur, hari kerja, dan penanda absen mencurigakan (fake GPS).
-- Jalankan SETELAH 0006_absensi.sql. Aman diulang.
--
-- Soal fake GPS: dari browser/WebView TIDAK ADA cara pasti mendeteksi lokasi palsu. Yang dilakukan di sini adalah
-- MENANDAI absen yang pola GPS-nya tidak wajar (kolom absensi.curiga) agar Admin bisa memeriksanya. Penanda
-- bukan bukti kecurangan dan tidak memblokir absen.

-- ===================== HARI KERJA & PENANDA =====================
alter table public.absensi_pengaturan add column if not exists hari_kerja int[] not null default '{1,2,3,4,5}';  -- 1=Senin ... 7=Minggu

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'absensi_hari_kerja_valid') then
    alter table public.absensi_pengaturan
      add constraint absensi_hari_kerja_valid
      check (hari_kerja <@ array[1,2,3,4,5,6,7] and cardinality(hari_kerja) between 1 and 7);
  end if;
end $$;

alter table public.absensi add column if not exists curiga text not null default '';

-- ===================== HARI LIBUR =====================
create table if not exists public.absensi_libur (
  tanggal    date primary key,
  keterangan text not null check (length(btrim(keterangan)) between 1 and 100),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
alter table public.absensi_libur enable row level security;
revoke all on public.absensi_libur from anon;

drop policy if exists absensi_libur_select on public.absensi_libur;
create policy absensi_libur_select on public.absensi_libur for select to authenticated
  using (public.app_role() is not null);
drop policy if exists absensi_libur_insert on public.absensi_libur;
create policy absensi_libur_insert on public.absensi_libur for insert to authenticated
  with check (public.app_role() = 'teknis');
drop policy if exists absensi_libur_update on public.absensi_libur;
create policy absensi_libur_update on public.absensi_libur for update to authenticated
  using (public.app_role() = 'teknis') with check (public.app_role() = 'teknis');
drop policy if exists absensi_libur_delete on public.absensi_libur;
create policy absensi_libur_delete on public.absensi_libur for delete to authenticated
  using (public.app_role() = 'teknis');

-- ===================== IZIN / SAKIT / CUTI =====================
-- Diinput Admin (satu baris per hari). Pegawai hanya bisa membaca miliknya sendiri.
create table if not exists public.absensi_izin (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  tanggal    date not null,
  jenis      text not null check (jenis in ('izin', 'sakit', 'cuti')),
  keterangan text not null default '' check (length(keterangan) <= 200),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  unique (user_id, tanggal)
);
create index if not exists absensi_izin_tanggal_idx on public.absensi_izin (tanggal);
alter table public.absensi_izin enable row level security;
revoke all on public.absensi_izin from anon;

drop policy if exists absensi_izin_select on public.absensi_izin;
create policy absensi_izin_select on public.absensi_izin for select to authenticated
  using (user_id = auth.uid() or public.app_role() = 'teknis');
drop policy if exists absensi_izin_insert on public.absensi_izin;
create policy absensi_izin_insert on public.absensi_izin for insert to authenticated
  with check (public.app_role() = 'teknis');
drop policy if exists absensi_izin_update on public.absensi_izin;
create policy absensi_izin_update on public.absensi_izin for update to authenticated
  using (public.app_role() = 'teknis') with check (public.app_role() = 'teknis');
drop policy if exists absensi_izin_delete on public.absensi_izin;
create policy absensi_izin_delete on public.absensi_izin for delete to authenticated
  using (public.app_role() = 'teknis');

-- ===================== PENANDA ABSEN MENCURIGAKAN =====================
-- Aplikasi fake GPS biasanya memberi koordinat yang tetap persis dan akurasi sangat kecil, sedangkan GPS asli
-- selalu bergeser sedikit. Koordinat sama persis hanya dicurigai bila akurasi < 20 m, sebab lokasi dari Wi-Fi/jaringan
-- memang bisa sama untuk banyak orang (akurasinya biasanya >= 20 m).
create or replace function public.deteksi_curiga(p_user uuid, p_tanggal date, p_lat double precision, p_lng double precision, p_akurasi int)
returns text
language plpgsql stable security definer set search_path = public as $$
declare
  t text[] := '{}';
begin
  if p_akurasi is null or p_akurasi <= 1 then
    t := t || 'akurasi GPS tidak wajar';
  end if;

  if p_akurasi is not null and p_akurasi < 20 then
    if exists (
      select 1 from public.absensi a
       where a.user_id <> p_user and a.tanggal = p_tanggal
         and ((round(a.masuk_lat::numeric, 6) = round(p_lat::numeric, 6) and round(a.masuk_lng::numeric, 6) = round(p_lng::numeric, 6))
           or (round(a.pulang_lat::numeric, 6) = round(p_lat::numeric, 6) and round(a.pulang_lng::numeric, 6) = round(p_lng::numeric, 6)))
    ) then
      t := t || 'koordinat sama persis dengan pegawai lain';
    end if;

    if exists (
      select 1 from public.absensi a
       where a.user_id = p_user and a.tanggal < p_tanggal
         and ((round(a.masuk_lat::numeric, 6) = round(p_lat::numeric, 6) and round(a.masuk_lng::numeric, 6) = round(p_lng::numeric, 6))
           or (round(a.pulang_lat::numeric, 6) = round(p_lat::numeric, 6) and round(a.pulang_lng::numeric, 6) = round(p_lng::numeric, 6)))
    ) then
      t := t || 'koordinat sama persis dengan absen sebelumnya';
    end if;
  end if;

  return array_to_string(t, '; ');
end $$;
revoke all on function public.deteksi_curiga(uuid, date, double precision, double precision, int) from public, anon, authenticated;

-- ===================== ABSEN MASUK (dengan penanda) =====================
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

  insert into public.absensi (user_id, tanggal, masuk_at, masuk_lat, masuk_lng, masuk_jarak_m, masuk_akurasi_m, terlambat_menit, curiga)
  values (auth.uid(), v_lokal::date, v_now, p_lat, p_lng, v_jarak, p_akurasi, v_telat,
          public.deteksi_curiga(auth.uid(), v_lokal::date, p_lat, p_lng, p_akurasi))
  on conflict (user_id, tanggal) do nothing
  returning * into r;

  if r.id is null then
    raise exception 'Anda sudah absen masuk hari ini' using errcode = 'P0001';
  end if;
  return r;
end $$;

-- ===================== ABSEN PULANG (dengan penanda) =====================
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
  v_cur  text;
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
  v_cur := public.deteksi_curiga(auth.uid(), v_lokal::date, p_lat, p_lng, p_akurasi);

  update public.absensi
     set pulang_at = v_now, pulang_lat = p_lat, pulang_lng = p_lng, pulang_jarak_m = v_jarak,
         pulang_akurasi_m = p_akurasi, pulang_cepat_menit = v_cepat,
         curiga = case when v_cur = '' then curiga else concat_ws('; ', nullif(curiga, ''), 'pulang: ' || v_cur) end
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

-- ===================== PEGAWAI UNTUK REKAP (tambah tanggal akun dibuat) =====================
-- "dibuat" dipakai agar akun baru tidak dihitung alpa untuk hari sebelum akunnya ada.
drop function if exists public.absensi_pegawai();
create or replace function public.absensi_pegawai()
returns table (user_id uuid, nama text, role text, grp text, wajib boolean, dibuat date)
language plpgsql stable security definer set search_path = public as $$
declare
  z text;
begin
  if public.app_role() is distinct from 'teknis' then
    raise exception 'Hanya Admin yang boleh melihat rekap absensi' using errcode = '42501';
  end if;
  select zona into z from public.absensi_pengaturan where id = 1;
  return query
    select p.id, p.nama, p.role, p.grp, p.wajib_absen, (p.created_at at time zone coalesce(z, 'Asia/Makassar'))::date
      from public.profiles p where p.aktif order by p.nama;
end $$;
revoke all on function public.absensi_pegawai() from public, anon;
grant execute on function public.absensi_pegawai() to authenticated;
