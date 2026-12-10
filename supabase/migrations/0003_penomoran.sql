-- Portal SLO - Penomoran dokumen atomik (Penawaran & PO / Sales Order).
-- Jalankan SETELAH 0002_app_db.sql, di SQL Editor (atau `supabase db push`). Aman diulang.
--
-- Masalah yang diselesaikan: nomor dihitung di browser dari data yang sedang dipegang ("terbesar + 1"),
-- jadi dua orang yang menyimpan hampir bersamaan bisa mendapat nomor yang sama.
-- Sekarang nomor diambil dari database lewat fungsi ambil_nomor(): tiap panggilan mendapat angka berbeda,
-- tidak peduli berapa orang yang memanggil bersamaan.
--
-- Catatan: nomor yang sudah diambil tetapi penyimpanan dokumennya gagal tidak dipakai ulang (muncul celah
-- di urutan). Itu harga dari jaminan "tidak pernah kembar". Nomor hanya diambil saat tombol Simpan ditekan.

create table if not exists public.nomor_counter (
  jenis     text not null check (jenis in ('penawaran', 'po')),
  tahun     int  not null check (tahun between 2000 and 2100),
  terakhir  int  not null default 0 check (terakhir >= 0),
  updated_at timestamptz not null default now(),
  primary key (jenis, tahun)
);
alter table public.nomor_counter enable row level security;   -- tanpa policy = hanya fungsi di bawah
revoke all on public.nomor_counter from anon, authenticated;

-- Isi awal dari data yang sudah ada di app_db, dengan aturan yang sama seperti penghitungan lama:
--  * Penawaran: angka di depan noPenawaran, per tahun dari tanggal penawaran.
--  * PO: angka di depan "NNN/WO/SDP/<bulan romawi>/<tahun>", per tahun dari nomornya.
-- Hanya menaikkan (greatest), jadi aman dijalankan ulang.
insert into public.nomor_counter (jenis, tahun, terakhir)
select 'penawaran',
       left(r->>'tanggal', 4)::int,
       max((substring(btrim(r->>'noPenawaran') from '^(\d{1,6})(\D|$)'))::int)
from public.app_db d,
     jsonb_array_elements(case when jsonb_typeof(d.state->'suratPenawaran') = 'array' then d.state->'suratPenawaran' else '[]'::jsonb end) r
where d.id = 1
  and (r->>'tanggal') ~ '^(20)\d{2}'
  and btrim(r->>'noPenawaran') ~ '^\d{1,6}(\D|$)'
group by 1, 2
on conflict (jenis, tahun)
do update set terakhir = greatest(public.nomor_counter.terakhir, excluded.terakhir), updated_at = now();

insert into public.nomor_counter (jenis, tahun, terakhir)
select 'po', (m)[2]::int, max((m)[1]::int)
from public.app_db d,
     jsonb_array_elements(case when jsonb_typeof(d.state->'joSoRecords') = 'array' then d.state->'joSoRecords' else '[]'::jsonb end) r,
     lateral (select regexp_match(btrim(r->>'poNo'), '^(\d{1,6})/WO/SDP/[IVX]+/((20)\d{2})', 'i') as m) x
where d.id = 1
  and m is not null
group by 1, 2
on conflict (jenis, tahun)
do update set terakhir = greatest(public.nomor_counter.terakhir, excluded.terakhir), updated_at = now();

-- Ambil nomor urut berikutnya. Satu pernyataan INSERT ... ON CONFLICT DO UPDATE bersifat atomik:
-- dua panggilan bersamaan saling menunggu pada baris yang sama, lalu masing-masing dapat angka berbeda.
-- Hak: sama dengan hak menulis bagiannya di rbac.ts (Penawaran & Sales Order: teknis, sales, direktur).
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
  if p_jenis is null or p_jenis not in ('penawaran', 'po') then
    raise exception 'Jenis nomor tidak dikenal' using errcode = '22023';
  end if;
  if p_tahun is null or p_tahun < 2000 or p_tahun > 2100 then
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
