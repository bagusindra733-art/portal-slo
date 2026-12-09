-- Portal SLO - Peran baru 'direktur_utama' (Direktur Utama), hak sama dengan 'direktur'.
-- Jalankan SETELAH 0001-0007, di SQL Editor (atau `supabase db push`). Aman diulang.
-- Akun Direktur Utama dibuat lewat Kelola Akun (peran "Direktur Utama") atau scripts/import-accounts.mjs.
-- Nama akun harus sama persis dengan penandatangan: "Ir. S. Djoko Purwanto, MMT".

-- 1) Izinkan nilai peran baru di tabel profiles.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.profiles'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%direktur%' and pg_get_constraintdef(oid) like '%inspektor%'
  loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('direktur','direktur_utama','teknis','sales','pjt','inspektor'));
end $$;

-- 2) Hak dokumen (salinan FILE_ROLES di Code.gs / rbac.ts).
create or replace function public.can_file(r text, folder text, mode text) returns boolean
language sql immutable as $$
  select coalesce(case
    when folder in ('surat-tugas','surat-jalan','jsa','scan-ttd')
      then r in ('teknis','pjt','inspektor','direktur','direktur_utama')
    when folder = 'laporan'
      then case when mode = 'r' then r in ('teknis','pjt','inspektor','direktur','direktur_utama')
                else r in ('teknis','pjt','inspektor') end
    when folder in ('inventaris','skttk')
      then case when mode = 'r' then r in ('direktur','direktur_utama','teknis','sales','pjt','inspektor')
                else r in ('teknis','sales','pjt','inspektor') end
    when folder = 'sales-order'
      then r in ('teknis','sales','direktur','direktur_utama')
    else r = 'teknis'
  end, false)
$$;

-- 3) Pengambilan nomor (Penawaran, PO, Proyek): peran baru ikut berwenang.
create or replace function public.ambil_nomor(p_jenis text, p_tahun int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.app_role();
  v_nomor int;
begin
  if v_role is null or v_role not in ('teknis', 'sales', 'direktur', 'direktur_utama') then
    raise exception 'Tidak berwenang mengambil nomor' using errcode = '42501';
  end if;
  if p_jenis is null or p_jenis not in ('penawaran', 'po', 'proyek') then
    raise exception 'Jenis nomor tidak dikenal' using errcode = '22023';
  end if;
  if p_jenis = 'proyek' then
    if p_tahun is distinct from 0 then
      raise exception 'Nomor proyek berlaku global (tahun harus 0)' using errcode = '22023';
    end if;
  elsif p_tahun is null or p_tahun < 2000 or p_tahun > 2100 then
    raise exception 'Tahun tidak valid' using errcode = '22023';
  end if;

  insert into public.nomor_counter as c (jenis, tahun, terakhir)
  values (p_jenis, p_tahun, 1)
  on conflict (jenis, tahun)
  do update set terakhir = c.terakhir + 1, updated_at = now()
  returning c.terakhir into v_nomor;

  return v_nomor;
end;
$$;
revoke all on function public.ambil_nomor(text, int) from public, anon;
grant execute on function public.ambil_nomor(text, int) to authenticated;

-- 4) Direktur Utama tidak wajib absen (sama seperti Direktur). Hanya mengubah akun yang sudah ada & masih wajib.
update public.profiles set wajib_absen = false where role = 'direktur_utama' and wajib_absen;
