# Absensi kerja

Fitur: absen masuk/pulang dengan GPS, jam live di Overview, rekap khusus Admin, izin/sakit/cuti, hari libur.

- Jam kerja bawaan: masuk **09:25**, pulang **17:00** (WITA). Terlambat = absen setelah 09:25:00.
- Hari kerja bawaan **Senin–Jumat** (bisa diubah Admin di Pengaturan absensi).
- Radius bawaan **100 m** dari lokasi kantor. Bisa diubah Admin (10–5000 m).
- Waktu dan jarak dihitung **di server** (fungsi `absen_masuk` / `absen_pulang`), bukan dari jam HP.
- Pegawai hanya bisa membaca absensinya sendiri; rekap semua pegawai hanya untuk peran Admin (`teknis`), dijaga RLS.
- Akun yang dikecualikan (mis. Direktur) diatur Admin di Rekap Absensi > Wajib absen; akun itu tidak melihat kartu, tidak bisa absen (ditolak server), dan tidak muncul di rekap. Akun Direktur otomatis dikecualikan saat migrasi `0006` pertama kali dijalankan.

## Izin, sakit, cuti, hari libur
- Admin mencatat izin/sakit/cuti per pegawai (rentang tanggal) dan hari libur di halaman Rekap Absensi.
- **Alpa** = hari kerja yang sudah lewat tanpa absen dan tanpa izin/sakit/cuti. Hari ini, hari libur, hari non-kerja, dan hari sebelum akun dibuat tidak dihitung.
- Pada hari libur atau saat tercatat izin, kartu di Overview menampilkan keterangannya; pegawai tetap bisa absen bila ternyata masuk kerja.
- Tanggal hari libur **tidak terisi otomatis**: Admin menginput sendiri dari kalender resmi.

## Penanda absen mencurigakan (fake GPS)
Dari web tidak ada cara pasti mendeteksi lokasi palsu. Sistem hanya **menandai** absen yang pola GPS-nya tidak wajar, supaya Admin bisa memeriksa:
- akurasi GPS ≤ 1 m atau tidak ada,
- koordinat sama persis (6 desimal) dengan pegawai lain pada hari yang sama, atau dengan absen sebelumnya milik orang itu, dengan akurasi < 20 m (lokasi dari Wi-Fi/jaringan boleh sama, jadi tidak dihitung).

Penanda tampil di Log harian (ikon peringatan), kolom "Dicek" di rekap, dan kolom "Catatan GPS" di CSV. Penanda **bukan bukti kecurangan** dan tidak memblokir absen. Deteksi mock-location yang sebenarnya butuh plugin native Android, belum dipasang.

## Selfie absensi (wajib, dijaga server)
- Saat **Wajib selfie** aktif (Rekap Absensi > Pengaturan; default aktif setelah migrasi 0008), tombol Absen Masuk/Pulang membuka kamera depan lebih dulu. Tidak ada pilihan galeri; foto diambil langsung dan dikompres (sisi maks 640 px, sekitar 200 KB).
- Urutan: selfie -> baca GPS -> foto diunggah ke bucket privat `absensi-foto` -> `absen_masuk` / `absen_pulang` dipanggil bersama path foto.
- **Server menolak absen tanpa foto yang sah** (fungsi `absensi_cek_foto`): foto harus milik akun itu, benar-benar ada di Storage, diunggah paling lama 10 menit lalu, dan belum pernah dipakai di absen lain. Foto lama atau foto orang lain tidak bisa dipakai ulang.
- Bila unggah foto gagal (mis. sinyal putus), absen **tidak tercatat**; foto yang sudah diambil disimpan sementara dan muncul tombol **Kirim ulang**, jadi tidak perlu selfie ulang.
- Foto hanya bisa dilihat pemiliknya dan Admin (tombol Masuk/Pulang di kolom Foto pada Log harian). Hanya Admin yang bisa menghapus foto (Supabase Dashboard > Storage > absensi-foto).
- Selfie **tidak membuktikan lokasi** dan tidak ada pengenalan wajah otomatis; Admin memeriksa manual. Baris absen lama (sebelum selfie diaktifkan) tampil "tanpa foto" di Log harian.
- Android: izin kamera sudah ditambahkan oleh `scripts/android-permissions.mjs`.

## Pemasangan
1. Jalankan berurutan di SQL Editor Supabase: `supabase/migrations/0006_absensi.sql`, `0007_absensi_izin_libur.sql`, lalu `0008_absensi_selfie.sql` (semuanya aman diulang). **Jalankan 0008 sebelum memasang kode baru**: kode memanggil `absen_masuk`/`absen_pulang` versi baru (4 argumen), dan versi lama dihapus oleh migrasi ini.
2. Pastikan `VITE_AUTH_BACKEND=supabase` (absensi memakai identitas Supabase).
3. Login sebagai Admin → menu kecil di bawah sidebar **Rekap Absensi** → Pengaturan absensi →
   berdiri di kantor, klik **Pakai lokasi saya**, atur radius dan hari kerja, **Simpan**. Sebelum lokasi kantor diisi, tombol absen nonaktif.
4. Android: izin lokasi sudah ditambahkan oleh `scripts/android-permissions.mjs`.
