import { describe, expect, it } from 'vitest';
import {
  buatCsvAbsensi,
  daftarTanggal,
  hariIso,
  hariKerjaDalam,
  jamDari,
  geserJam,
  jamLive,
  labelZona,
  offsetMenit,
  jarakMeter,
  potongJam,
  rekapPerPegawai,
  rentangBulan,
  selisihMenit,
  tanggalZona,
  teksJarak,
  teksSelisih,
  type AbsensiRow,
} from '../absensiUtils';

const baris = (o: Partial<AbsensiRow> & Pick<AbsensiRow, 'id' | 'tanggal'>): AbsensiRow => ({
  userId: 'a',
  curiga: '',
  masukAt: '2026-12-01T01:25:00Z',
  masukJarakM: 5,
  terlambatMenit: 0,
  pulangAt: null,
  pulangJarakM: null,
  pulangCepatMenit: 0,
  fotoMasuk: '',
  fotoPulang: '',
  ...o,
});

describe('absensiUtils', () => {
  it('menghitung jarak haversine (0,001° lintang ≈ 111 m)', () => {
    const d = jarakMeter(-3, 122, -3.001, 122);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
    expect(jarakMeter(1, 1, 1, 1)).toBe(0);
  });

  it('memakai zona WITA (UTC+8) untuk jam dan tanggal', () => {
    expect(jamLive(new Date('2026-12-04T01:25:30Z'))).toBe('09:25:30');
    expect(tanggalZona(new Date('2026-12-04T17:00:00Z'))).toBe('2026-12-05');
    expect(jamDari('2026-12-04T09:00:00Z')).toBe('17:00');
    expect(jamDari(null)).toBe('-');
  });

  it('label zona otomatis: WIB, WITA, WIT', () => {
    const t = new Date('2026-12-04T05:00:00Z');
    expect(labelZona(t, 'Asia/Jakarta')).toBe('WIB');
    expect(labelZona(t, 'Asia/Makassar')).toBe('WITA');
    expect(labelZona(t, 'Asia/Jayapura')).toBe('WIT');
    expect(labelZona(t, 'UTC')).toBe('UTC+0');
    expect(offsetMenit(t, 'Asia/Jakarta')).toBe(420);
    expect(jamLive(new Date('2026-12-04T05:00:30Z'), 'Asia/Jakarta')).toBe('12:00:30');
    expect(jamLive(new Date('2026-12-04T05:00:30Z'), 'Asia/Jayapura')).toBe('14:00:30');
  });

  it('geser jam antar zona', () => {
    expect(geserJam('09:25', -60)).toBe('08:25');
    expect(geserJam('17:00', 60)).toBe('18:00');
    expect(geserJam('00:30', -60)).toBe('23:30');
  });

  it('format jam, selisih, dan jarak', () => {
    expect(potongJam('09:25:00')).toBe('09:25');
    expect(selisihMenit('09:00', '09:25')).toBe(25);
    expect(teksSelisih(90)).toBe('1 jam 30 menit');
    expect(teksSelisih(45)).toBe('45 menit');
    expect(teksJarak(85)).toBe('85 m');
    expect(teksJarak(1250)).toBe('1,25 km');
  });

  it('rentang bulan termasuk tahun kabisat', () => {
    expect(rentangBulan('2026-02')).toEqual({ dari: '2026-02-01', sampai: '2026-02-28' });
    expect(rentangBulan('2028-02')).toEqual({ dari: '2028-02-01', sampai: '2028-02-29' });
  });

  it('rekap per pegawai: telat, pulang awal, lupa pulang (hari ini belum dihitung)', () => {
    const pegawai = [
      { userId: 'a', nama: 'Andi', role: 'inspektor', grup: 'Tenaga Teknik', wajib: true, dibuat: '2026-01-01' },
      { userId: 'b', nama: 'Budi', role: 'sales', grup: 'Marketing', wajib: true, dibuat: '2026-01-01' },
    ];
    const rows = [
      baris({ id: 1, tanggal: '2026-12-01', pulangAt: 'x' }),
      baris({ id: 2, tanggal: '2026-12-02', terlambatMenit: 10, pulangAt: 'x', pulangCepatMenit: 30 }),
      baris({ id: 3, tanggal: '2026-12-03' }),
      baris({ id: 4, tanggal: '2026-12-04' }),
    ];
    const [andi, budi] = rekapPerPegawai(pegawai, rows, '2026-12-04');
    expect(andi).toMatchObject({ hadir: 4, tepatWaktu: 3, terlambat: 1, totalMenitTerlambat: 10, pulangCepat: 1, belumPulang: 1 });
    expect(budi.hadir).toBe(0);
  });

  it('akun yang dikecualikan tidak masuk rekap', () => {
    const pegawai = [
      { userId: 'a', nama: 'Andi', role: 'inspektor', grup: 'Tenaga Teknik', wajib: true, dibuat: '2026-01-01' },
      { userId: 'd', nama: 'Direktur', role: 'direktur', grup: 'Direktur', wajib: false, dibuat: '2026-01-01' },
    ];
    const hasil = rekapPerPegawai(pegawai, [baris({ id: 9, tanggal: '2026-12-01', userId: 'd' })], '2026-12-04');
    expect(hasil.map((x) => x.userId)).toEqual(['a']);
  });

  it('CSV memakai titik koma, BOM, dan meloloskan tanda kutip', () => {
    const csv = buatCsvAbsensi([baris({ id: 1, tanggal: '2026-12-01' })], () => 'Andi; "A"');
    expect(csv.startsWith('\ufeffTanggal;Nama')).toBe(true);
    expect(csv).toContain('"Andi; ""A"""');
  });

  it('hari ISO dan daftar tanggal', () => {
    expect(hariIso('2026-12-04')).toBe(5); // Jumat
    expect(hariIso('2026-12-06')).toBe(7); // Minggu
    expect(daftarTanggal('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('hari kerja mengecualikan akhir pekan dan hari libur', () => {
    const kerja = hariKerjaDalam('2026-12-01', '2026-12-07', [1, 2, 3, 4, 5], [{ tanggal: '2026-12-03', keterangan: 'Libur' }]);
    expect(kerja).toEqual(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-07']);
  });

  it('alpa: hari kerja lewat tanpa absen/izin; hari ini, libur, akhir pekan, dan sebelum akun dibuat tidak dihitung', () => {
    const pegawai = [
      { userId: 'a', nama: 'Andi', role: 'inspektor', grup: 'TT', wajib: true, dibuat: '2026-12-01' },
      { userId: 'b', nama: 'Budi', role: 'sales', grup: 'M', wajib: true, dibuat: '2026-12-03' },
    ];
    // Rentang 1-7 Des 2026; libur Kamis 3 Des; hari ini Senin 7 Des. Hari kerja lewat: Selasa 1? (1 Des = Selasa)
    const rows = [baris({ id: 1, tanggal: '2026-12-01', userId: 'a', pulangAt: 'x' })];
    const izin = [{ id: 1, userId: 'a', tanggal: '2026-12-02', jenis: 'sakit' as const, keterangan: '' }];
    const hasil = rekapPerPegawai(pegawai, rows, '2026-12-07', {
      dari: '2026-12-01',
      sampai: '2026-12-31',
      hariKerja: [1, 2, 3, 4, 5],
      libur: [{ tanggal: '2026-12-03', keterangan: 'Libur' }],
      izin,
    });
    const andi = hasil.find((x) => x.userId === 'a')!;
    const budi = hasil.find((x) => x.userId === 'b')!;
    // Hari kerja sebelum 7 Des: 1 (hadir), 2 (sakit), 4 (Jumat) => alpa 1
    expect(andi.sakit).toBe(1);
    expect(andi.alpa).toBe(1);
    // Budi dibuat 3 Des: hari kerja sejak itu = 4 Des saja => alpa 1 (3 Des libur)
    expect(budi.alpa).toBe(1);
  });

  it('menghitung absen yang ditandai mencurigakan', () => {
    const pegawai = [{ userId: 'a', nama: 'Andi', role: 'inspektor', grup: 'TT', wajib: true, dibuat: '2026-01-01' }];
    const [x] = rekapPerPegawai(pegawai, [baris({ id: 1, tanggal: '2026-12-01', curiga: 'akurasi GPS tidak wajar' })], '2026-12-04');
    expect(x.curiga).toBe(1);
  });
});
