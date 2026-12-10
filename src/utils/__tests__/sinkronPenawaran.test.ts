import { describe, expect, it } from 'vitest';
import type { JoSoRecord, SuratPenawaran } from '../../types/portal';
import { salesOrderDariPenawaran, sinkronKlasifikasiDariPenawaran } from '../penawaranUtils';
import { rincianPekerjaan } from '../overviewUtils';

const PLTU = 'PLTU | Pembangkit Listrik Tenaga Uap';
const TM = 'Pemanfaatan-1 | Instalasi Pemanfaatan Tenaga Listrik Tegangan Menengah';

const item = (id: string, nama: string, extra: Record<string, unknown> = {}) => ({
  id, nama, jenisInstalasi: '', satuan: 'Unit', qty: 2, harga: 1000, ...extra,
});
const buatPenawaran = (items: unknown[]): SuratPenawaran =>
  ({
    id: 'p1', tanggal: '2026-11-01', noPenawaran: 'N1', perihal: '', lampiran: '', tanggalPermintaan: '',
    pelangganId: 'x', pelangganNama: 'PT X', status: 'approved', masaBerlaku: 30, ppn: 'PPN',
    denganHormat: '', catatan: '', caraPembayaran: '', items, createdAt: '', updatedAt: '',
  }) as unknown as SuratPenawaran;
const buatSO = (pnw: SuratPenawaran) => salesOrderDariPenawaran(pnw, undefined, [], 'PT X', '2026-11-02');

describe('sinkron kategori/jenis/kapasitas penawaran -> Sales Order', () => {
  it('Jasa SLO diubah menjadi Lainnya: hilang dari rincian pekerjaan, nama/harga/qty SO tetap', () => {
    const pnw = buatPenawaran([
      item('a', 'SLO PLTU 65 MW', { kategori: 'jasa', jenisInstalasi: PLTU, kapasitasNilai: 65, kapasitasSatuan: 'MW' }),
      item('b', 'SLO IPTL TM', { kategori: 'jasa', jenisInstalasi: TM }),
    ]);
    const so = buatSO(pnw);
    expect(rincianPekerjaan(so).map((x) => x.nama)).toEqual(['SLO PLTU 65 MW', 'SLO IPTL TM']);

    const diedit = buatPenawaran([
      { ...pnw.items[0] },
      item('b', 'SLO IPTL TM (nama diubah)', { kategori: 'lainnya', harga: 999999 }),
    ]);
    const hasil = sinkronKlasifikasiDariPenawaran(so, diedit);
    expect(hasil.status).toBe('diubah');
    expect(rincianPekerjaan(hasil.rec).map((x) => x.nama)).toEqual(['SLO PLTU 65 MW']);
    const b = hasil.rec.items[1];
    expect(b.kategori).toBeUndefined();
    expect(b.jenisInstalasi).toBeUndefined();
    expect(b.itemName).toBe('SLO IPTL TM'); // nama tidak ikut berubah
    expect(b.price).toBe(1000); // harga tidak ikut berubah
    expect(b.qty).toBe(2);
  });

  it('Lainnya diubah menjadi Jasa SLO: masuk rincian pekerjaan beserta jenis dan kapasitas', () => {
    const pnw = buatPenawaran([item('a', 'Pengujian tambahan', { kategori: 'lainnya' })]);
    const so = buatSO(pnw);
    expect(rincianPekerjaan(so)).toEqual([]);
    const diedit = buatPenawaran([item('a', 'Pengujian tambahan', { kategori: 'jasa', jenisInstalasi: TM, kapasitasNilai: 630, kapasitasSatuan: 'kVA' })]);
    const hasil = sinkronKlasifikasiDariPenawaran(so, diedit);
    expect(rincianPekerjaan(hasil.rec)).toEqual([{ id: so.items[0].id, nama: 'Pengujian tambahan', jenis: 'IPTL TM', jenisLengkap: 'Instalasi Pemanfaatan Tenaga Listrik Tegangan Menengah', kapasitas: '630 kVA' }]);
    expect(hasil.rec.jenisInstalasiPenawaran).toBe(TM);
  });

  it('tidak ada perubahan -> status sama dan rekaman tidak diganti', () => {
    const pnw = buatPenawaran([item('a', 'SLO PLTU', { kategori: 'jasa', jenisInstalasi: PLTU })]);
    const so = buatSO(pnw);
    const hasil = sinkronKlasifikasiDariPenawaran(so, pnw);
    expect(hasil.status).toBe('sama');
    expect(hasil.rec).toBe(so);
  });

  it('jumlah item berbeda -> dilewati, SO tidak disentuh', () => {
    const pnw = buatPenawaran([item('a', 'SLO PLTU', { kategori: 'jasa', jenisInstalasi: PLTU })]);
    const so = buatSO(pnw);
    const lebih = buatPenawaran([...pnw.items, item('c', 'Item baru', { kategori: 'jasa', jenisInstalasi: TM })]);
    const hasil = sinkronKlasifikasiDariPenawaran(so, lebih);
    expect(hasil.status).toBe('dilewati');
    expect(hasil.rec).toBe(so);
  });

  it('SO lama tanpa penanda dicocokkan menurut urutan lalu diberi penanda', () => {
    const pnw = buatPenawaran([item('a', 'SLO A', { kategori: 'jasa', jenisInstalasi: PLTU }), item('b', 'Transport', { kategori: 'mobilisasi' })]);
    const so = buatSO(pnw);
    const lama = { ...so, items: so.items.map(({ penawaranItemId: _x, ...sisa }) => sisa) } as unknown as JoSoRecord;
    const diedit = buatPenawaran([item('a', 'SLO A', { kategori: 'jasa', jenisInstalasi: TM }), item('b', 'Transport', { kategori: 'mobilisasi' })]);
    const hasil = sinkronKlasifikasiDariPenawaran(lama, diedit);
    expect(hasil.status).toBe('diubah');
    expect(hasil.rec.items[0].jenisInstalasi).toBe(TM);
    expect(hasil.rec.items.map((x) => x.penawaranItemId)).toEqual(['a', 'b']);
  });
});
