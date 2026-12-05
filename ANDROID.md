# Membuat APK Android — Portal SLO

Aplikasi dibungkus dengan Capacitor (kode web yang sama, tanpa ditulis ulang).
ID aplikasi: `com.sabdaduta.portalslo`. iPhone/iOS ditunda.

## Build APK release bertanda tangan (GitHub Actions)
Build memakai release keystore yang sama pada setiap rilis. Jangan gunakan key baru
untuk mengganti APK yang sudah dipasang; Android akan menolak signature yang berbeda.

1. Buat satu keystore di luar folder repository (JDK 21):
   ```powershell
   keytool -genkeypair -v -keystore "$HOME\portal-slo-release.jks" -alias portal-slo -keyalg RSA -keysize 2048 -validity 10000
   ```
   Simpan file keystore dan password dengan aman, serta buat cadangan offline.
   Jangan unggah atau commit file keystore.
2. Ubah keystore menjadi Base64 untuk secret Actions:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\portal-slo-release.jks"))
   ```
3. Repo → Settings → Secrets and variables → Actions → New repository secret.
   Tambahkan `ANDROID_KEYSTORE_BASE64` (isi Base64), `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS` (`portal-slo`), dan `ANDROID_KEY_PASSWORD`.
4. Tambahkan secret konfigurasi aplikasi yang diperlukan (`VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, dan opsional `VITE_IDLE_MINUTES`).
5. Tab Actions → "Build APK Android" → Run workflow. Jika berhasil, unduh artifact
   `portal-slo-apk-release` → `app-release.apk`.
6. Unggah APK tersebut sebagai aset GitHub Release. Atur `downloadUrl` di
   `public/app-version.json` ke URL aset itu, naikkan `versionCode` untuk setiap
   pembaruan setelah rilis pertama, lalu push perubahan metadata agar Vercel
   menerbitkannya.

Karena release keystore sebelumnya tidak tersedia, perangkat yang masih memakai
APK lama perlu menghapusnya lalu memasang APK baru ini. Data yang hanya tersimpan
di perangkat dapat hilang; pastikan sudah tersinkron atau dicadangkan.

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
- Workflow menghasilkan APK release bertanda tangan, bukan APK debug.
- APK yang dibagikan dari rilis pertama ini hanya dapat diperbarui memakai keystore yang sama.
- Aplikasi tetap butuh internet (Supabase / Google Apps Script).
- Belum diuji di perangkat nyata: coba kamera, lokasi, dan unduh PDF di HP sebelum dibagikan ke tim.
