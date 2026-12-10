# Portal SLO — PT. Sabda Duta Paramitha

Sistem manajemen Sertifikasi Laik Operasi (SLO): proyek, penawaran, Sales Order, Surat Tugas,
Surat Jalan Alat, JSA, rekap dokumen, inventaris, dan absensi pegawai (GPS).

- **Frontend:** React 19 + Vite + Tailwind CSS 4 (TypeScript)
- **Server:** Supabase — Auth, Postgres (RLS), Storage, dan Edge Functions (`supabase/`)
- **Aplikasi Android:** dibungkus dengan Capacitor (lihat `ANDROID.md`)
- **Deploy web:** Vercel (`vercel.json`: rewrite SPA, header keamanan, CSP)

> Server sebelumnya berjalan di Google Apps Script + Google Sheets. Migrasi ke Supabase sudah selesai di kode;
> `google-apps-script/Code.gs` dan skrip `scripts/migrate-*.mjs` / `import-accounts.mjs` disimpan hanya sebagai
> riwayat dan alat migrasi sekali jalan.

## Menjalankan lokal

Butuh Node.js 22.

1. `npm install --legacy-peer-deps`
2. Salin `.env.example` menjadi `.env.local`, lalu isi nilainya (lihat tabel di bawah).
3. `npm run dev` — aplikasi berjalan di http://localhost:3000

| Variabel | Fungsi |
|---|---|
| `VITE_SUPABASE_URL` | URL proyek Supabase (Project Settings → API) |
| `VITE_SUPABASE_ANON_KEY` | anon key (publik; keamanan dijaga RLS dan Edge Function) |
| `VITE_AUTH_EMAIL_DOMAIN` | domain email semu untuk memetakan username → `<username>@<domain>` (bawaan `portal-slo.internal`) |
| `VITE_IDLE_MINUTES` | menit tanpa aktivitas sebelum keluar otomatis; `0` untuk menonaktifkan |

Jangan pernah memasukkan `service_role` key ke frontend atau Git.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | server pengembangan |
| `npm run build` | build produksi ke `dist/` |
| `npm run typecheck` | pemeriksaan tipe TypeScript |
| `npm run lint:eslint` | ESLint |
| `npm run lint` | typecheck + ESLint |
| `npm test` | unit test (Vitest, `src/utils/__tests__`) |
| `npm run test:rbac` / `test:rbac-port` / `test:legacy-hash` | uji hak akses per peran dan hash login lama |

Pull request dan push ke `main` diperiksa otomatis oleh `.github/workflows/ci.yml`
(typecheck, ESLint, test, build). Workflow `build-apk.yml` membuat APK Android.

> `typescript` sengaja dipin ke `~6.0.3` karena `typescript-eslint` belum mendukung TypeScript 7.
> Naikkan setelah `typescript-eslint` mendukungnya.

## Menyiapkan Supabase

1. Buat proyek di supabase.com. Di Authentication → Providers → Email: matikan **Confirm email**, set panjang password minimum 8.
2. Jalankan migrasi di `supabase/migrations/` berurutan (`0001` … `0008`) lewat SQL Editor atau `supabase db push`.
3. Deploy Edge Function:
   ```
   supabase login && supabase link --project-ref <ref>
   supabase functions deploy legacy-login --no-verify-jwt
   supabase functions deploy admin-accounts
   supabase functions deploy put-db
   ```
4. Isi variabel di `.env.local` (lokal), Vercel (web), dan GitHub Secrets (APK).

Hak akses per peran (`direktur`, `direktur_utama`, `teknis`, `sales`, `pjt`, `inspektor`) ditegakkan di server:
RLS di Postgres dan pengecekan RBAC di `put-db` (`supabase/functions/_shared/rbac.ts`).

## Struktur kode

```
src/
  App.tsx, main.tsx     titik masuk
  app/                  kerangka aplikasi: navigasi (navConfig), ActiveView, hook penanganan data, dialog
  components/           layar dan komponen fitur
  hooks/                hook umum (sinkron server, idle logout, state tersimpan)
  services/             klien Supabase dan pemanggil API
  utils/                logika bisnis murni (diuji di utils/__tests__)
  data/                 data referensi (katalog instalasi, wilayah, SLO terbit)
  types/                tipe data portal
supabase/               migrasi SQL dan Edge Functions
scripts/                skrip pembantu (Android, migrasi, uji RBAC)
```

## Dokumen lain

| Berkas | Isi | Status |
|---|---|---|
| `ALUR_KERJA.md` | alur kerja tiap peran | aktif |
| `ABSENSI.md` | fitur absensi | aktif |
| `ANDROID.md` | build APK dan rilis | aktif |
| `MIGRASI_SUPABASE.md` | rencana dan langkah migrasi dari Apps Script | riwayat (migrasi selesai) |
| `PERUBAHAN_KEAMANAN.md` | catatan keamanan era Apps Script | riwayat |
| `PANDUAN_AKUN_SHEET.md` | akun di Google Sheet | riwayat (akun kini di Supabase) |
