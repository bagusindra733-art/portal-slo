/**
 * Data contoh (fiktif) untuk Master Data Pelanggan, Penawaran, dan Sales Order.
 * Semua nama perusahaan, alamat, telepon, dan NPWP di sini rekaan, hanya untuk demo.
 * Dipakai oleh seedDatabase() dan tombol "kembalikan ke contoh awal".
 */
import {
  DOC_CONFIG,
  jenisSojoByKode,
  type JoSoDetailItem,
  type JoSoRecord,
  type JoSoStatus,
  type Pelanggan,
  type SuratPenawaran,
} from '../types/portal';
import {
  DEFAULT_CARA_PEMBAYARAN,
  DEFAULT_CATATAN,
  DEFAULT_DATA_PERSYARATAN,
  DEFAULT_UP,
  PPN_RATE,
} from '../utils/penawaranUtils';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const bulanRomawi = (iso: string) => ROMAN[Number(iso.slice(5, 7)) - 1];
const tahun = (iso: string) => iso.slice(0, 4);

/* ------------------------------------------------------------------ */
/* 3 pelanggan                                                         */
/* ------------------------------------------------------------------ */

type PelRow = [
  prefix: string,
  nama: string,
  alamat: string,
  provinsi: string,
  kabKota: string,
  namaPic: string,
  telp: string,
  email: string,
  npwp: string,
  klasifikasi: string,
  kualifikasi: string,
];

const PEL_ROWS: PelRow[] = [
  ['PT', 'Surya Mandiri Logam', 'Jl. Raya Gresik KM 12, Kec. Kebomas', 'JAWA TIMUR', 'KABUPATEN GRESIK', 'Hendra Wijaya', '081234500101', 'k3@suryamandirilogam.example', '01.234.567.8-611.000', 'Manufaktur Logam', 'Non Small Business'],
  ['PT', 'Tirta Energi Nusantara', 'Kawasan SIER Rungkut Blok C-14', 'JAWA TIMUR', 'KOTA SURABAYA', 'Dewi Kusumawati', '081234500102', 'umum@tirtaenergi.example', '02.345.678.9-612.000', 'Pengolahan Air & Energi', 'Non Small Business'],
  ['CV', 'Mitra Karya Elektrik', 'Jl. Ahmad Yani No. 88, Kec. Waru', 'JAWA TIMUR', 'KABUPATEN SIDOARJO', 'Slamet Riyadi', '081234500103', 'admin@mitrakaryaelektrik.example', '03.456.789.0-643.000', 'Kontraktor Kelistrikan', 'Small Business'],
];

export function contohPelanggan(): Pelanggan[] {
  return PEL_ROWS.map((r, i) => {
    const at = `2026-0${i < 5 ? 6 : 7}-${String(5 + i * 2).padStart(2, '0')}T03:00:00.000Z`;
    return {
      id: `pel-contoh-${i + 1}`,
      idPelanggan: String(i + 1),
      email: r[7],
      nama: r[1],
      alamat: r[2],
      provinsi: r[3],
      kabKota: r[4],
      namaPic: r[5],
      telp1: r[6],
      telp2: '',
      npwp: r[8],
      companyType: 'Company',
      companyPrefix: r[0],
      companyClassification: r[9],
      companyQualification: r[10],
      createdAt: at,
      updatedAt: at,
    };
  });
}

/* ------------------------------------------------------------------ */
/* 3 penawaran (nomor 1-3)                                             */
/* ------------------------------------------------------------------ */

/** Kode jenis instalasi untuk data contoh; indeks 0-9 tetap sama seperti daftar lama. */
const JENIS_CONTOH = ['PLTU', 'PLTD', 'PLTS', 'PLTG', 'PLTGU', 'Pemanfaatan-2', 'Pemanfaatan-1', 'Pemanfaatan-0', 'Transmisi 0', 'Distribusi 0'];
const jenisContoh = (i: number): string => jenisSojoByKode(JENIS_CONTOH[i]) ?? JENIS_CONTOH[i];

type ItemRow = [nama: string, satuan: string, qty: number, harga: number, kategori: 'jasa' | 'mobilisasi'];

interface PnwRow {
  pel: number; // indeks pelanggan (0-2)
  tanggal: string;
  permintaan: string;
  jenis: number; // indeks JENIS_CONTOH (kode jenis instalasi)
  perihal: string;
  status: string;
  ppn: 'PPN' | 'Non PPN';
  items: ItemRow[];
}

const PNW_ROWS: PnwRow[] = [
  {
    pel: 0, tanggal: '2026-07-06', permintaan: '2026-06-29', jenis: 1, perihal: 'Penawaran SLO PLTD 2 x 1.000 kVA', status: 'approved', ppn: 'PPN',
    items: [
      ['SLO PLTD Genset #1 1.000 kVA', 'Unit', 1, 18500000, 'jasa'],
      ['SLO PLTD Genset #2 1.000 kVA', 'Unit', 1, 18500000, 'jasa'],
      ['Uji emisi gas buang & pembumian', 'Paket', 1, 6000000, 'jasa'],
      ['Transport dan akomodasi Gresik', 'Lot', 1, 1500000, 'mobilisasi'],
    ],
  },
  {
    pel: 1, tanggal: '2026-07-21', permintaan: '2026-07-14', jenis: 6, perihal: 'Penawaran SLO Instalasi Pemanfaatan TM 1.600 kVA', status: 'approved', ppn: 'PPN',
    items: [
      ['SLO Pemanfaatan TM Gardu 1.600 kVA', 'Unit', 1, 14000000, 'jasa'],
      ['Pengujian relay proteksi & kabel TM', 'Paket', 1, 7500000, 'jasa'],
    ],
  },
  {
    pel: 2, tanggal: '2026-08-04', permintaan: '2026-07-30', jenis: 9, perihal: 'Penawaran SLO Distribusi JTM 20 kV', status: 'approved', ppn: 'PPN',
    items: [
      ['SLO Jaringan Distribusi JTM 20 kV 4,5 kms', 'Paket', 1, 21000000, 'jasa'],
      ['SLO Gardu Distribusi 400 kVA', 'Unit', 3, 4200000, 'jasa'],
      ['Mobilisasi Tim & Alat Sidoarjo', 'Lot', 1, 1200000, 'mobilisasi'],
    ],
  },
];

/** Data contoh: penawaran bernomor 1, 2, 3 (urut sama dengan PO 001-003 dan proyek 001-003). */
const NOMOR_PNW_AWAL = 1;

const noPenawaran = (i: number, tanggal: string) => `${NOMOR_PNW_AWAL + i}/SDP/PNW/${bulanRomawi(tanggal)}/${tahun(tanggal)}`;

export function contohPenawaran(pelanggan: Pelanggan[]): SuratPenawaran[] {
  const ttd = DOC_CONFIG.penandatangan[0]?.nama ?? DOC_CONFIG.workOrder.penandatangan.nama;
  const rows = PNW_ROWS.map((r, i): SuratPenawaran => {
    const pel = pelanggan[r.pel];
    const at = `${r.tanggal}T02:00:00.000Z`;
    return {
      id: `pnw-contoh-${i + 1}`,
      tanggal: r.tanggal,
      noPenawaran: noPenawaran(i, r.tanggal),
      perihal: r.perihal,
      lampiran: '1 (Satu) Lembar',
      up: DEFAULT_UP,
      penandatangan: ttd,
      tanggalPermintaan: r.permintaan,
      pelangganId: pel.id,
      pelangganNama: `${pel.companyPrefix}${pel.companyPrefix.length <= 3 ? '.' : ''} ${pel.nama}`,
      status: r.status,
      masaBerlaku: 30,
      ppn: r.ppn,
      denganHormat:
        `<p>Menindaklanjuti permintaan mengenai ${r.perihal.replace(/^Penawaran /, '')} ` +
        `yang berlokasi di ${pel.kabKota.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())}, ` +
        'maka dengan ini disampaikan penawaran harga sebagai berikut:</p>',
      catatan: DEFAULT_CATATAN,
      caraPembayaran: DEFAULT_CARA_PEMBAYARAN,
      dataPersyaratan: DEFAULT_DATA_PERSYARATAN,
      items: r.items.map(([nama, satuan, qty, harga, kategori], k) => ({
        id: `pnw-contoh-${i + 1}-it${k + 1}`,
        nama,
        kategori,
        jenisInstalasi: kategori === 'jasa' ? jenisContoh(r.jenis) : '',
        satuan,
        qty,
        harga,
      })),
      createdAt: at,
      updatedAt: at,
    };
  });
  // Terbaru di atas, sama seperti urutan saat penawaran baru disimpan.
  return rows.reverse();
}

/* ------------------------------------------------------------------ */
/* 3 sales order / PO (nomor 001-003)                                  */
/* ------------------------------------------------------------------ */

interface SoRow {
  /** Indeks penawaran (0-2) asal SO. */
  pnw: number;
  poDate: string;
  durasiBulan: number;
  dp: number;
  status: JoSoStatus;
  title: string;
}

const SO_ROWS: SoRow[] = [
  { pnw: 0, poDate: '2026-07-15', durasiBulan: 3, dp: 50, status: 'completed', title: 'SLO PLTD 2 x 1.000 kVA PT Surya Mandiri Logam' },
  { pnw: 1, poDate: '2026-07-29', durasiBulan: 3, dp: 50, status: 'in_progress', title: 'SLO Pemanfaatan TM 1.600 kVA PT Tirta Energi' },
  { pnw: 2, poDate: '2026-08-14', durasiBulan: 2, dp: 50, status: 'approved', title: 'SLO Distribusi JTM 20 kV CV Mitra Karya Elektrik' },
];

const tambahBulan = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setMonth(d.getMonth() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function contohSalesOrder(pelanggan: Pelanggan[], penawaran: SuratPenawaran[]): JoSoRecord[] {
  const ttd = DOC_CONFIG.penandatangan[0]?.nama ?? DOC_CONFIG.workOrder.penandatangan.nama;
  // Nomor PO urut per tahun mengikuti tanggal PO.
  const urut = [...SO_ROWS].sort((a, b) => a.poDate.localeCompare(b.poDate));
  const poNoOf = (r: SoRow) => `${String(urut.indexOf(r) + 1).padStart(3, '0')}/WO/SDP/${bulanRomawi(r.poDate)}/${tahun(r.poDate)}`;

  const rows = SO_ROWS.map((r, i): JoSoRecord => {
    let pel: Pelanggan;
    let tanggalPenawaran: string;
    let noPnw: string;
    let perihal: string;
    let permintaan: string;
    let jenis: string;
    let ppnRate: number;
    let masaBerlaku = 30;
    let items: JoSoDetailItem[];
    let penawaranId: string | undefined;

    {
      const p = penawaran.find((x) => x.id === `pnw-contoh-${r.pnw + 1}`)!;
      pel = pelanggan.find((x) => x.id === p.pelangganId)!;
      tanggalPenawaran = p.tanggal;
      noPnw = p.noPenawaran;
      perihal = p.perihal;
      permintaan = p.tanggalPermintaan;
      jenis = p.items.find((x) => x.jenisInstalasi)?.jenisInstalasi ?? '';
      ppnRate = p.ppn === 'PPN' ? PPN_RATE : 0;
      masaBerlaku = p.masaBerlaku;
      penawaranId = p.id;
      items = p.items.map((it, k) => ({
        id: `so-contoh-${i + 1}-it${k + 1}`,
        itemName: it.nama,
        satuan: it.satuan,
        price: it.harga,
        qty: it.qty,
        kategori: PNW_ROWS[r.pnw].items[k][4],
        ...(p.items[k].jenisInstalasi ? { jenisInstalasi: p.items[k].jenisInstalasi } : {}),
      }));
    }

    const nama = `${pel.companyPrefix}${pel.companyPrefix.length <= 3 ? '.' : ''} ${pel.nama}`;
    const alamatLengkap = `${nama} | ${pel.alamat}, ${pel.kabKota}`;
    const poNo = poNoOf(r);
    const at = `${r.poDate}T04:00:00.000Z`;
    const selesai = r.status === 'completed';

    return {
      id: `so-contoh-${i + 1}`,
      ...(penawaranId ? { penawaranId } : {}),
      tanggalPenawaran,
      noPenawaran: noPnw,
      perihal,
      lampiran: '1 (Satu) Lembar',
      tanggalPermintaan: permintaan,
      kepadaAlamat: alamatLengkap,
      namaPerusahaan: nama,
      alamatPerusahaan: pel.alamat,
      kota: pel.kabKota,
      npwp: pel.npwp,
      kontakNama: pel.namaPic,
      kontakTelp: pel.telp1,
      penandatangan: ttd,
      jenisInstalasiPenawaran: jenis,
      status: r.status,
      masaBerlaku,
      ppnRate,
      items,
      poNo,
      title: r.title,
      poDate: r.poDate,
      poExpiredDate: tambahBulan(r.poDate, r.durasiBulan),
      dp: r.dp,
      pelangganAlamat: alamatLengkap,
      jenisInstalasiJo: jenis,
      paymentTerm: r.dp >= 100 ? 'Cash 100%' : r.dp <= 0 ? 'Termin 100% setelah SLO terbit' : `DP ${r.dp}, PL ${100 - r.dp}`,
      documents: [],
      ...(selesai ? { salesMessage: `Pekerjaan ${poNo} selesai, SLO telah terbit.` } : {}),
      updatedAt: at,
    };
  });
  // Terbaru di atas.
  return rows.sort((a, b) => b.poDate.localeCompare(a.poDate));
}
