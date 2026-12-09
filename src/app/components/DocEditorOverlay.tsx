import { Suspense, type Dispatch, type SetStateAction } from 'react';
import { isDirektur } from '../../types/portal';
import type { AppDatabaseState, DocArchiveRecord, Project, UserSession } from '../../types/portal';
import { syncJsaWithSuratTugas } from '../../utils/portalUtils';
import type { DocTab } from '../../components/DocEditorSuite';
import { DocEditorSuite } from '../lazyViews';
import { ViewLoading } from './ViewLoading';

/** Editor ST / Surat Jalan / JSA: jendela di atas halaman Daftar Pekerjaan (tanpa pindah halaman). */
export function DocEditorOverlay({
  docView,
  setDocView,
  db,
  setDb,
  session,
  docProject,
  linkedStProject,
  docEditorReadOnly,
  handleSaveDocArchive,
  handleNavigate,
  handleWizardSave,
  showToast,
}: {
  docView: DocTab;
  setDocView: Dispatch<SetStateAction<DocTab | null>>;
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  session: UserSession;
  docProject: Project | null;
  linkedStProject: Project | undefined;
  docEditorReadOnly: boolean;
  handleSaveDocArchive: (record: DocArchiveRecord) => void;
  handleNavigate: (tab: string) => void;
  handleWizardSave: () => void;
  showToast: (msg: string, ms?: number) => void;
}) {
  return (
    <div
      className="doc-overlay fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-xs flex items-start justify-center p-3 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="ST, JSA & Surat Jalan"
    >
      <div className="doc-overlay-body w-full max-w-5xl my-2 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xl">
        <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3 bg-white rounded-t-2xl border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="font-display text-base font-extrabold text-slate-900">
              ST, JSA & Surat Jalan{docProject ? ` — ${docProject.perusahaan}` : ''}
            </h3>
            {docProject && <p className="text-xs text-slate-500 truncate">Proyek {docProject.no}</p>}
          </div>
          <button
            type="button"
            onClick={() => setDocView(null)}
            className="px-3 h-8 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
        <div className="p-4 md:p-5">
          <Suspense fallback={<ViewLoading />}>
          <DocEditorSuite
            activeDoc={docView}
            onChangeDoc={(doc) => setDocView(doc)}
            suratTugas={db.suratTugas}
            suratJalan={db.suratJalan}
            jsa={db.jsa}
            projects={db.proj}
            inspectors={db.insp}
            tools={db.tools}
            readOnly={docEditorReadOnly}
            hideForm={isDirektur(db.role)}
            currentUserName={session.name}
            docArchives={db.docArchives}
            onUpdateSuratTugas={(next) =>
              setDb((prev) => ({
                ...prev,
                suratTugas: next,
                // Nama petugas JSA & Tool Keeper selalu mengikuti Surat Tugas
                jsa: syncJsaWithSuratTugas(next, prev.jsa),
              }))
            }
            onUpdateSuratJalan={(next) => setDb((prev) => ({ ...prev, suratJalan: next }))}
            onUpdateJsa={(next) => setDb((prev) => ({ ...prev, jsa: next }))}
            onSaveDocArchive={handleSaveDocArchive}
            onOpenRekapDokumen={() => handleNavigate('rekap-dokumen')}
            onToast={showToast}
            signatures={db.signatures || {}}
            wizard={
              (db.role === 'inspektor' || db.role === 'pjt') &&
              !docEditorReadOnly &&
              Boolean(linkedStProject) &&
              (!linkedStProject?.prepReview || linkedStProject.prepReview.status === 'revision')
            }
            onWizardSave={handleWizardSave}
            onWizardFinish={() => {
              setDocView(null);
              showToast('Dokumen tersimpan');
            }}
          />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
