# Membuat APK Android — Portal SLO

Aplikasi dibungkus dengan Capacitor (kode web yang sama, tanpa ditulis ulang).
ID aplikasi: `com.sabdaduta.portalslo`. iPhone/iOS ditunda.

## Cara A — Build otomatis di GitHub (tanpa Android Studio)
1. Unggah proyek ini ke repositori GitHub (private tidak masalah).
2. Repo → Settings → Secrets and variables → Actions → tambahkan secret yang sama
   dengan `.env.local` kamu: `VITE_LOGIN_API_URL`, dan bila memakai Supabase:
   `VITE_AUTH_BACKEND`, `VITE_FILES_BACKEND`, `VITE_DB_BACKEND`,
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (opsional `VITE_IDLE_MINUTES`).
3. Tab Actions → "Build APK Android" → Run workflow.
4. Setelah selesai (±8 menit), unduh artifact `portal-slo-apk` → `app-debug.apk`.
5. Kirim ke HP, buka, izinkan "pasang dari sumber tidak dikenal".

## Cara B — Build di komputer sendiri
Syarat: Node 20+, JDK 21, Android Studio (SDK).
```bash
npm install
npx cap add android            # sekali saja
npx @capacitor/assets generate --android --iconBackgroundColor '#0B1221' --splashBackgroundColor '#0B1221'
npm run android:sync           # build web + salin ke android + tambah izin kamera/lokasi
npm run android:open           # buka Android Studio → Build > Build APK(s)
```
Setiap mengubah kode web, ulangi `npm run android:sync`.

## Yang sudah disesuaikan
- Pemeriksaan pembaruan APK otomatis saat aplikasi Android dibuka; pengguna dapat mengunduh APK baru melalui tautan GitHub Releases.
- Metadata versi tersedia di `public/app-version.json`. Naikkan `versionCode` dan isi `downloadUrl` sebelum build rilis.
- Unduh PDF / CSV / foto tag: di aplikasi dibuka lewat menu Bagikan (simpan ke Files, Drive, WhatsApp), karena unduhan browser tidak jalan di WebView.
- Pratinjau berkas Personel & Sertifikat: tidak memakai tab baru di aplikasi.
- Izin kamera dan lokasi ditambahkan otomatis (dipakai CameraModal).
- Login sidik jari (hanya di APK): setelah login password, aplikasi menawarkan sidik jari. Username + password disimpan terenkripsi di Android Keystore (plugin `@capgo/capacitor-native-biometric`), dibuka hanya setelah sidik jari lolos. Satu akun per HP. Bila password diganti, data tersimpan otomatis dihapus dan pengguna diminta login password lagi. Website tidak terpengaruh.

## Catatan
- APK ini mode debug: cukup untuk dipasang internal. Untuk Play Store perlu build release bertanda tangan (`.aab`).
- Aplikasi tetap butuh internet (Supabase / Google Apps Script).
- Belum diuji di perangkat nyata: coba kamera, lokasi, dan unduh PDF di HP sebelum dibagikan ke tim.
