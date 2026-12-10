import { Suspense, type Dispatch, type SetStateAction } from 'react';
import { isDirektur } from '../../types/portal';
import type { AppDatabaseState, CompanyDoc, UserSession } from '../../types/portal';
import { deleteVaultFile } from '../../utils/fileVault';
import { DashboardOverview } from '../../components/DashboardOverview';
import {
  AplikasiMenu,
  CreateOrder,
  DaftarPekerjaan,
  DataPelanggan,
  DataPenawaran,
  DataSalesOrder,
  InputPelanggan,
  InputPenawaran,
  InventarisPerusahaan,
  KelolaAkun,
  LayananSlo,
  PanduanMenu,
  PengaturanMenu,
  ProjectWorkflow,
  RekapAbsensi,
  RekapDokumen,
  ResourcesManager,
} from '../lazyViews';
import { PELANGGAN_TABS, TAB_ACCESS, type ActiveTab, type AlurRowState } from '../navConfig';
import { ViewLoading } from './ViewLoading';
import { DokumenTabs, PenjualanBar, TombolTambah, type DokumenTabItem } from './NavTabs';
import type { useProjectHandlers } from '../hooks/useProjectHandlers';
import type { useSalesHandlers } from '../hooks/useSalesHandlers';
import type { useDocArchiveHandlers } from '../hooks/useDocArchiveHandlers';

/** Isi halaman sesuai menu yang aktif. Tiap menu hanya menerima data & aksi yang ia perlukan dari App. */
export function ActiveView({
  db,
  setDb,
  session,
  activeTab,
  setActiveTab,
  selectedProjectId,
  setSelectedProjectId,
  alurRow,
  setAlurRow,
  activeInspectorId,
  setActiveInspectorId,
  editingPelangganId,
  setEditingPelangganId,
  editingPenawaranId,
  setEditingPenawaranId,
  layananProjects,
  dokumenTabs,
  popupOnlyAktif,
  syncLabel,
  showToast,
  onOpenFoto,
  onOpenResetConfirm,
  handleNavigate,
  projectActions,
  salesActions,
  docActions,
}: {
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  session: UserSession;
  activeTab: ActiveTab;
  setActiveTab: Dispatch<SetStateAction<ActiveTab>>;
  selectedProjectId: string | null;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  alurRow: AlurRowState;
  setAlurRow: Dispatch<SetStateAction<AlurRowState>>;
  activeInspectorId: string;
  setActiveInspectorId: Dispatch<SetStateAction<string>>;
  editingPelangganId: string | null;
  setEditingPelangganId: Dispatch<SetStateAction<string | null>>;
  editingPenawaranId: string | null;
  setEditingPenawaranId: Dispatch<SetStateAction<string | null>>;
  layananProjects: AppDatabaseState['proj'];
  dokumenTabs: DokumenTabItem[];
  popupOnlyAktif: boolean;
  syncLabel: string;
  showToast: (msg: string, ms?: number) => void;
  onOpenFoto: () => void;
  onOpenResetConfirm: () => void;
  handleNavigate: (tab: string) => void;
  projectActions: ReturnType<typeof useProjectHandlers>;
  salesActions: ReturnType<typeof useSalesHandlers>;
  docActions: ReturnType<typeof useDocArchiveHandlers>;
}) {
  const {
    handleOpenProject,
    handleOpenLayananSlo,
    handleUpdateProject,
    handlePilihPekerjaan,
    handleTunjukLeader,
    handleOpenProjectDocInEditor,
  } = projectActions;
  const {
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
  } = salesActions;
  const {
    handleUploadSignedScan,
    handleAttachCertDoc,
    handleDeleteDocArchive,
    handleOpenArchiveInEditor,
    handleApplyTteToEditors,
  } = docActions;

  return (
    <Suspense fallback={<ViewLoading />}>
    {activeTab === 'overview' && (
      <DashboardOverview
        state={db}
        syncLabel={syncLabel}
        visibleProjects={layananProjects}
        myInspectorId={session.inspectorId || activeInspectorId}
        pjtName={session.pjtName || session.name}
        userName={session.name}
        userPhotoUrl={session.photoURL}
        onUbahFoto={onOpenFoto}
        onToast={showToast}
        onOpenProject={handleOpenProject}
        onNavigate={handleNavigate}
      />
    )}

    {activeTab === 'rekap-absensi' && db.role === 'teknis' && <RekapAbsensi onToast={showToast} />}

    {activeTab === 'akun' && db.role === 'teknis' && (
      <KelolaAkun
        inspectors={db.insp.map((i) => ({ id: i.id, nama: i.nama }))}
        currentUsername={session.username}
        onToast={showToast}
        onResetData={onOpenResetConfirm}
      />
    )}

    {activeTab === 'inventaris' && (
      <>
      <DokumenTabs active="inventaris" tabs={dokumenTabs} onChange={(id) => handleNavigate(id)} />
      <InventarisPerusahaan
        role={db.role}
        userName={session.name}
        docs={db.companyDocs}
        inspectors={db.insp}
        onAdd={(doc: CompanyDoc) => setDb((prev) => ({ ...prev, companyDocs: [doc, ...prev.companyDocs] }))}
        onDelete={(id) =>
          setDb((prev) => ({ ...prev, companyDocs: prev.companyDocs.filter((d) => d.id !== id) }))
        }
        onToast={showToast}
      />
      </>
    )}

    {activeTab === 'layanan-slo' && (
      <LayananSlo
        projects={layananProjects}
        role={db.role}
        inspectorId={session.inspectorId || activeInspectorId}
        userName={session.name}
        inspectors={db.insp}
        onUpdateProject={handleUpdateProject}
        onOpenProject={handleOpenProject}
        onToast={showToast}
      />
    )}

    {activeTab === 'panduan' && <PanduanMenu role={db.role} />}
    {activeTab === 'aplikasi' && <AplikasiMenu />}
    {activeTab === 'pengaturan' && <PengaturanMenu role={db.role} username={session.username ?? ''} onToast={showToast} />}

    {PELANGGAN_TABS.includes(activeTab) && (
      <PenjualanBar
        activeTab={activeTab}
        canAccess={(t) => TAB_ACCESS[db.role].includes(t)}
        onNavigate={(t) => handleNavigate(t)}
      />
    )}

    {activeTab === 'input-pelanggan' && (
      <InputPelanggan
        key={editingPelangganId ?? 'baru'}
        records={db.pelanggan}
        editingId={editingPelangganId}
        onSave={handleSavePelanggan}
        onBack={() => handleNavigate('data-pelanggan')}
        onToast={showToast}
      />
    )}

    {activeTab === 'input-penawaran' && (
      <InputPenawaran
        key={editingPenawaranId ?? 'baru'}
        records={db.suratPenawaran}
        pelanggan={db.pelanggan}
        userName={session.name}
        editingId={editingPenawaranId}
        onSave={handleSavePenawaran}
        onAddPelanggan={handleAddPelangganQuick}
        onBack={() => handleNavigate('data-penawaran')}
        onToast={showToast}
      />
    )}

    {activeTab === 'data-penawaran' && (
      <DataPenawaran
        toolbarAction={!isDirektur(db.role) ? <TombolTambah label="Buat Penawaran" onClick={() => handleNavigate('input-penawaran')} /> : undefined}
        records={db.suratPenawaran}
        pelanggan={db.pelanggan}
        signatures={db.signatures}
        role={db.role}
        userName={session.name}
        readOnly={isDirektur(db.role)}
        onEdit={(id) => {
          setEditingPenawaranId(id);
          setActiveTab('input-penawaran');
        }}
        onDelete={handleDeletePenawaran}
        onDuplicate={(id) => void handleDuplicatePenawaran(id)}
        onApprove={handleApprovePenawaran}
        onReturn={handleReturnPenawaran}
        onToast={showToast}
      />
    )}

    {activeTab === 'input-sales-order' && (
      <CreateOrder
        penawaran={db.suratPenawaran}
        pelanggan={db.pelanggan}
        salesOrders={db.joSoRecords}
        userName={session.name}
        onSave={(rec) => handleSaveSalesOrder(rec, true)}
        onToast={showToast}
      />
    )}

    {activeTab === 'data-sales-order' && (
      <DataSalesOrder
        toolbarAction={
          TAB_ACCESS[db.role].includes('input-sales-order') ? (
            <TombolTambah label="Create Order" onClick={() => handleNavigate('input-sales-order')} />
          ) : undefined
        }
        readOnly={isDirektur(db.role)}
        records={db.joSoRecords}
        pelanggan={db.pelanggan}
        projects={db.proj}
        signatures={db.signatures}
        role={db.role}
        userName={session.name}
        onSave={(rec) => handleSaveSalesOrder(rec, false)}
        onDelete={handleDeleteSalesOrder}
        onApprove={handleApproveSalesOrder}
        onReturn={handleReturnSalesOrder}
        onToast={showToast}
      />
    )}

    {activeTab === 'data-pelanggan' && (
      <DataPelanggan
        toolbarAction={<TombolTambah label="Tambah Pelanggan" onClick={() => handleNavigate('input-pelanggan')} />}
        records={db.pelanggan}
        onEdit={(id) => {
          setEditingPelangganId(id);
          setActiveTab('input-pelanggan');
        }}
        onDelete={handleDeletePelanggan}
      />
    )}

    {activeTab === 'rekap-dokumen' && (
      <>
      <DokumenTabs active="rekap-dokumen" tabs={dokumenTabs} onChange={(id) => handleNavigate(id)} />
      <RekapDokumen
        role={db.role}
        readOnly={isDirektur(db.role) || db.role === 'sales'}
        archives={db.docArchives}
        projects={db.proj}
        onUploadSignedScan={handleUploadSignedScan}
        onOpenArchiveInEditor={handleOpenArchiveInEditor}
        onOpenProject={handleOpenProject}
        onDeleteArchive={handleDeleteDocArchive}
        onToast={showToast}
      />
      </>
    )}

    {activeTab === 'proyek' && (!selectedProjectId || popupOnlyAktif) && (
      <DaftarPekerjaan
        role={db.role}
        records={db.joSoRecords}
        projects={db.proj}
        visibleProjects={layananProjects}
        inspectors={db.insp}
        pjtName={session.pjtName || session.name}
        myInspectorId={session.inspectorId || activeInspectorId}
        onPilihPekerjaan={(t, pjt, n) => void handlePilihPekerjaan(t, pjt, n)}
        onTunjukLeader={handleTunjukLeader}
        onOpenProject={handleOpenProject}
        onLayananSlo={handleOpenLayananSlo}
      />
    )}

    {((activeTab === 'proyek' && selectedProjectId) || activeTab === 'profil') && (
      <ProjectWorkflow
        mode={activeTab}
        role={db.role}
        session={session}
        state={db}
        selectedProjectId={selectedProjectId}
        activeInspectorId={activeInspectorId}
        onSelectInspector={setActiveInspectorId}
        openRow={alurRow && alurRow.projectId === selectedProjectId ? alurRow.row : null}
        popupOnly={popupOnlyAktif}
        onOpenRowChange={(row) =>
          setAlurRow(row && selectedProjectId ? { projectId: selectedProjectId, row, popupOnly: alurRow?.popupOnly } : null)
        }
        onSelectProject={setSelectedProjectId}
        onUpdateProject={handleUpdateProject}
        onOpenProjectDocInEditor={handleOpenProjectDocInEditor}
        onApplyTteToEditors={handleApplyTteToEditors}
        onOpenLayananSlo={handleOpenLayananSlo}
        onUploadSignedScan={handleUploadSignedScan}
        onToast={showToast}
      />
    )}

    {(activeTab === 'peringatan' || activeTab === 'personel' || activeTab === 'alat') && (
      <>
      {activeTab !== 'peringatan' && <DokumenTabs active={activeTab} tabs={dokumenTabs} onChange={(id) => handleNavigate(id)} />}
      <ResourcesManager
        mode={activeTab}
        inspectors={db.insp}
        tools={db.tools}
        paidProjectsCount={db.proj.filter((p) => p.status === 'paid').length}
        signatures={db.signatures || {}}
        onSetSignature={(name, dataUrl) =>
          setDb((prev) => {
            const next = { ...(prev.signatures || {}) };
            if (dataUrl) next[name] = dataUrl;
            else delete next[name];
            return { ...prev, signatures: next };
          })
        }
        canEdit={db.role === 'teknis'}
        companyDocs={db.companyDocs}
        userName={session.name}
        onUpdateInspector={(id, patch) => {
          setDb((prev) => {
            const before = prev.insp.find((i) => i.id === id);
            const renamed = before && patch.nama && patch.nama !== before.nama ? patch.nama : null;
            let signatures = prev.signatures;
            if (renamed && before && signatures && signatures[before.nama]) {
              // TTD di Database TTD memakai nama sebagai kunci: ikut dipindahkan ke nama baru
              const { [before.nama]: sig, ...rest } = signatures;
              signatures = { ...rest, [renamed]: sig };
            }
            return {
              ...prev,
              signatures,
              insp: prev.insp.map((i) => (i.id === id ? { ...i, ...patch } : i)),
              companyDocs: renamed
                ? prev.companyDocs.map((d) =>
                    d.inspectorId === id ? { ...d, title: `${d.category} – ${renamed}` } : d
                  )
                : prev.companyDocs,
            };
          });
        }}
        onAddInspector={(ins, docs) => {
          setDb((prev) => ({
            ...prev,
            insp: [...prev.insp, ins],
            companyDocs: [...docs, ...prev.companyDocs],
          }));
        }}
        onAttachCertDoc={handleAttachCertDoc}
        onRemoveCertDoc={(inspectorId, kind) => {
          setDb((prev) => {
            const field = kind === 'skttk' ? 'serkomDocId' : 'k3DocId';
            const oldId = prev.insp.find((i) => i.id === inspectorId)?.[field];
            if (!oldId) return prev;
            const old = prev.companyDocs.find((d) => d.id === oldId);
            if (old) void deleteVaultFile(old.vaultFileId);
            return {
              ...prev,
              insp: prev.insp.map((i) => (i.id === inspectorId ? { ...i, [field]: undefined } : i)),
              companyDocs: prev.companyDocs.filter((d) => d.id !== oldId),
            };
          });
          showToast('File sertifikat dihapus');
        }}
        onUpdateToolDate={(id, value) => {
          setDb((prev) => ({
            ...prev,
            tools: prev.tools.map((t) => (t.id === id ? { ...t, cal: value } : t)),
          }));
        }}
        onAddTool={(tool) => {
          setDb((prev) => ({ ...prev, tools: [...prev.tools, tool] }));
        }}
        onToast={showToast}
      />
      </>
    )}
    </Suspense>
  );
}
