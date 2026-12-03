# Migrasi Google Apps Script → Supabase (bertahap)

Prinsip: **satu domain per tahap, tiap tahap punya saklar rollback**, dan Apps Script tetap hidup sampai tahap terakhir.
Seluruh akses server di aplikasi lewat `src/services/accountApi.ts`; saklarnya ada di `.env` (`src/services/backendConfig.ts`).

| Tahap | Pindah | Saklar | Status di kit ini |
|---|---|---|---|
| 0 | Siapkan proyek Supabase, skema, fungsi | – | siap |
| 1 | **Akun**: login, kelola akun, ganti password | `VITE_AUTH_BACKEND=supabase` | siap |
| 2 | **Dokumen** (PDF, scan, laporan) ke Storage | `VITE_FILES_BACKEND=supabase` | siap |
| 3 | **Database proyek** (`database.json`) ke Postgres | `VITE_DB_BACKEND=supabase` | siap (kode & skrip; belum dicoba di proyek Supabase nyata) |
| 4 | Matikan Apps Script, hapus `Code.gs` & tab Akun | – | setelah 3 stabil |

**Kenapa urutannya begini:** data di Supabase diamankan dengan RLS yang butuh identitas Supabase. Jadi akun harus pindah
lebih dulu. Selama tahap 1–2, Apps Script masih menyimpan database proyek dan **menerima token Supabase** (ditambahkan di `Code.gs`:
`supabaseSession_`), jadi tidak ada login ganda dan tidak ada yang perlu mengetik ulang password.

## Tahap 0 — Persiapan (±30 menit)
1. Buat proyek di supabase.com (region terdekat, mis. Singapore). Catat **Project URL**, **anon key**, **service_role key** (rahasia, jangan masuk frontend/Git).
2. Dashboard → Authentication → Providers → Email: **matikan "Confirm email"**, set **minimum password length = 8**. (Pengguna login dengan username; backend memetakan ke `<username>@portal-slo.internal`.)
3. SQL Editor → tempel & jalankan `supabase/migrations/0001_auth_files.sql`, lalu `0002_app_db.sql` (keduanya aman diulang).
4. Pasang CLI (`npm i -g supabase`), lalu di folder proyek:
   ```
   supabase init            # buat supabase/config.toml (folder migrations & functions sudah ada)
   supabase login && supabase link --project-ref <ref>
   supabase functions deploy legacy-login --no-verify-jwt
   supabase functions deploy admin-accounts
   supabase functions deploy put-db
   ```
5. Frontend: `bun install` (menambah `@supabase/supabase-js`), isi `.env.local` dari `.env.example`. Biarkan saklar `gas` dulu.

## Tahap 1 — Akun
1. **Apps Script**: tempel `google-apps-script/Code.gs` terbaru → Project Settings → Script Properties tambah
   `SUPABASE_URL` dan `SUPABASE_ANON_KEY` → **Deploy → Manage deployments → Edit → New version → Deploy**.
2. Di Google Sheet: menu **Portal SLO → Amankan password (hash)**, lalu di editor Apps Script jalankan `exportAkunSupabase`
   dan salin JSON dari Execution log ke `akun.json` (berisi hash password: simpan lokal, hapus setelah impor).
3. Impor: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/import-accounts.mjs akun.json --dry-run`, lalu tanpa `--dry-run`.
4. Vercel: set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTH_BACKEND=supabase`, deploy ulang.
5. **Uji** tiap peran: login dengan password lama (login pertama memakai jembatan `legacy-login`, berikutnya langsung Supabase),
   buka/simpan proyek (membuktikan Apps Script menerima token Supabase), ganti password sendiri, Admin: tambah/ubah/reset akun.

**Rollback:** `VITE_AUTH_BACKEND=gas` + deploy ulang. Berlaku penuh selama belum ada yang mengganti/mereset password di Supabase
(tab Akun tidak ikut berubah). Setelah itu, rollback butuh reset password manual di Sheet.

Catatan perilaku: akun nonaktif / peran berubah langsung berlaku (peran dibaca live dari `profiles`). Reset password oleh Admin tidak
mencabut sesi aktif pengguna itu; token akses Supabase kedaluwarsa dalam 1 jam (default).

## Tahap 2 — Dokumen
1. Salin dokumen lama: 
   ```
   GAS_URL=… GAS_USER=<akun teknis> GAS_PASSWORD=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
   node scripts/migrate-files.mjs --dry-run      # lalu tanpa --dry-run; aman diulang
   ```
   (login Apps Script memakai password yang masih ada di tab Akun, jadi jalankan sebelum tab Akun dipensiunkan.)
2. Vercel: `VITE_FILES_BACKEND=supabase`, deploy ulang. Dokumen baru ditulis ke Supabase; dokumen yang belum tersalin
   masih dibaca dari Drive (`VITE_FILES_GAS_FALLBACK`, default aktif).
3. **Uji:** unggah & unduh tiap jenis dokumen dengan peran yang berhak, dan pastikan peran lain ditolak
   (matriks hak sama dengan `FILE_ROLES`: PO Sales Order hanya Admin/Marketing/Direktur, dst.).
4. Setelah migrasi selesai dan jumlah file cocok (`listFiles` vs tabel `files`), isi `VITE_FILES_GAS_FALLBACK=0`.

**Rollback:** `VITE_FILES_BACKEND=gas`. Dokumen yang diunggah selama tahap ini hanya ada di Supabase (bukan di Drive), jadi
salin balik dulu bila rollback dilakukan setelah beberapa hari.

## Tahap 3 — Database proyek
Kerjakan hanya setelah tahap 1–2 berjalan stabil beberapa hari di produksi. Rancangannya agar `useServerSync` tidak berubah:
- Tabel `app_db` (satu baris, kolom `state jsonb`, `version`, `updated_by`) + `app_db_backup` (cadangan bergulir tiap ≥10 menit dan cadangan harian 7 hari, pengganti `database-backup.json` dan folder "Cadangan Harian").
- **Membaca** (`getDb`, `dbInfo`): langsung dari tabel lewat RLS (semua peran aktif, sama seperti Apps Script). Polling 45 detik tetap, hanya membaca kolom `version`.
- **Menulis**: hanya lewat Edge Function `put-db` (`authenticated` tidak punya hak tulis ke tabel). Fungsi ini memeriksa versi (`CONFLICT`),
  menjalankan aturan hak akses per bagian/kolom/peran (`supabase/functions/_shared/rbac.ts`, port dari `rbacCheck_` dkk di `Code.gs`;
  peran dan `inspector_id` dibaca dari tabel `profiles`, bukan dari kiriman klien), lalu menyimpan lewat fungsi SQL `put_app_db`
  yang mengecek ulang versi secara atomik (`for update`) dan mencadangkan isi sebelumnya.
- `RBAC_MODE=log` (Secret Edge Function) setara `RBAC_MODE` di Apps Script: pelanggaran hanya dicatat. Default `enforce`.
- Normalisasi JSON ke tabel relasional sengaja **ditunda**: ubah penyimpanan dulu, struktur belakangan.

**Langkah**
1. Pastikan `0002_app_db.sql` sudah dijalankan dan `put-db` sudah di-deploy (Tahap 0). Tahap 1 harus aktif (`VITE_AUTH_BACKEND=supabase`).
2. Minta semua pengguna keluar dari portal (perubahan yang disimpan ke Apps Script setelah penyalinan tidak ikut terbawa).
3. Salin data: `GAS_URL=… GAS_USER=<akun apa saja> GAS_PASSWORD=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/migrate-db.mjs --dry-run`,
   lalu tanpa `--dry-run`. Skrip berhenti bila `app_db` sudah terisi (pakai `--force` untuk menimpa; isi lama dicadangkan dulu).
   Jumlah bagian dan proyek dibandingkan otomatis setelah penulisan; cocokkan juga dengan yang tampak di portal.
4. Vercel: `VITE_DB_BACKEND=supabase`, deploy ulang.
5. **Uji** dengan tiap peran: data yang sama muncul; ubah sesuatu → indikator "tersimpan" dan baris `app_db` berubah (`version`, `updated_by`);
   buka dua browser dengan akun berbeda → perubahan satu pihak muncul di pihak lain dalam ±45 detik, dan menyimpan dari data usang memunculkan pesan "diperbarui pengguna lain";
   peran yang tidak berhak (mis. Marketing mengubah data Tenaga Teknik) ditolak dengan pesan "di luar hak peran"; setelah beberapa kali simpan, `app_db_backup` berisi slot `rolling` dan `d:<tanggal>`.

**Rollback:** jalankan `node scripts/migrate-db.mjs --to-gas` (butuh akun peran teknis dan tab "Akun" yang masih aktif; menimpa `database.json` di Drive
dengan isi Supabase), lalu `VITE_DB_BACKEND=gas` dan deploy ulang. Tanpa langkah pertama, perubahan yang disimpan selama di Supabase hilang dari sudut pandang Apps Script.
`--export berkas.json` hanya mengekspor isi Supabase ke berkas.

Catatan perilaku: nilai `jsonb` tidak mempertahankan urutan kunci atau spasi, dan Postgres menolak karakter `\u0000` di dalam teks; keduanya tidak berpengaruh pada data normal portal.

## Pengujian yang sudah dijalankan untuk kit ini
- `npm run test:rbac` — 20/20 lulus (`Code.gs` tetap utuh setelah ditambal).
- `npm run test:rbac-port` — port TypeScript `rbac.ts` vs `rbacCheck_` asli: 20 kasus tetap + 150.000 kasus fuzz (5 peran × beberapa `inspector_id`), hasil identik; bug sisipan sengaja terdeteksi. Jalankan lagi setiap kali `Code.gs` atau `rbac.ts` diubah (butuh Node ≥ 22.6).
- `npm run test:legacy-hash` — verifikasi password Deno/TS memberi hasil sama dengan `makeHash_`/`checkPassword_` asli (17 kasus).
- Migrasi SQL dijalankan di Postgres 16 (dengan stub skema `auth`/`storage`): aman diulang; `can_file` & `folder_for_id` identik dengan
  `FILE_ROLES`/`folderKeyFor_` (110 kasus); RLS diuji per peran (tulis/baca/hapus file, profil, objek Storage, akun nonaktif).
- Validasi token Supabase di `Code.gs` diuji dengan simulasi (valid, cache, 401, akun nonaktif).
- Tahap 3: logika `put-db` diuji di Node dengan klien Supabase tiruan (autentikasi, versi usang/CONFLICT, FORBIDDEN, balapan penulis, `RBAC_MODE=log`, peran dari profil bukan dari klien); `migrate-db.mjs` diuji terhadap server tiruan (salin, tolak bila terisi, `--force`, ekspor, `--to-gas`).
- **Belum diuji** (butuh proyek Supabase nyata): Edge Function di Deno, fungsi SQL `put_app_db` dan migrasi `0002_app_db.sql`, `supabase-js` di browser, skrip impor/salin (file dan database) ke Supabase sungguhan, dan CSP produksi. Jalankan checklist tiap tahap di atas.

## Penomoran dokumen atomik (Penawaran & PO)

Nomor penawaran dan nomor PO kini diambil dari database lewat fungsi `ambil_nomor` (migrasi `0003_penomoran.sql`),
bukan dihitung "terbesar + 1" di browser. Dua orang yang menyimpan bersamaan tidak akan pernah mendapat nomor yang sama.

1. Jalankan `supabase/migrations/0003_penomoran.sql` di SQL Editor. Aman diulang: isi awal counter diambil dari nomor
   terbesar yang sudah ada di `app_db` per tahun, dan hanya menaikkan.
2. Deploy frontend. Selama migrasi belum dijalankan, portal otomatis memakai penghitungan lama (tidak error).
3. Bila ada yang membuat dokumen di antara langkah 1 dan 2 (versi lama), jalankan ulang 0003 supaya counter menyusul.
4. Nomor hanya diambil saat tombol **Save** ditekan (dokumen baru) dan saat **Salin penawaran**. Nomor yang sudah
   diambil tetapi dokumennya gagal tersimpan tidak dipakai ulang, jadi bisa ada celah di urutan. Itu disengaja.
5. Hanya berlaku bila `VITE_AUTH_BACKEND=supabase`. Mode Google Sheet tetap memakai penghitungan lama.

Cek cepat di SQL Editor: `select * from public.nomor_counter order by jenis, tahun;`

### Nomor proyek, Surat Tugas, JSA, Surat Jalan (migrasi `0004_penomoran_proyek.sql`)

Nomor proyek `RFQ-yymm-NNN` kini juga diambil dari server saat Admin memilih pekerjaan (membuat proyek baru).
Angka NNN dipakai ulang sebagai nomor urut Surat Tugas (`/SDP/ST/`), Surat Jalan (`/SDP-TK/`) dan JSA (`/SDP/JSA/`),
jadi keempatnya otomatis aman dari nomor kembar. Berbeda dari penawaran/PO, urutan proyek berlaku global (tidak
kembali ke 1 tiap tahun). Jalankan 0004 setelah 0003; aman diulang. Cek: `select * from public.nomor_counter;`
(baris `proyek`, tahun 0). Bila 0004 belum dijalankan, portal memakai penghitung `seq` lama.
