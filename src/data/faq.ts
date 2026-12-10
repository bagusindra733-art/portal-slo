export interface FaqItem {
  id: string;
  tanya: string;
  jawab: string;
}

/** Pertanyaan yang paling sering muncul. Jawaban mengikuti perilaku aplikasi saat ini. */
export const FAQ: FaqItem[] = [
  {
    id: 'lupa-password',
    tanya: 'Lupa password atau belum punya akun, bagaimana?',
    jawab:
      'Hubungi Admin Teknis PT. Sabda Duta Paramitha untuk reset password atau dibuatkan akun. Setelah masuk, password bisa diganti sendiri lewat ikon kunci di bagian bawah menu.',
  },
  {
    id: 'keluar-sendiri',
    tanya: 'Kenapa saya tiba-tiba keluar sendiri?',
    jawab:
      'Demi keamanan, aplikasi keluar otomatis bila tidak ada aktivitas (bawaannya 15 menit; dapat diatur pengelola aplikasi). Sebelum keluar akan muncul peringatan. Data yang sudah tersimpan tetap aman; cukup masuk kembali.',
  },
  {
    id: 'jam-absensi',
    tanya: 'Jam di kartu Absensi Kerja kok berbeda dengan jam di tempat lain?',
    jawab:
      'Jam di kartu mengikuti zona waktu perangkat Anda dan labelnya otomatis WIB, WITA, atau WIT. Pastikan pengaturan tanggal & waktu HP/laptop diset otomatis. Penentuan terlambat tetap dihitung dengan jam kantor, jadi tidak terpengaruh zona perangkat.',
  },
  {
    id: 'absen-gagal',
    tanya: 'Tombol Absen Masuk tidak bisa ditekan atau absen ditolak.',
    jawab:
      'Ada tiga penyebab umum: lokasi kantor belum diatur Admin (menu Rekap Absensi), izin lokasi/GPS di HP belum aktif, atau Anda berada di luar radius kantor. Tekan "Cek jarak saya ke kantor" untuk melihat posisi Anda terhadap radius. Bila selfie diwajibkan, izinkan juga akses kamera.',
  },
  {
    id: 'terlambat',
    tanya: 'Kapan absen dihitung terlambat?',
    jawab:
      'Absen masuk setelah jam masuk yang ditetapkan kantor (bawaan 09:25) tercatat terlambat. Perhitungannya dilakukan di server, sehingga mengubah jam di HP tidak berpengaruh.',
  },
  {
    id: 'alur-kerja',
    tanya: 'Bagaimana alur pekerjaan dari awal sampai SLO terbit?',
    jawab:
      'Marketing membuat Penawaran dan Sales Order → Admin memilih PJT → PJT menunjuk Leader & tim → Leader & tim membuat Surat Tugas, Surat Jalan Alat dan JSA lalu mengirimnya ke Direktur → Direktur review dan TTD → Admin mengisi Layanan SLO sampai SLO terbit. Tanda tanya (?) di pojok kanan atas menampilkan panduan sesuai peran Anda.',
  },
  {
    id: 'menu-tidak-ada',
    tanya: 'Sebuah menu tidak muncul di akun saya.',
    jawab:
      'Menu disesuaikan dengan peran (Admin, Direktur, PJT, Tenaga Teknik, Marketing). Bila Anda merasa perlu akses tertentu, minta Admin Teknis memeriksa peran akun Anda.',
  },
  {
    id: 'akun-terkunci',
    tanya: 'Akun saya tidak bisa ditugaskan atau tampil terkunci.',
    jawab:
      'Biasanya karena sertifikat SKTTK atau K3 sudah kedaluwarsa. Perbarui sertifikat tersebut, lalu hubungi Admin Teknis. Masa berlaku dapat dipantau di menu Peringatan (ikon lonceng).',
  },
  {
    id: 'sidik-jari',
    tanya: 'Apakah bisa masuk dengan biometrik (sidik jari)?',
    jawab:
      'Bisa, khusus di aplikasi Android. Buka menu Pengaturan, lalu geser tombol "Masuk dengan Biometrik" ke ON dan masukkan password sekali (satu akun per HP). Bila password diganti, aktifkan lagi di Pengaturan setelah masuk dengan password.',
  },
  {
    id: 'unduh-pdf',
    tanya: 'Di aplikasi Android, ke mana file PDF atau CSV yang diunduh?',
    jawab:
      'Di aplikasi Android file dibuka lewat menu Bagikan, sehingga bisa disimpan ke Files atau Drive, atau langsung dikirim lewat WhatsApp.',
  },
  {
    id: 'internet',
    tanya: 'Apakah aplikasi butuh internet?',
    jawab:
      'Ya. Data tersimpan di server, jadi koneksi internet diperlukan. Bila koneksi putus, akan muncul pemberitahuan bahwa Anda sedang offline.',
  },
  {
    id: 'cara-update',
    tanya: 'Bagaimana memperbarui aplikasi?',
    jawab:
      'Buka Pengaturan → Update Aplikasi → tekan "Periksa Pembaruan". Bila ada versi baru, berkas baru diunduh otomatis dan menimpa versi lama. Di aplikasi Android, Anda hanya perlu menekan tombol Perbarui/Pasang pada layar konfirmasi Android.',
  },
];

/** Saring FAQ berdasarkan kata kunci (huruf besar/kecil tidak dibedakan). */
export function cariFaq(daftar: FaqItem[], kata: string): FaqItem[] {
  const k = kata.trim().toLowerCase();
  if (!k) return daftar;
  return daftar.filter((f) => `${f.tanya} ${f.jawab}`.toLowerCase().includes(k));
}
