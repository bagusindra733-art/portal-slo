import type { Dispatch, SetStateAction } from 'react';
import { isDirektur } from '../../types/portal';
import { DOC_CONFIG, type AppDatabaseState, type JoSoRecord, type Pelanggan, type SuratPenawaran } from '../../types/portal';
import { findSignature, isoToday, syncJoSoToProject } from '../../utils/portalUtils';
import { approvalStatusPenawaran, approvalStatusSalesOrder, isSelectedSigner } from '../../utils/salesApproval';
import { formatNoPenawaran, newId, sinkronKlasifikasiDariPenawaran, suggestNoPenawaran, tahunBulanDari } from '../../utils/penawaranUtils';
import { ambilNomorBebas } from '../../services/nomorApi';
import type { DocTab } from '../../components/DocEditorSuite';
import type { ActiveTab, AlurRowState } from '../navConfig';

/** Aksi menu Penjualan: Pelanggan, Penawaran, Sales Order (dan rekap JO/SO di baliknya). */
export function useSalesHandlers({
  db,
  userName,
  setDb,
  showToast,
  handleNavigate,
  setEditingPelangganId,
  setEditingPenawaranId,
  setActiveTab,
  setSelectedProjectId,
  setAlurRow,
  setDocView,
  setMobileMenuOpen,
}: {
  db: AppDatabaseState;
  userName: string;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  showToast: (msg: string, ms?: number) => void;
  handleNavigate: (tab: string) => void;
  setEditingPelangganId: Dispatch<SetStateAction<string | null>>;
  setEditingPenawaranId: Dispatch<SetStateAction<string | null>>;
  setActiveTab: Dispatch<SetStateAction<ActiveTab>>;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  setAlurRow: Dispatch<SetStateAction<AlurRowState>>;
  setDocView: Dispatch<SetStateAction<DocTab | null>>;
  setMobileMenuOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const handleSaveJoSoRecord = (record: JoSoRecord, syncMode: 'auto' | 'none') => {
    setDb((prev) => {
      let nextRecord = { ...record };
      let nextProjects = prev.proj;
      let nextSeq = prev.seq;

      if (syncMode === 'auto') {
        const existingProj = prev.proj.find(
          (p) => p.id === record.projectId || p.joSoId === record.id
        );
        const syncedProj = syncJoSoToProject(nextRecord, existingProj, prev.seq + 1);
        nextRecord = { ...nextRecord, projectId: syncedProj.id };
        if (existingProj) {
          nextProjects = prev.proj.map((p) => (p.id === syncedProj.id ? syncedProj : p));
        } else {
          nextProjects = [syncedProj, ...prev.proj];
          nextSeq = prev.seq + 1;
        }
      }

      const exists = prev.joSoRecords.some((r) => r.id === nextRecord.id);
      return {
        ...prev,
        seq: nextSeq,
        proj: nextProjects,
        joSoRecords: exists
          ? prev.joSoRecords.map((r) => (r.id === nextRecord.id ? nextRecord : r))
          : [nextRecord, ...prev.joSoRecords],
      };
    });
  };

  const handleDeleteJoSoRecord = (id: string) => {
    setDb((prev) => ({
      ...prev,
      joSoRecords: prev.joSoRecords.filter((r) => r.id !== id),
      proj: prev.proj.map((p) => (p.joSoId === id ? { ...p, joSoId: undefined } : p)),
    }));
  };

  const handleSavePelanggan = (rec: Pelanggan) => {
    const isEdit = db.pelanggan.some((r) => r.id === rec.id);
    setDb((prev) => ({
      ...prev,
      pelanggan: isEdit ? prev.pelanggan.map((r) => (r.id === rec.id ? rec : r)) : [...prev.pelanggan, rec],
    }));
    showToast(isEdit ? 'Data pelanggan diperbarui' : 'Pelanggan baru disimpan');
    setEditingPelangganId(null);
    handleNavigate('data-pelanggan');
  };

  const handleDeletePelanggan = (id: string) => {
    setDb((prev) => ({ ...prev, pelanggan: prev.pelanggan.filter((r) => r.id !== id) }));
    showToast('Pelanggan dihapus');
  };

  const handleSavePenawaran = (rec: SuratPenawaran) => {
    const isEdit = db.suratPenawaran.some((r) => r.id === rec.id);
    // Sales Order yang dibuat dari penawaran ini ikut diselaraskan kategori/jenis/kapasitas itemnya
    // (nama, harga, dan qty di SO tidak berubah).
    const hasilSinkron = isEdit ? db.joSoRecords.filter((r) => r.penawaranId === rec.id).map((so) => sinkronKlasifikasiDariPenawaran(so, rec)) : [];
    const soDiubah = hasilSinkron.filter((h) => h.status === 'diubah').length;
    const soDilewati = hasilSinkron.filter((h) => h.status === 'dilewati').length;
    setDb((prev) => ({
      ...prev,
      suratPenawaran: isEdit ? prev.suratPenawaran.map((r) => (r.id === rec.id ? rec : r)) : [rec, ...prev.suratPenawaran],
      joSoRecords: isEdit
        ? prev.joSoRecords.map((so) => (so.penawaranId === rec.id ? sinkronKlasifikasiDariPenawaran(so, rec).rec : so))
        : prev.joSoRecords,
    }));
    const catatan = [
      soDiubah > 0 ? 'Sales Order ikut disesuaikan (kategori, jenis, dan kapasitas item)' : '',
      soDilewati > 0 ? 'Sales Order tidak disesuaikan karena jumlah/susunan item berbeda dengan Sales Order' : '',
    ].filter(Boolean);
    showToast(`${isEdit ? 'Penawaran diperbarui' : 'Penawaran baru disimpan'}${catatan.length ? ` · ${catatan.join(' · ')}` : ''}`);
    setEditingPenawaranId(null);
    handleNavigate('data-penawaran');
  };

  const handleDeletePenawaran = (id: string) => {
    setDb((prev) => ({ ...prev, suratPenawaran: prev.suratPenawaran.filter((r) => r.id !== id) }));
    showToast('Penawaran dihapus');
  };

  /** Salin penawaran: nomor baru, tanggal hari ini, status draft — lalu langsung dibuka untuk diedit. */
  const handleDuplicatePenawaran = async (id: string) => {
    const src = db.suratPenawaran.find((r) => r.id === id);
    if (!src) return;
    const today = isoToday();
    const now = new Date().toISOString();
    // Nomor baru dari server (atomik); bila server tidak dipakai, penghitungan lokal seperti sebelumnya.
    let noBaru: string;
    try {
      const dariServer = await ambilNomorBebas(
        'penawaran',
        today,
        formatNoPenawaran,
        (t) => tahunBulanDari(t).year,
        (n) => db.suratPenawaran.some((r) => r.noPenawaran.trim().toLowerCase() === n.toLowerCase()),
      );
      noBaru = dariServer ?? suggestNoPenawaran(db.suratPenawaran, today);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengambil nomor penawaran');
      return;
    }
    const copy: SuratPenawaran = {
      ...src,
      id: newId('pnw'),
      tanggal: today,
      noPenawaran: noBaru,
      status: 'draft',
      approvalStatus: 'draft',
      approvalSubmittedAt: undefined,
      approvalSubmittedBy: undefined,
      approvalSignedBy: undefined,
      approvalSignedAt: undefined,
      approvalReturnedBy: undefined,
      approvalReturnedAt: undefined,
      approvalNote: undefined,
      items: src.items.map((it) => ({ ...it, id: newId('pit') })),
      createdAt: now,
      updatedAt: now,
    };
    setDb((prev) => ({ ...prev, suratPenawaran: [copy, ...prev.suratPenawaran] }));
    setEditingPenawaranId(copy.id);
    setActiveTab('input-penawaran');
    setSelectedProjectId(null);
    setAlurRow(null);
    setDocView(null);
    setMobileMenuOpen(false);
    showToast('Penawaran disalin — periksa lalu simpan');
  };

  /** Simpan Sales Order (Create Order / Edit). Data memakai rekap JO/SO yang sama; tidak otomatis membuat proyek. */
  const handleSaveSalesOrder = (rec: JoSoRecord, isNew: boolean) => {
    handleSaveJoSoRecord(rec, 'none');
    showToast(isNew ? `Sales Order ${rec.poNo} dibuat` : `Sales Order ${rec.poNo} diperbarui`);
    if (isNew) handleNavigate('data-sales-order');
  };

  const handleDeleteSalesOrder = (id: string) => {
    handleDeleteJoSoRecord(id);
    showToast('Sales Order dihapus');
  };

  const signerCanAct = (name: string | undefined, requireSignature = true) => {
    if (!isDirektur(db.role)) {
      showToast('Hanya Direktur yang dapat mengesahkan dokumen');
      return false;
    }
    if (!name || !DOC_CONFIG.penandatangan.some((p) => p.nama === name) || !isSelectedSigner(userName, name)) {
      showToast('Akun Direktur tidak sesuai dengan penandatangan yang dipilih');
      return false;
    }
    if (requireSignature && !findSignature(db.signatures, name)) {
      showToast('TTD penandatangan belum tersedia di Database TTD');
      return false;
    }
    return true;
  };

  const handleApprovePenawaran = (id: string) => {
    const record = db.suratPenawaran.find((r) => r.id === id);
    if (!record || approvalStatusPenawaran(record) !== 'submitted') {
      showToast('Penawaran tidak sedang menunggu pengesahan');
      return;
    }
    const signer = record.penandatangan ?? DOC_CONFIG.workOrder.penandatangan.nama;
    if (!signerCanAct(signer)) return;
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      suratPenawaran: prev.suratPenawaran.map((r) =>
        r.id === id
          ? {
              ...r, status: 'approved', approvalStatus: 'approved', approvalSignedBy: userName,
              approvalSignedAt: now, approvalReturnedBy: undefined, approvalReturnedAt: undefined,
              approvalNote: undefined, updatedAt: now,
            }
          : r,
      ),
    }));
    showToast('Penawaran ditandatangani dan dikirim kembali ke Marketing');
  };

  const handleReturnPenawaran = (id: string, note: string) => {
    const record = db.suratPenawaran.find((r) => r.id === id);
    if (!record || approvalStatusPenawaran(record) !== 'submitted') {
      showToast('Penawaran tidak sedang menunggu pengesahan');
      return;
    }
    const signer = record.penandatangan ?? DOC_CONFIG.workOrder.penandatangan.nama;
    if (!signerCanAct(signer, false)) return;
    if (!note.trim()) return showToast('Catatan revisi wajib diisi');
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      suratPenawaran: prev.suratPenawaran.map((r) =>
        r.id === id
          ? {
              ...r, status: 'rejected', approvalStatus: 'revision', approvalReturnedBy: userName,
              approvalReturnedAt: now, approvalNote: note.trim(), updatedAt: now,
            }
          : r,
      ),
    }));
    showToast('Penawaran dikembalikan ke Marketing untuk revisi');
  };

  const handleApproveSalesOrder = (id: string) => {
    const record = db.joSoRecords.find((r) => r.id === id);
    if (!record || approvalStatusSalesOrder(record) !== 'submitted') {
      showToast('Sales Order tidak sedang menunggu pengesahan');
      return;
    }
    const signer = record.penandatangan ?? DOC_CONFIG.workOrder.penandatangan.nama;
    if (!signerCanAct(signer)) return;
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      joSoRecords: prev.joSoRecords.map((r) =>
        r.id === id
          ? {
              ...r, approvalStatus: 'approved', approvalSignedBy: userName,
              approvalSignedAt: now, approvalReturnedBy: undefined, approvalReturnedAt: undefined,
              approvalNote: undefined, updatedAt: now,
            }
          : r,
      ),
    }));
    showToast('Sales Order ditandatangani dan dikirim kembali ke Marketing');
  };

  const handleReturnSalesOrder = (id: string, note: string) => {
    const record = db.joSoRecords.find((r) => r.id === id);
    if (!record || approvalStatusSalesOrder(record) !== 'submitted') {
      showToast('Sales Order tidak sedang menunggu pengesahan');
      return;
    }
    const signer = record.penandatangan ?? DOC_CONFIG.workOrder.penandatangan.nama;
    if (!signerCanAct(signer, false)) return;
    if (!note.trim()) return showToast('Catatan revisi wajib diisi');
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      joSoRecords: prev.joSoRecords.map((r) =>
        r.id === id
          ? {
              ...r, approvalStatus: 'revision', approvalReturnedBy: userName,
              approvalReturnedAt: now, approvalNote: note.trim(), updatedAt: now,
            }
          : r,
      ),
    }));
    showToast('Sales Order dikembalikan ke Marketing untuk revisi');
  };

  const handleAddPelangganQuick = (rec: Pelanggan) => {
    setDb((prev) => ({ ...prev, pelanggan: [...prev.pelanggan, rec] }));
  };

  return {
    handleSaveJoSoRecord,
    handleDeleteJoSoRecord,
    handleSavePelanggan,
    handleDeletePelanggan,
    handleSavePenawaran,
    handleDeletePenawaran,
    handleDuplicatePenawaran,
    handleSaveSalesOrder,
    handleDeleteSalesOrder,
    handleApprovePenawaran,
    handleReturnPenawaran,
    handleApproveSalesOrder,
    handleReturnSalesOrder,
    handleAddPelangganQuick,
  };
}
