import type { Dispatch, SetStateAction } from 'react';
import {
  MAX_FILE_BYTES,
  type AppDatabaseState,
  type CompanyDoc,
  type DocArchiveRecord,
  type Project,
  type SavedDocType,
  type SignedScanMeta,
  type UserSession,
} from '../../types/portal';
import { formatFileSize, SAVED_DOC_LABELS } from '../../utils/portalUtils';
import { blobToDataUrl, deleteVaultFile, putVaultFile } from '../../utils/fileVault';
import type { DocTab } from '../../components/DocEditorSuite';

/** Arsip dokumen (Rekap Dokumen), scan TTD manual, sertifikat personel, dan TTE di editor. */
export function useDocArchiveHandlers({
  db,
  setDb,
  session,
  showToast,
  openDocEditor,
  setSelectedProjectId,
  handleApplyTteToEditors,
}: {
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  session: UserSession | null;
  showToast: (msg: string, ms?: number) => void;
  openDocEditor: (docTab: DocTab) => void;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  handleApplyTteToEditors: (project: Project, docTte: NonNullable<Project['docTte']>) => void;
}) {
  const handleSaveDocArchive = (record: DocArchiveRecord) => {
    setDb((prev) => {
      const idx = prev.docArchives.findIndex(
        (d) =>
          d.id === record.id ||
          (d.docType === record.docType &&
            d.docNomor === record.docNomor &&
            (d.projectId || null) === (record.projectId || null))
      );
      const nextArchives =
        idx >= 0
          ? prev.docArchives.map((d, i) => (i === idx ? { ...d, ...record } : d))
          : [record, ...prev.docArchives];
      return {
        ...prev,
        docArchives: nextArchives,
      };
    });
  };

  const handleUploadSignedScan = async (
    projectId: string | null,
    docType: SavedDocType,
    file: File,
    archiveId?: string
  ) => {
    if (file.size > MAX_FILE_BYTES) {
      showToast(`${file.name} melebihi batas 5 MB (${formatFileSize(file.size)})`);
      return;
    }
    const nowIso = new Date().toISOString();
    const scanId = `scan-${docType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const dataUrl = await blobToDataUrl(file);
    const mimeType =
      file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    const synced = await putVaultFile({
      id: scanId,
      name: file.name,
      mimeType,
      size: file.size,
      dataUrl,
      savedAt: nowIso,
      folder: 'scan-ttd',
    });
    if (!synced) {
      showToast('Scan tersimpan di perangkat ini saja — server dokumen tidak terjangkau. Coba unggah ulang.');
    }

    const scanMeta: SignedScanMeta = {
      id: scanId,
      vaultFileId: scanId,
      name: file.name,
      size: file.size,
      mimeType,
      uploadedAt: nowIso,
      uploadedBy: session?.name || 'Tenaga Teknik',
    };

    setDb((prev) => {
      const nextProj = projectId
        ? prev.proj.map((p) => {
            if (p.id !== projectId) return p;
            return {
              ...p,
              signedScans: {
                ...(p.signedScans || {}),
                [docType]: scanMeta,
              },
              log: [
                ...p.log,
                [
                  nowIso,
                  `Scan TTD manual ${SAVED_DOC_LABELS[docType]} diunggah (${file.name}) oleh ${scanMeta.uploadedBy}`,
                ] as [string, string],
              ],
            };
          })
        : prev.proj;

      const nextArchives = prev.docArchives.map((rec) => {
        const matchByArchive = archiveId && rec.id === archiveId;
        const matchByProject =
          projectId && rec.projectId === projectId && rec.docType === docType;
        if (matchByArchive || matchByProject) {
          return {
            ...rec,
            manualScan: scanMeta,
          };
        }
        return rec;
      });

      return {
        ...prev,
        proj: nextProj,
        docArchives: nextArchives,
      };
    });

    showToast(`Scan TTD manual ${SAVED_DOC_LABELS[docType]} (${file.name}) berhasil diunggah`);
  };

  const handleAttachCertDoc = (inspectorId: string, kind: 'skttk' | 'k3', doc: CompanyDoc) => {
    setDb((prev) => {
      const field = kind === 'skttk' ? 'serkomDocId' : 'k3DocId';
      const oldId = prev.insp.find((i) => i.id === inspectorId)?.[field];
      if (oldId && oldId !== doc.id) {
        const old = prev.companyDocs.find((d) => d.id === oldId);
        if (old) void deleteVaultFile(old.vaultFileId);
      }
      return {
        ...prev,
        insp: prev.insp.map((i) => (i.id === inspectorId ? { ...i, [field]: doc.id } : i)),
        companyDocs: [doc, ...prev.companyDocs.filter((d) => d.id !== oldId)],
      };
    });
  };

  const handleDeleteDocArchive = (archiveId: string) => {
    const target = db.docArchives.find((d) => d.id === archiveId);
    if (target?.vaultPdfId) {
      void deleteVaultFile(target.vaultPdfId);
    }
    setDb((prev) => ({
      ...prev,
      docArchives: prev.docArchives.filter((d) => d.id !== archiveId),
    }));
    showToast('Arsip dokumen dihapus dari rekap');
  };

  const handleOpenArchiveInEditor = (rec: DocArchiveRecord) => {
    if (rec.snapshot) {
      setDb((prev) => ({
        ...prev,
        suratTugas: rec.snapshot?.suratTugas || prev.suratTugas,
        suratJalan: rec.snapshot?.suratJalan || prev.suratJalan,
        jsa: rec.snapshot?.jsa || prev.jsa,
      }));
    }
    if (rec.projectId) setSelectedProjectId(rec.projectId);
    openDocEditor(rec.docType);
    showToast(`Dokumen ${SAVED_DOC_LABELS[rec.docType]} (${rec.docNomor}) dibuka di editor`);
  };

  return {
    handleSaveDocArchive,
    handleUploadSignedScan,
    handleAttachCertDoc,
    handleDeleteDocArchive,
    handleOpenArchiveInEditor,
    handleApplyTteToEditors,
  };
}
