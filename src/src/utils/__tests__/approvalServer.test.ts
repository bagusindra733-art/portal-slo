import { describe, expect, it } from 'vitest';
import { approvalCheck } from '../../../supabase/functions/_shared/approval';

const pnw = (approvalStatus: string, extra = {}) => ({ suratPenawaran: [{ id: 'p1', approvalStatus, ...extra }] });
const so = (price: number, jenis: string, approvalStatus = 'approved') => ({
  joSoRecords: [{ id: 's1', approvalStatus, items: [{ price, jenisInstalasi: jenis }] }],
});

describe('pengaman pengesahan di server', () => {
  it('Marketing tidak bisa mengesahkan sendiri', () => {
    expect(approvalCheck('sales', pnw('submitted'), pnw('approved'))).not.toBeNull();
    expect(approvalCheck('sales', {}, pnw('approved'))).not.toBeNull();
    expect(approvalCheck('sales', {}, { joSoRecords: [{ id: 's2', status: 'approved' }] })).not.toBeNull();
  });
  it('Marketing tidak bisa mengubah nilai dokumen yang sudah ditandatangani', () => {
    expect(approvalCheck('sales', so(100, 'a'), so(1, 'a'))).not.toBeNull();
  });
  it('alur sah tetap diterima', () => {
    expect(approvalCheck('sales', pnw('draft'), pnw('submitted'))).toBeNull();
    expect(approvalCheck('sales', pnw('approved'), pnw('draft'))).toBeNull();
    expect(approvalCheck('sales', pnw('approved'), pnw('approved'))).toBeNull();
    expect(approvalCheck('sales', so(100, 'a'), so(100, 'b'))).toBeNull();
    expect(approvalCheck('sales', pnw('approved'), {})).toBeNull();
    expect(approvalCheck('direktur', pnw('submitted'), pnw('approved'))).toBeNull();
  });
});
