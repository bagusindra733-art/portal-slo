import { lazyRetry } from '../utils/lazyRetry';

// Halaman besar dimuat saat menunya dibuka (code splitting), bukan sekaligus saat login.
export const DaftarPekerjaan = lazyRetry(() => import('../components/DaftarPekerjaan'), 'DaftarPekerjaan');
export const ProjectWorkflow = lazyRetry(() => import('../components/ProjectWorkflow'), 'ProjectWorkflow');
export const DocEditorSuite = lazyRetry(() => import('../components/DocEditorSuite'), 'DocEditorSuite');
export const ResourcesManager = lazyRetry(() => import('../components/ResourcesManager'), 'ResourcesManager');
export const RekapDokumen = lazyRetry(() => import('../components/RekapDokumen'), 'RekapDokumen');
export const InventarisPerusahaan = lazyRetry(() => import('../components/InventarisPerusahaan'), 'InventarisPerusahaan');
export const KelolaAkun = lazyRetry(() => import('../components/KelolaAkun'), 'KelolaAkun');
export const RekapAbsensi = lazyRetry(() => import('../components/RekapAbsensi'), 'RekapAbsensi');
export const PanduanMenu = lazyRetry(() => import('../components/PanduanMenu'), 'PanduanMenu');
export const LayananSlo = lazyRetry(() => import('../components/LayananSlo'), 'LayananSlo');
export const InputPelanggan = lazyRetry(() => import('../components/PelangganMenu'), 'InputPelanggan');
export const DataPelanggan = lazyRetry(() => import('../components/PelangganMenu'), 'DataPelanggan');
export const InputPenawaran = lazyRetry(() => import('../components/PenawaranMenu'), 'InputPenawaran');
export const DataPenawaran = lazyRetry(() => import('../components/PenawaranMenu'), 'DataPenawaran');
export const CreateOrder = lazyRetry(() => import('../components/SalesOrderMenu'), 'CreateOrder');
export const DataSalesOrder = lazyRetry(() => import('../components/SalesOrderMenu'), 'DataSalesOrder');
export const AplikasiMenu = lazyRetry(() => import('../components/AplikasiMenu'), 'AplikasiMenu');
export const PengaturanMenu = lazyRetry(() => import('../components/PengaturanMenu'), 'PengaturanMenu');
