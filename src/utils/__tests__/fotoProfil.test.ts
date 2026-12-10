import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bacaFotoLokal, kotakTengah, simpanFotoLokal } from '../fotoProfil';

describe('foto profil', () => {
  it('kotakTengah: persegi terbesar di tengah gambar', () => {
    expect(kotakTengah(1000, 600)).toEqual({ sx: 200, sy: 0, sisi: 600 });
    expect(kotakTengah(600, 1000)).toEqual({ sx: 0, sy: 200, sisi: 600 });
    expect(kotakTengah(500, 500)).toEqual({ sx: 0, sy: 0, sisi: 500 });
  });

  describe('cadangan per perangkat', () => {
    // Lingkungan uji = node (tanpa localStorage), jadi dipasang tiruan sederhana.
    beforeEach(() => {
      const store = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('simpan, baca (tak peduli huruf besar), dan hapus', () => {
      simpanFotoLokal('Siti', 'data:image/jpeg;base64,AAA');
      expect(bacaFotoLokal('siti')).toBe('data:image/jpeg;base64,AAA');
      simpanFotoLokal('siti', '');
      expect(bacaFotoLokal('Siti')).toBe('');
    });

    it('tanpa username: kosong / ditolak', () => {
      expect(bacaFotoLokal(undefined)).toBe('');
      expect(() => simpanFotoLokal(undefined, 'x')).toThrow();
    });
  });
});
