-- Portal SLO - Penomoran atomik untuk NOMOR PROYEK (RFQ-yymm-NNN).
-- Jalankan SETELAH 0003_penomoran.sql, di SQL Editor. Aman diulang.
--
-- Nomor urut proyek (NNN) juga dipakai sebagai nomor urut Surat Tugas (/SDP/ST/), Surat Jalan (/SDP-TK/)
-- dan JSA (/SDP/JSA/), karena ketiganya mengambil akhiran nomor proyek. Jadi satu counter ini mengamankan
-- keempat jenis nomor sekaligus.
--
-- Berbeda dengan penawaran/PO, urutan proyek berlaku GLOBAL (tidak mulai dari 1 tiap tahun), sama seperti
-- penghitung `seq` lama. Disimpan sebagai jenis 'proyek' dengan tahun = 0.

alter table public.nomor_counter drop constraint if exists nomor_counter_jenis_check;
alter table public.nomor_counter drop constraint if exists nomor_counter_tahun_check;
alter table public.nomor_counter drop constraint if exists nomor_counter_jenis_tahun_check;
alter table public.nomor_counter add constraint nomor_counter_jenis_check check (jenis in ('penawaran', 'po', 'proyek'));
alter table public.nomor_counter add constraint nomor_counter_tahun_check check (tahun = 0 or tahun between 2000 and 2100);
alter table public.nomor_counter add constraint nomor_counter_jenis_tahun_check check ((jenis = 'proyek') = (tahun = 0));

-- Isi awal: yang terbesar antara penghitung lama `seq` dan akhiran nomor proyek yang sudah ada (RFQ-yymm-NNN).
-- Hanya menaikkan, jadi aman dijalankan ulang.
insert into public.nomor_counter (jenis, tahun, terakhir)
select 'proyek', 0,
  greatest(
    case when d.state->>'seq' ~ '^\d{1,6}$' then (d.state->>'seq')::int else 0 end,
    coalesce((
      select max((substring(p->>'no' from '^RFQ-\d{4}-(\d{1,6})$'))::int)
      from jsonb_array_elements(case when jsonb_typeof(d.state->'proj') = 'array' then d.state->'proj' else '[]'::jsonb end) p
      where (p->>'no') ~ '^RFQ-\d{4}-\d{1,6}$'
    ), 0)
  )
from public.app_db d
where d.id = 1
on conflict (jenis, tahun)
do update set terakhir = greatest(public.nomor_counter.terakhir, excluded.terakhir), updated_at = now();

-- Perbarui fungsi: sekarang mengenal jenis 'proyek' (tahun harus 0). Hak sama seperti sebelumnya.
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
  if v_role is null or v_role not in ('teknis', 'sales', 'direktur') then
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
