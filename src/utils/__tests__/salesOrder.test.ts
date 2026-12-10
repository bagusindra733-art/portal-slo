import { describe, expect, it } from 'vitest';
import { penawaranSiapPO, salesOrderDariPenawaran, suggestNoPO } from '../penawaranUtils';
import type { Pelanggan, SuratPenawaran } from '../../types/portal';

const pnw = (over: Partial<SuratPenawaran>): SuratPenawaran =>
  ({
    id: 'p1',
    tanggal: '2026-07-24',
    noPenawaran: '139/SDP/PNW/VII/2026',
    perihal: 'Penawaran SLO',
    lampiran: '1 (Satu) Lembar',
    tanggalPermintaan: '',
    pelangganId: 'pel1',
    pelangganNama: 'UD. Dedi Dewanto',
    jenisPekerjaan: 'PLTD | Pembangkit Listrik Tenaga Diesel (PLTD)',
    status: 'submit',
    masaBerlaku: 30,
    ppn: 'PPN',
    denganHormat: '',
    catatan: '',
    caraPembayaran: '',
    items: [{ id: 'i1', nama: 'SLO PLTD 1 x 750 kVA', jenisInstalasi: 'PLTD', satuan: 'Unit', qty: 1, harga: 9500000 }],
    createdAt: '',
    updatedAt: '',
    ...over,
  }) as SuratPenawaran;

describe('suggestNoPO', () => {
  it('memakai format urut 3 digit/WO/SDP/bulan romawi/tahun', () => {
    expect(suggestNoPO([], '2026-07-15')).toBe('001/WO/SDP/VII/2026');
  });
  it('melanjutkan nomor terbesar pada tahun yang sama saja', () => {
    const recs = [
      { poNo: '041/WO/SDP/VII/2026', poDate: '2026-07-15' },
      { poNo: '040/WO/SDP/VII/2026', poDate: '2026-07-16' },
      { poNo: '037/WO/SDP/VII/2025', poDate: '2025-07-07' },
    ];
    expect(suggestNoPO(recs, '2026-07-24')).toBe('042/WO/SDP/VII/2026');
    expect(suggestNoPO(recs, '2025-08-01')).toBe('038/WO/SDP/VIII/2025');
  });
});

describe('penawaranSiapPO', () => {
  it('hanya penawaran yang disahkan dan belum menjadi Sales Order', () => {
    const list = [
      pnw({ id: 'a', status: 'submit' }),
      pnw({ id: 'b', status: 'draft', noPenawaran: 'b' }),
      pnw({ id: 'c', status: 'approved', noPenawaran: 'c' }),
      pnw({ id: 'd', status: 'rejected', noPenawaran: 'd' }),
      pnw({ id: 'e', status: 'submit', approvalStatus: 'approved', noPenawaran: 'e' }),
    ];
    const hasil = penawaranSiapPO(list, [{ penawaranId: 'c', noPenawaran: 'c' }]);
    expect(hasil.map((p) => p.id)).toEqual(['e']);
  });
});

describe('salesOrderDariPenawaran', () => {
  it('menyalin data penawaran dan menyiapkan PO baru', () => {
    const pel = { alamat: 'Jl. Raya 1', kabKota: 'Gresik', npwp: '01.2', namaPic: 'Budi', telp1: '0812', telp2: '' } as Pelanggan;
    const so = salesOrderDariPenawaran(pnw({ penandatangan: 'Nur Mahmula, SE' }), pel, [], 'UD. Dedi Dewanto', '2026-07-28');
    expect(so.penawaranId).toBe('p1');
    expect(so.poNo).toBe('001/WO/SDP/VII/2026');
    expect(so.ppnRate).toBe(11);
    expect(so.items[0]).toMatchObject({ itemName: 'SLO PLTD 1 x 750 kVA', price: 9500000, qty: 1 });
    expect(so.kontakNama).toBe('Budi');
    expect(so.penandatangan).toBe('Nur Mahmula, SE');
    expect(so.approvalStatus).toBe('draft');
  });
  it('Non PPN → ppnRate 0', () => {
    const so = salesOrderDariPenawaran(pnw({ ppn: 'Non PPN' }), undefined, [], 'X', '2026-07-28');
    expect(so.ppnRate).toBe(0);
  });
});

describe('format nomor dari nomor urut (penomoran server)', () => {
  it('nomor PO: urut 3 digit, bulan romawi, tahun dari tanggal', async () => {
    const { formatNoPO } = await import('../penawaranUtils');
    expect(formatNoPO(41, '2026-07-15')).toBe('041/WO/SDP/VII/2026');
    expect(formatNoPO(1, '2027-01-02')).toBe('001/WO/SDP/I/2027');
    expect(formatNoPO(1234, '2026-12-31')).toBe('1234/WO/SDP/XII/2026');
  });

  it('nomor penawaran: urut tanpa nol di depan', async () => {
    const { formatNoPenawaran } = await import('../penawaranUtils');
    expect(formatNoPenawaran(7, '2026-03-05')).toBe('7/SDP/PNW/III/2026');
  });

  it('format dan usulan lokal menghasilkan nomor yang sama untuk urut yang sama', async () => {
    const { formatNoPO, suggestNoPO } = await import('../penawaranUtils');
    const recs = [{ poNo: '041/WO/SDP/VII/2026', poDate: '2026-07-10' }];
    expect(suggestNoPO(recs, '2026-07-24')).toBe(formatNoPO(42, '2026-07-24'));
  });
});
