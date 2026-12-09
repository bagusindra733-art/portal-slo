import { Building2, Grid3x3, LayoutDashboard, SquarePen, Table2 } from 'lucide-react';
import type { UserSession } from '../types/portal';
import type { DocTab } from '../components/DocEditorSuite';
import type { AlurRowKey } from '../components/AlurTabel';

export type DokumenTabId = 'rekap-dokumen' | 'inventaris' | 'personel' | 'alat';

export type ActiveTab =
  | 'panduan'
  | 'overview'
  | 'proyek'
  | 'rekap-dokumen'
  | 'layanan-slo'
  | 'inventaris'
  | 'personel'
  | 'alat'
  | 'peringatan'
  | 'akun'
  | 'rekap-absensi'
  | 'profil'
  | 'aplikasi'
  | 'pengaturan'
  | 'input-pelanggan'
  | 'data-pelanggan'
  | 'input-penawaran'
  | 'data-penawaran'
  | 'input-sales-order'
  | 'data-sales-order';

/** Halaman Master Data → Pelanggan, Penawaran dan Sales Order (hanya Marketing, Admin & Direktur; lihat SALES_MENU_ROLES). */
export const PELANGGAN_TABS: ActiveTab[] = [
  'input-pelanggan',
  'data-pelanggan',
  'input-penawaran',
  'data-penawaran',
  'input-sales-order',
  'data-sales-order',
];

/** Menu yang boleh diakses tiap peran (Overview & Inventaris selalu tersedia). */
export const TAB_ACCESS: Record<UserSession['role'], ActiveTab[]> = {
  // Direktur: review, komentar & TTD Surat Tugas
  direktur: ['panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris', 'personel', 'alat', 'peringatan', 'profil', 'aplikasi', 'pengaturan', ...PELANGGAN_TABS.filter((t) => t !== 'input-sales-order' && t !== 'input-penawaran')],
  // Direktur Utama: hak kerja sama dengan Direktur
  direktur_utama: ['panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris', 'personel', 'alat', 'peringatan', 'profil', 'aplikasi', 'pengaturan', ...PELANGGAN_TABS.filter((t) => t !== 'input-sales-order' && t !== 'input-penawaran')],
  // Admin: kontrol penuh
  teknis: ['panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris', 'personel', 'alat', 'peringatan', 'akun', 'rekap-absensi', 'profil', 'aplikasi', 'pengaturan', ...PELANGGAN_TABS],
  // Marketing: hanya Penjualan (Pelanggan, Penawaran, JO & SO). Tanpa Daftar Pekerjaan & Layanan SLO.
  sales: ['panduan', 'overview', 'inventaris', 'profil', 'aplikasi', 'pengaturan', ...PELANGGAN_TABS],
  // PJT: atur leader, review dokumen & laporan
  pjt: ['panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris', 'personel', 'alat', 'peringatan', 'profil', 'aplikasi', 'pengaturan'],
  // Tenaga Teknik: ST, JSA, Surat Jalan (langkah alur di Daftar Pekerjaan), laporan
  inspektor: ['panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris', 'personel', 'alat', 'peringatan', 'profil', 'aplikasi', 'pengaturan'],
};

/**
 * Menu "Penjualan" (Pelanggan, Penawaran, Sales Order). Hanya terlihat oleh Marketing, Admin & Direktur.
 * Satu item di sidebar; di dalamnya tiga tab ikon. Tiap tab menampilkan daftar datanya,
 * dan formulir input dibuka lewat tombol "Tambah" (bukan menu terpisah).
 */
export const SALES_MENU_ROLES: UserSession['role'][] = ['sales', 'teknis', 'direktur', 'direktur_utama'];

export const PENJUALAN_SECTIONS: {
  id: string;
  label: string;
  icon: typeof Grid3x3;
  data: ActiveTab;
  input: ActiveTab;
  tambah: string;
}[] = [
  { id: 'pelanggan', label: 'Pelanggan', icon: Building2, data: 'data-pelanggan', input: 'input-pelanggan', tambah: 'Tambah Pelanggan' },
  { id: 'penawaran', label: 'Penawaran', icon: SquarePen, data: 'data-penawaran', input: 'input-penawaran', tambah: 'Buat Penawaran' },
  { id: 'sales-order', label: 'Sales Order', icon: Table2, data: 'data-sales-order', input: 'input-sales-order', tambah: 'Create Order' },
];

/** Peran yang boleh mengubah rekap JO/SO di server (harus sama dengan aturan joSoRecords di supabase/functions/_shared/rbac.ts). */
export const JOSO_WRITER_ROLES: UserSession['role'][] = ['teknis', 'sales', 'direktur', 'direktur_utama'];

export const DOC_EDITOR_ROLES: UserSession['role'][] = ['direktur', 'direktur_utama', 'pjt', 'inspektor'];

export const TAB_META: Record<ActiveTab, { title: string; subtitle: string }> = {
  'input-penawaran': {
    title: 'INPUT PENAWARAN',
    subtitle: 'Penawaran: Buat / Ubah Surat Penawaran',
  },
  'data-penawaran': {
    title: 'DATA PENAWARAN',
    subtitle: 'Penawaran: Daftar Surat Penawaran',
  },
  'input-sales-order': {
    title: 'CREATE ORDER',
    subtitle: 'Sales Order: Penawaran yang Siap Dibuatkan Purchase Order (Job Order/Sales Order)',
  },
  'data-sales-order': {
    title: 'DATA SALES ORDER',
    subtitle: 'Sales Order: Daftar Job Order/Sales Order & Cetak Work Order',
  },
  'input-pelanggan': {
    title: 'INPUT PELANGGAN',
    subtitle: 'Master Data: Tambah / Ubah Data Pelanggan',
  },
  'data-pelanggan': {
    title: 'DATA PELANGGAN',
    subtitle: 'Master Data: Daftar Pelanggan',
  },
  overview: {
    title: 'OVERVIEW',
    subtitle: 'Pekerjaan yang Perlu Anda Tindaklanjuti, Pipeline Alur & Statistik SLO',
  },
  panduan: {
    title: 'MULAI DI SINI',
    subtitle: 'Panduan Singkat Sesuai Peran Anda, Alur Pekerjaan & Arti Istilah',
  },
  proyek: {
    title: 'DAFTAR PEKERJAAN',
    subtitle: 'Daftar Pekerjaan, Pilih Penanggung Jawab Teknik & History Proses Pekerjaan',
  },
  'layanan-slo': {
    title: 'LAYANAN SLO',
    subtitle: 'Pemeriksaan & Pengujian, Registrasi SLO dan Penerbitan SLO',
  },
  'rekap-dokumen': {
    title: 'REKAP DOKUMEN & SCAN TTD',
    subtitle: 'Arsip PDF Surat Tugas, Surat Jalan Alat & JSA',
  },
  inventaris: {
    title: 'INVENTARIS PERUSAHAAN',
    subtitle: 'Dokumen Resmi Perusahaan: Legalitas, Perizinan, Sertifikat, SOP & Template',
  },
  personel: {
    title: 'PERSONEL & TTK',
    subtitle: 'Sertifikat Kompetensi (SKTTK) & Sertifikat K3 Inspektor',
  },
  alat: {
    title: 'ALAT UJI & KALIBRASI',
    subtitle: 'Inventaris Alat Ukur Lapangan & Masa Berlaku Kalibrasi',
  },
  peringatan: {
    title: 'PERINGATAN MASA BERLAKU',
    subtitle: 'Pemantauan H-60, H-30, H-7 & Penguncian Otomatis Kedaluwarsa',
  },
  'rekap-absensi': {
    title: 'REKAP ABSENSI',
    subtitle: 'Kehadiran Pegawai, Keterlambatan & Pengaturan Lokasi Absen (Khusus Admin)',
  },
  akun: {
    title: 'KELOLA AKUN',
    subtitle: 'Tambah Pengguna, Ubah Peran, Nonaktifkan, Hapus Akun & Reset Password',
  },
  profil: {
    title: 'PROFIL LIT',
    subtitle: 'Identitas Lembaga Inspeksi Teknik & Ketentuan Layanan',
  },
  aplikasi: {
    title: 'APLIKASI',
    subtitle: 'Kumpulan Aplikasi Bantu untuk Pekerjaan Lapangan',
  },
  pengaturan: {
    title: 'PENGATURAN',
    subtitle: 'FAQ, Update Aplikasi & Hubungi Kami',
  },
};

export const VALID_TABS: ActiveTab[] = [
  'panduan', 'overview', 'proyek', 'layanan-slo', 'rekap-dokumen', 'inventaris',
  'personel', 'alat', 'peringatan', 'akun', 'rekap-absensi', 'profil', 'aplikasi', 'pengaturan', ...PELANGGAN_TABS,
];
export const VALID_DOCS: DocTab[] = ['surat-tugas', 'surat-jalan', 'jsa'];

export type NavState = { tab: ActiveTab; proj: string | null; doc: DocTab | null };

/** Popup langkah alur yang terbuka di halaman proyek; tetap terbuka saat editor dokumen ditutup. */
export type AlurRowState = { projectId: string; row: AlurRowKey; popupOnly?: boolean } | null;

/** Satu item menu utama di sidebar / bilah bawah. */
export type NavItem = {
  id: ActiveTab;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
};

/** Apakah item menu utama sedang aktif (Penjualan & Dokumen mencakup beberapa tab). */
export function isNavItemActive(item: { id: ActiveTab; label: string }, activeTab: ActiveTab): boolean {
  if (item.label === 'Penjualan') return PELANGGAN_TABS.includes(activeTab);
  if (item.label === 'Dokumen') {
    return activeTab === 'rekap-dokumen' || activeTab === 'inventaris' || activeTab === 'personel' || activeTab === 'alat';
  }
  return activeTab === item.id;
}
