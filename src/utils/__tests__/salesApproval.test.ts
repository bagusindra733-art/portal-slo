import { describe, expect, it } from 'vitest';
import { approvalStatusPenawaran, approvalStatusSalesOrder, isSelectedSigner } from '../salesApproval';

describe('sales document approval states', () => {
  it('uses explicit approval state and recognizes legacy status fields', () => {
    expect(approvalStatusPenawaran({ status: 'submit' })).toBe('submitted');
    expect(approvalStatusPenawaran({ status: 'approved' })).toBe('approved');
    expect(approvalStatusPenawaran({ status: 'submit', approvalStatus: 'revision' })).toBe('revision');
    expect(approvalStatusSalesOrder({ status: 'in_progress' })).toBe('approved');
    expect(approvalStatusSalesOrder({ status: 'cancelled' })).toBe('revision');
    expect(approvalStatusSalesOrder({ status: 'approved', approvalStatus: 'draft' })).toBe('draft');
  });

  it('matches the selected signer account by full name, ignoring case and repeated spaces only', () => {
    expect(isSelectedSigner('Nur Mahmula, SE', 'Nur Mahmula, SE')).toBe(true);
    expect(isSelectedSigner(' nur   mahmula, se ', 'Nur Mahmula, SE')).toBe(true);
    expect(isSelectedSigner('Nur Mahmula', 'Nur Mahmula, SE')).toBe(false);
  });
});

import { hitungMenungguPengesahan } from '../salesApproval';

describe('hitungMenungguPengesahan', () => {
  const dju = 'Ir. S. Djoko Purwanto, MMT';
  const pnw = [
    { status: 'submit' as const, penandatangan: dju },
    { status: 'submit' as const },
    { status: 'draft' as const, penandatangan: dju },
    { status: 'approved' as const, penandatangan: dju },
  ];
  const so = [
    { status: 'draft' as const, approvalStatus: 'submitted' as const, penandatangan: dju },
    { status: 'draft' as const, approvalStatus: 'draft' as const, penandatangan: dju },
  ];
  it('menghitung hanya dokumen untuk penandatangan akun ini', () => {
    expect(hitungMenungguPengesahan(pnw, so, dju)).toEqual({ penawaran: 1, salesOrder: 1, total: 2 });
    expect(hitungMenungguPengesahan(pnw, so, 'Nur Mahmula, SE')).toEqual({ penawaran: 1, salesOrder: 0, total: 1 });
    expect(hitungMenungguPengesahan(pnw, so, '')).toEqual({ penawaran: 0, salesOrder: 0, total: 0 });
  });
});

import { isDirektur } from '../../types/portal';

describe('isDirektur', () => {
  it('Direktur dan Direktur Utama sama-sama dikenali, peran lain tidak', () => {
    expect(isDirektur('direktur')).toBe(true);
    expect(isDirektur('direktur_utama')).toBe(true);
    expect(isDirektur('sales')).toBe(false);
    expect(isDirektur(undefined)).toBe(false);
  });
});
