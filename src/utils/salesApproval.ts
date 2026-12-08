import type { JoSoRecord, SalesApprovalStatus, SuratPenawaran } from '../types/portal';

export function approvalStatusPenawaran(record: Pick<SuratPenawaran, 'approvalStatus' | 'status'>): SalesApprovalStatus {
  if (record.approvalStatus) return record.approvalStatus;
  if (record.status === 'approved') return 'approved';
  if (record.status === 'submit') return 'submitted';
  if (record.status === 'rejected') return 'revision';
  return 'draft';
}

export function approvalStatusSalesOrder(record: Pick<JoSoRecord, 'approvalStatus' | 'status'>): SalesApprovalStatus {
  if (record.approvalStatus) return record.approvalStatus;
  if (record.status === 'draft') return 'draft';
  if (record.status === 'submit') return 'submitted';
  if (record.status === 'cancelled') return 'revision';
  return 'approved';
}

export function labelApprovalStatus(status: SalesApprovalStatus): string {
  switch (status) {
    case 'submitted':
      return 'Menunggu pengesahan';
    case 'approved':
      return 'Sudah ditandatangani';
    case 'revision':
      return 'Perlu revisi';
    default:
      return 'Draft';
  }
}

export function isSelectedSigner(userName: string, signerName: string): boolean {
  const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
  return normalize(userName) !== '' && normalize(userName) === normalize(signerName);
}
