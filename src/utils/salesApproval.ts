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

const SIGNER_DEFAULT = 'Nur Mahmula, SE';

/**
 * Jumlah Penawaran dan Sales Order yang menunggu pengesahan akun ini.
 * Hanya dokumen berstatus "Menunggu pengesahan" yang penandatangan pilihannya sama dengan nama akun
 * (kosong = Direktur, Nur Mahmula, SE), sehingga Direktur dan Direktur Utama masing-masing hanya menghitung bagiannya.
 */
export function hitungMenungguPengesahan(
  penawaran: Pick<SuratPenawaran, 'approvalStatus' | 'status' | 'penandatangan'>[],
  salesOrder: Pick<JoSoRecord, 'approvalStatus' | 'status' | 'penandatangan'>[],
  userName: string,
): { penawaran: number; salesOrder: number; total: number } {
  const untukSaya = (signer?: string) => isSelectedSigner(userName, signer ?? SIGNER_DEFAULT);
  const p = penawaran.filter((r) => approvalStatusPenawaran(r) === 'submitted' && untukSaya(r.penandatangan)).length;
  const s = salesOrder.filter((r) => approvalStatusSalesOrder(r) === 'submitted' && untukSaya(r.penandatangan)).length;
  return { penawaran: p, salesOrder: s, total: p + s };
}
