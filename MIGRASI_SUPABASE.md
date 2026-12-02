# Migrasi Google Apps Script → Supabase (bertahap)

Prinsip: **satu domain per tahap, tiap tahap punya saklar rollback**, dan Apps Script tetap hidup sampai tahap terakhir.
Seluruh akses server di aplikasi lewat `src/services/accountApi.ts`; saklarnya ada di `.env` (`src/services/backendConfig.ts`).

| Tahap | Pindah | Saklar | Status di kit ini |
|---|---|---|---|
| 0 | Siapkan proyek Supabase, skema, fungsi | – | siap |
| 1 | **Akun**: login, kelola akun, ganti password | `VITE_AUTH_BACKEND=supabase` | siap |
| 2 | **Dokumen** (PDF, scan, laporan) ke Storage | `VITE_FILES_BACKEND=supabase` | siap |
| 3 | **Database proyek** (`database.json`) ke Postgres | `VITE_DB_BACKEND` | belum — lihat bagian bawah |
| 4 | Matikan Apps Script, hapus `Code.gs` & tab Akun | – | setelah 3 stabil |

**Kenapa urutannya begini:** data di Supabase diamankan dengan RLS yang butuh identitas Supabase. Jadi akun harus pindah
lebih dulu. Selama tahap 1–2, Apps Script masih menyimpan database proyek dan **menerima token Supabase** (ditambahkan di `Code.gs`:
`supabaseSession_`), jadi tidak ada login ganda dan tidak ada yang perlu mengetik ulang password.

## Tahap 0 — Persiapan (±30 menit)
1. Buat proyek di supabase.com (region terdekat, mis. Singapore). Catat **Project URL**, **anon key**, **service_role key** (rahasia, jangan masuk frontend/Git).
2. Dashboard → Authentication → Providers → Email: **matikan "Confirm email"**, set **minimum password length = 8**. (Pengguna login dengan username; backend memetakan ke `<username>@portal-slo.internal`.)
3. SQL Editor → tempel & jalankan `supabase/migrations/0001_auth_files.sql` (aman diulang).
4. Pasang CLI (`npm i -g supabase`), lalu di folder proyek:
   ```
   supabase init            # buat supabase/config.toml (folder migrations & functions sudah ada)
   supabase login && supabase link --project-ref <ref>
   supabase functions deploy legacy-login --no-verify-jwt
   supabase functions deploy admin-accounts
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

## Tahap 3 — Database proyek (belum dikerjakan)
Rencana, agar frontend (`useServerSync`) tidak perlu diubah:
- Tabel `app_db(id int primary key, state jsonb, updated_at timestamptz, updated_by text)` satu baris + riwayat/cadangan harian (pengganti `database-YYYY-MM-DD.json`).
- **Edge Function `put-db`**: port TypeScript dari `putDb_` + `rbacCheck_`/`checkProj_`/`checkTeamDocs_` (Code.gs, ±200 baris), dengan
  compare-and-swap atas `updated_at` (pengganti `CONFLICT`). Aturan per-kolom per-peran tidak bisa diekspresikan dengan RLS biasa,
  jadi penegakannya tetap di fungsi server, diuji dengan skenario yang sama seperti `scripts/rbac_test.cjs` (20 kasus + tes diferensial vs `Code.gs`).
- Baca (`getDb`, `dbInfo`) langsung dari tabel dengan RLS; polling 45 detik bisa diganti Realtime di tahap lanjutan.
- Normalisasi JSON ke tabel relasional (proyek, pelanggan, penawaran, …) sengaja **ditunda**: ubah penyimpanan dulu, struktur belakangan.

Kerjakan tahap 3 hanya setelah tahap 1–2 berjalan stabil beberapa hari di produksi.

## Pengujian yang sudah dijalankan untuk kit ini
- `npm run test:rbac` — 20/20 lulus (`Code.gs` tetap utuh setelah ditambal).
- `npm run test:legacy-hash` — verifikasi password Deno/TS memberi hasil sama dengan `makeHash_`/`checkPassword_` asli (17 kasus).
- Migrasi SQL dijalankan di Postgres 16 (dengan stub skema `auth`/`storage`): aman diulang; `can_file` & `folder_for_id` identik dengan
  `FILE_ROLES`/`folderKeyFor_` (110 kasus); RLS diuji per peran (tulis/baca/hapus file, profil, objek Storage, akun nonaktif).
- Validasi token Supabase di `Code.gs` diuji dengan simulasi (valid, cache, 401, akun nonaktif).
- **Belum diuji** (butuh proyek Supabase nyata): Edge Function, `supabase-js` di browser, skrip impor/salin file, dan CSP produksi. Jalankan checklist tiap tahap di atas.
