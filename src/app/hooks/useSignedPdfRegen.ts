import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { isDirektur } from '../../types/portal';
import type { AppDatabaseState, Project, UserSession } from '../../types/portal';
import type { DocTab } from '../../components/DocEditorSuite';

export type RegenJob = { projectId: string; queue: DocTab[]; failed: boolean };

/** Pembuatan ulang PDF bertanda tangan (Surat Tugas, Surat Jalan, JSA) setelah Direktur TTE. */
export function useSignedPdfRegen({
  session,
  db,
  setDb,
  showToast,
}: {
  session: UserSession | null;
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  showToast: (msg: string, ms?: number) => void;
}) {
  /**
   * PDF di Rekap Dokumen harus versi bertanda tangan: setelah Direktur TTE Surat Tugas, PDF Surat Tugas,
   * Surat Jalan Alat & JSA proyek itu dibuat ulang (kertas sudah memuat TTE) dan disimpan ke server.
   */
  const [regenJob, setRegenJob] = useState<RegenJob | null>(null);
  const regenAttemptedRef = useRef<Set<string>>(new Set());

  const startSignedRegen = (projectId: string, onlyMissing: boolean) => {
    const order: DocTab[] = ['surat-tugas', 'surat-jalan', 'jsa'];
    const queue = order.filter((t) =>
      db.docArchives.some(
        (a) => a.projectId === projectId && a.docType === t && a.snapshot && (!onlyMissing || !a.pdfSignedAt)
      )
    );
    if (queue.length === 0) return;
    setRegenJob((cur) => cur || { projectId, queue, failed: false });
  };

  const regenJobRef = useRef(regenJob);
  regenJobRef.current = regenJob;

  const handleRegenDone = (serverOk: boolean) => {
    const cur = regenJobRef.current;
    if (!cur) return;
    const rest = cur.queue.slice(1);
    const failed = cur.failed || !serverOk;
    if (rest.length === 0) {
      showToast(
        failed
          ? 'PDF bertanda tangan dibuat, tetapi belum semuanya tersimpan di server — buka portal lagi saat koneksi baik.'
          : 'PDF Surat Tugas, Surat Jalan & JSA bertanda tangan tersimpan di server dan masuk Rekap Dokumen'
      );
      setRegenJob(null);
    } else {
      setRegenJob({ ...cur, queue: rest, failed });
    }
  };

  // Susulan: proyek yang sudah di-TTE tetapi PDF-nya masih versi sebelum tanda tangan (hanya Direktur / Admin).
  useEffect(() => {
    if (!session || regenJob) return;
    if (!isDirektur(db.role) && db.role !== 'teknis') return;
    const pending = db.proj.find(
      (p) =>
        !regenAttemptedRef.current.has(p.id) &&
        p.docTte?.suratTugas?.enabled &&
        db.docArchives.some((a) => a.projectId === p.id && a.snapshot && !a.pdfSignedAt)
    );
    if (!pending) return;
    regenAttemptedRef.current.add(pending.id);
    startSignedRegen(pending.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, db.role, db.proj, db.docArchives, regenJob]);

  const handleApplyTteToEditors = (
    project: Project,
    docTte: NonNullable<Project['docTte']>
  ) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      suratTugas: {
        ...prev.suratTugas,
        projectId: prev.suratTugas.projectId || project.id,
        tte: docTte.suratTugas || prev.suratTugas.tte,
        updatedAt: nowIso,
      },
      suratJalan: {
        ...prev.suratJalan,
        tte: docTte.suratJalan || prev.suratJalan.tte,
        updatedAt: nowIso,
      },
      jsa: {
        ...prev.jsa,
        tte: docTte.jsa || prev.jsa.tte,
        updatedAt: nowIso,
      },
    }));
    // Direktur baru TTD → buat ulang ketiga PDF (kini bertanda tangan) untuk Rekap Dokumen.
    regenAttemptedRef.current.add(project.id);
    startSignedRegen(project.id, false);
  };

  return { regenJob, handleRegenDone, handleApplyTteToEditors };
}
