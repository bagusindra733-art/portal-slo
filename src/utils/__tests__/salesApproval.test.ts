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
