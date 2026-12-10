import { Suspense } from 'react';
import type { AppDatabaseState, DocArchiveRecord, UserSession } from '../../types/portal';
import { DocEditorSuite } from '../lazyViews';
import type { RegenJob } from '../hooks/useSignedPdfRegen';

/** Pembuat PDF bertanda tangan (tersembunyi): berjalan otomatis setelah Direktur TTE Surat Tugas. */
export function SignedPdfRenderer({
  regenJob,
  db,
  session,
  onSaveDocArchive,
  onDone,
}: {
  regenJob: RegenJob;
  db: AppDatabaseState;
  session: UserSession;
  onSaveDocArchive: (record: DocArchiveRecord) => void;
  onDone: (serverOk: boolean) => void;
}) {
  if (regenJob.queue.length === 0) return null;
  const doc = regenJob.queue[0];
  const snap = db.docArchives
    .filter((a) => a.projectId === regenJob.projectId && a.docType === doc && a.snapshot)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0]?.snapshot;
  const st = { ...(snap?.suratTugas || db.suratTugas), projectId: regenJob.projectId };
  return (
    <div
      aria-hidden="true"
      className="no-print"
      style={{ position: 'fixed', left: -10000, top: 0, width: 900, pointerEvents: 'none' }}
    >
      <Suspense fallback={null}>
        <DocEditorSuite
          key={`${regenJob.projectId}-${doc}`}
          activeDoc={doc}
          onChangeDoc={() => {}}
          suratTugas={st}
          suratJalan={snap?.suratJalan || db.suratJalan}
          jsa={snap?.jsa || db.jsa}
          projects={db.proj}
          inspectors={db.insp}
          tools={db.tools}
          readOnly
          hideForm
          currentUserName={session.name}
          docArchives={db.docArchives}
          onUpdateSuratTugas={() => {}}
          onUpdateSuratJalan={() => {}}
          onUpdateJsa={() => {}}
          onSaveDocArchive={onSaveDocArchive}
          onToast={() => {}}
          signatures={db.signatures || {}}
          autoSignedPdf={{ onDone }}
        />
      </Suspense>
    </div>
  );
}
