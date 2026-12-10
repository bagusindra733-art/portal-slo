import { describe, expect, it } from 'vitest';
import { adaBuildBaru, apkSudahDicoba, isNewerVersion, persenUnduh, urlApkLangsung } from '../../services/appUpdate';
import { FAQ, cariFaq } from '../../data/faq';

describe('app update version check', () => {
  it('detects a remote versionCode higher than the installed one', () => {
    expect(isNewerVersion(1, 2)).toBe(true);
  });

  it('does not offer downgrade or the same version', () => {
    expect(isNewerVersion(2, 1)).toBe(false);
    expect(isNewerVersion(2, 2)).toBe(false);
  });

  it('rejects invalid version codes', () => {
    expect(isNewerVersion(Number.NaN, 2)).toBe(false);
    expect(isNewerVersion(1, Number.NaN)).toBe(false);
  });
});

describe('pembaruan web (ID build)', () => {
  it('mendeteksi build baru hanya bila ID berbeda', () => {
    expect(adaBuildBaru('abc', 'def')).toBe(true);
    expect(adaBuildBaru('abc', 'abc')).toBe(false);
  });

  it('tidak memicu pembaruan saat dev atau info server kosong', () => {
    expect(adaBuildBaru('dev', 'def')).toBe(false);
    expect(adaBuildBaru('abc', null)).toBe(false);
    expect(adaBuildBaru('abc', undefined)).toBe(false);
    expect(adaBuildBaru('abc', '')).toBe(false);
  });
});

describe('pembaruan APK', () => {
  it('mencari tautan langsung .apk dari metadata', () => {
    const apk = 'https://github.com/x/y/releases/download/V1/app-release.apk';
    expect(urlApkLangsung({ versionCode: 2, apkUrl: apk })).toBe(apk);
    expect(urlApkLangsung({ versionCode: 2, downloadUrl: 'https://github.com/x/y/releases', releaseUrl: apk })).toBe(apk);
    expect(urlApkLangsung({ versionCode: 2, downloadUrl: 'https://github.com/x/y/releases' })).toBeUndefined();
  });

  it('menolak tautan non-HTTPS', () => {
    expect(urlApkLangsung({ versionCode: 2, apkUrl: 'http://example.com/app.apk' })).toBeUndefined();
  });

  it('menghitung persen unduhan', () => {
    expect(persenUnduh(50, 200)).toBe(25);
    expect(persenUnduh(300, 200)).toBe(100);
    expect(persenUnduh(10, 0)).toBeNull();
    expect(persenUnduh(Number.NaN, 100)).toBeNull();
  });
});

describe('pengaman unduh berulang', () => {
  it('hanya menandai bila versi sama, sesi aplikasi sudah berganti', () => {
    expect(apkSudahDicoba({ kode: 2, sesi: 'a' }, 2, 'b')).toBe(true);
    expect(apkSudahDicoba({ kode: 2, sesi: 'a' }, 2, 'a')).toBe(false); // masih sesi yang sama (installer dibatalkan)
    expect(apkSudahDicoba({ kode: 1, sesi: 'a' }, 2, 'b')).toBe(false); // percobaan untuk versi lain
    expect(apkSudahDicoba(null, 2, 'b')).toBe(false);
  });
});

describe('FAQ', () => {
  it('id unik dan setiap item terisi', () => {
    expect(new Set(FAQ.map((f) => f.id)).size).toBe(FAQ.length);
    for (const f of FAQ) {
      expect(f.tanya.length).toBeGreaterThan(5);
      expect(f.jawab.length).toBeGreaterThan(20);
    }
  });

  it('pencarian tidak membedakan huruf besar/kecil dan kosong = semua', () => {
    expect(cariFaq(FAQ, '')).toHaveLength(FAQ.length);
    expect(cariFaq(FAQ, '  PASSWORD ').length).toBeGreaterThan(0);
    expect(cariFaq(FAQ, 'zzzxxxqqq')).toHaveLength(0);
  });
});
