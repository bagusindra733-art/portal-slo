import { describe, expect, it } from 'vitest';
import { isNewerVersion } from '../../services/appUpdate';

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
