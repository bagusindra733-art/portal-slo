import { useEffect, useMemo, useRef, useState } from 'react';
import { isDirektur } from './types/portal';
import {
  Archive,
  AppWindow,
  Building2,
  CalendarCheck,
  ClipboardList,
  FolderArchive,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Table2,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import type { AppDatabaseState, UserSession } from './types/portal';
import { computeAlerts, getSignedArchives, isSamePersonName, seedDatabase } from './utils/portalUtils';
import { hitungMenungguPengesahan } from './utils/salesApproval';
import { clearLocalVault } from './utils/fileVault';
import { printWithPdfFallback } from './utils/pdfExport';
import { serverLogout, setAuthExpiredHandler } from './services/accountApi';
import { LoginView } from './components/LoginView';
import type { DocTab } from './components/DocEditorSuite';
import { useServerSync } from './hooks/useServerSync';
import { clearPersistedUi } from './hooks/usePersistedState';
import { GantiPasswordModal } from './components/GantiPasswordModal';
import { FotoProfilModal } from './components/FotoProfilModal';
import { bacaFotoLokal } from './utils/fotoProfil';
import { IdleWarningModal } from './components/IdleWarningModal';
import { useIdleLogout } from './hooks/useIdleLogout';
import { useBackOverlay } from './utils/backNavigation';
import {
  DOC_EDITOR_ROLES,
  PELANGGAN_TABS,
  TAB_ACCESS,
  TAB_META,
  type ActiveTab,
  type AlurRowState,
  type DokumenTabId,
  type NavState,
} from './app/navConfig';
import {
  NAV_KEY,
  SESSION_KEY,
  STORAGE_DB_KEY,
  loadInitialDatabase,
  readStoredNav,
  readStoredSession,
} from './app/appStorage';
import { useToast } from './app/hooks/useToast';
import { useBackNavigation } from './app/hooks/useBackNavigation';
import { useProjectHandlers } from './app/hooks/useProjectHandlers';
import { useSalesHandlers } from './app/hooks/useSalesHandlers';
import { useDocArchiveHandlers } from './app/hooks/useDocArchiveHandlers';
import { useSignedPdfRegen } from './app/hooks/useSignedPdfRegen';
import { useDemoData } from './app/hooks/useDemoData';
import { ActiveView } from './app/components/ActiveView';
import { AppHeader } from './app/components/AppHeader';
import { AppSidebar } from './app/components/AppSidebar';
import { DocEditorOverlay } from './app/components/DocEditorOverlay';
import { MobileBottomNav } from './app/components/MobileBottomNav';
import { MobileTopBar } from './app/components/MobileTopBar';
import { PanduanDialog } from './app/components/PanduanDialog';
import { ResetDataDialog } from './app/components/ResetDataDialog';
import { SignedPdfRenderer } from './app/components/SignedPdfRenderer';
import { ToastBanner } from './app/components/ToastBanner';

/** Keluar otomatis bila tidak aktif (menit). Bisa diubah lewat VITE_IDLE_MINUTES; 0 = nonaktif. */
const IDLE_MINUTES = Number(import.meta.env.VITE_IDLE_MINUTES ?? 15);
const IDLE_MS = (Number.isFinite(IDLE_MINUTES) ? IDLE_MINUTES : 15) * 60_000;
const IDLE_WARN_MS = 60_000;

export default function App() {
  const [db, setDb] = useState<AppDatabaseState>(() => {
    const initial = loadInitialDatabase();
    // Role langsung dari sesi agar guard akses menu tidak menendang ke Overview saat refresh
    const sess = readStoredSession();
    return sess ? { ...initial, role: sess.role } : initial;
  });
  // pulihkan sesi hanya bila token server juga masih ada
  const [session, setSession] = useState<UserSession | null>(readStoredSession);
  const [authError, setAuthError] = useState<string | null>(null);

  const [initialNav] = useState<NavState>(readStoredNav);
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialNav.tab);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialNav.proj);
  const [alurRow, setAlurRow] = useState<AlurRowState>(null);
  /** Editor ST / Surat Jalan / JSA yang terbuka di dalam Daftar Pekerjaan (langkah 5 alur). */
  const [docView, setDocView] = useState<DocTab | null>(initialNav.doc);
  const [activeInspectorId, setActiveInspectorId] = useState<string>('i1');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Panel menu bawah di HP: Esc menutup, dan halaman di belakangnya tidak ikut bergulir.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);
  const [panduanOpen, setPanduanOpen] = useState(false);
  const [editingPelangganId, setEditingPelangganId] = useState<string | null>(null);
  const [editingPenawaranId, setEditingPenawaranId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [printingGlobal, setPrintingGlobal] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [fotoOpen, setFotoOpen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);

  const { toastMsg, showToast } = useToast();

  // Salinan sementara untuk refresh (F5): hanya saat sudah login, hanya di sessionStorage.
  useEffect(() => {
    try {
      if (session) sessionStorage.setItem(STORAGE_DB_KEY, JSON.stringify(db));
      else sessionStorage.removeItem(STORAGE_DB_KEY);
    } catch {
      // Ignore quota errors
    }
  }, [db, session]);

  const sync = useServerSync(Boolean(session), db, setDb, showToast);
  const syncLabel =
    sync.status === 'saving'
      ? 'Menyimpan ke server…'
      : sync.status === 'loading'
      ? 'Memuat dari server…'
      : sync.status === 'error'
      ? 'Gagal sinkron — mencoba lagi'
      : sync.status === 'saved'
      ? 'Tersimpan di server'
      : 'Lokal (tanpa server)';

  const alerts = useMemo(() => computeAlerts(db.insp, db.tools), [db.insp, db.tools]);
  const menungguTtd = useMemo(
    () => hitungMenungguPengesahan(db.suratPenawaran, db.joSoRecords, session?.name ?? ''),
    [db.suratPenawaran, db.joSoRecords, session?.name],
  );

  const handlePortalLogin = (loginSession: UserSession) => {
    // Foto dari server (Supabase); bila tidak ada, foto cadangan yang tersimpan di browser ini.
    const photoURL = loginSession.photoURL || bacaFotoLokal(loginSession.username) || undefined;
    const newSession: UserSession = photoURL ? { ...loginSession, photoURL } : loginSession;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    } catch {
      /* abaikan */
    }
    setAuthError(null);
    setSession(newSession);
    setDb((prev) => ({ ...prev, role: newSession.role }));
    if (newSession.inspectorId) {
      setActiveInspectorId(newSession.inspectorId);
    }
    setActiveTab('overview');
    showToast(`Selamat datang, ${newSession.name}`);
  };

  /** Foto profil diganti/dihapus (url ''): perbarui sesi di layar dan salinan untuk refresh (F5). */
  const handleFotoSaved = (url: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next: UserSession = { ...prev, photoURL: url || undefined };
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } catch {
        /* abaikan */
      }
      return next;
    });
  };

  const logoutBusyRef = useRef(false);
  const handleLogout = async (opts: { otomatis?: boolean; sesiBerakhir?: boolean } = {}) => {
    // Kirim dulu perubahan yang masih tertunda (kecuali sesinya sudah tidak berlaku)
    if (!opts.sesiBerakhir) {
      if (logoutBusyRef.current) return;
      logoutBusyRef.current = true;
      try {
        const tersimpan = await sync.flush();
        if (sessionStorage.getItem(SESSION_KEY) === null) return; // sudah dikeluarkan karena sesi berakhir
        if (
          !tersimpan &&
          !opts.otomatis &&
          !window.confirm('Ada perubahan yang belum tersimpan ke server. Tetap keluar? Perubahan itu akan hilang.')
        ) {
          return;
        }
      } finally {
        logoutBusyRef.current = false;
      }
    }
    void serverLogout(); // hapus token di server
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(NAV_KEY);
      clearPersistedUi();
    } catch {
      /* abaikan */
    }
    setSession(null);
    // Staf: data kerja ada di server, jadi salinan di perangkat ini dihapus (aman di komputer bersama).
    try {
      sessionStorage.removeItem(STORAGE_DB_KEY);
      localStorage.removeItem(STORAGE_DB_KEY); // sisa versi lama
    } catch {
      /* abaikan */
    }
    void clearLocalVault();
    setDb({ ...seedDatabase(), role: db.role });
    setSelectedProjectId(null);
    setAlurRow(null);
    setDocView(null);
    setMobileMenuOpen(false);
  };

  // Pulihkan role & inspektor setelah refresh (sesi dipulihkan dari sessionStorage)
  useEffect(() => {
    if (session) {
      setDb((prev) => (prev.role === session.role ? prev : { ...prev, role: session.role }));
      if (session.inspectorId) setActiveInspectorId(session.inspectorId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Token kedaluwarsa di server -> kembali ke halaman login
  const logoutRef = useRef(handleLogout);
  logoutRef.current = handleLogout;
  useEffect(() => {
    setAuthExpiredHandler(() => {
      setAuthError('Sesi berakhir. Silakan login ulang.');
      void logoutRef.current({ sesiBerakhir: true });
    });
    return () => setAuthExpiredHandler(null);
  }, []);

  // Keluar otomatis saat tidak aktif (peringatan 60 detik sebelumnya)
  const idle = useIdleLogout(
    Boolean(session) && IDLE_MS > IDLE_WARN_MS,
    () => {
      setAuthError('Anda keluar otomatis karena tidak aktif. Silakan login ulang.');
      void logoutRef.current({ otomatis: true });
    },
    { idleMs: IDLE_MS, warnMs: IDLE_WARN_MS }
  );

  // Simpan menu aktif agar tetap di menu yang sama setelah refresh
  useEffect(() => {
    if (!session) return;
    try {
      sessionStorage.setItem(
        NAV_KEY,
        JSON.stringify({ tab: activeTab, proj: selectedProjectId, doc: docView })
      );
    } catch {
      /* abaikan */
    }
  }, [session, activeTab, selectedProjectId, docView]);

  useEffect(() => {
    if (activeTab !== 'proyek' && docView) setDocView(null);
  }, [activeTab, docView]);

  useEffect(() => {
    if (docView && !DOC_EDITOR_ROLES.includes(db.role)) setDocView(null);
  }, [docView, db.role]);

  useEffect(() => {
    if (!TAB_ACCESS[db.role].includes(activeTab)) {
      setActiveTab('overview');
    }
  }, [activeTab, db.role]);

  /** Logo Portal SLO: kembali ke halaman utama (Overview). */
  const goHome = () => {
    setActiveTab('overview');
    setSelectedProjectId(null);
    setAlurRow(null);
    setDocView(null);
    setMobileMenuOpen(false);
  };

  // Overlay tingkat App yang ditutup duluan saat tombol Kembali ditekan.
  useBackOverlay(Boolean(session) && mobileMenuOpen, () => setMobileMenuOpen(false));
  useBackOverlay(Boolean(session) && panduanOpen, () => setPanduanOpen(false));
  useBackOverlay(Boolean(session) && changePwOpen, () => setChangePwOpen(false));
  useBackOverlay(Boolean(session) && fotoOpen, () => setFotoOpen(false));
  useBackOverlay(Boolean(session) && confirmResetOpen, () => setConfirmResetOpen(false));

  useBackNavigation({
    session,
    role: db.role,
    activeTab,
    selectedProjectId,
    docView,
    alurRow,
    showToast,
    setMobileMenuOpen,
    setActiveTab,
    setSelectedProjectId,
    setDocView,
    setAlurRow,
  });

  useEffect(() => {
    if (!panduanOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanduanOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panduanOpen]);

  const handleNavigate = (tab: string) => {
    if (!TAB_ACCESS[db.role].includes(tab as ActiveTab)) {
      showToast('Menu ini tidak tersedia untuk peran Anda');
      return;
    }
    if (tab === 'input-pelanggan') setEditingPelangganId(null);
    if (tab === 'input-penawaran') setEditingPenawaranId(null);
    setActiveTab(tab as ActiveTab);
    setDocView(null);
    if (tab !== 'proyek') {
      setSelectedProjectId(null);
      setAlurRow(null);
    }
    setMobileMenuOpen(false);
  };

  /** Buka editor ST / Surat Jalan / JSA sebagai langkah alur di Daftar Pekerjaan. */
  const openDocEditor = (docTab: DocTab) => {
    if (!DOC_EDITOR_ROLES.includes(db.role)) {
      showToast('Dokumen ST, JSA & Surat Jalan tidak tersedia untuk peran Anda');
      return;
    }
    setActiveTab('proyek');
    setDocView(docTab);
    setMobileMenuOpen(false);
  };

  const projectActions = useProjectHandlers({
    db,
    setDb,
    session,
    showToast,
    openDocEditor,
    setActiveTab,
    setSelectedProjectId,
    setAlurRow,
    setDocView,
    setMobileMenuOpen,
  });

  const salesActions = useSalesHandlers({
    db,
    userName: session?.name ?? '',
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
  });

  const { regenJob, handleRegenDone, handleApplyTteToEditors } = useSignedPdfRegen({ session, db, setDb, showToast });

  const docActions = useDocArchiveHandlers({
    db,
    setDb,
    session,
    showToast,
    openDocEditor,
    setSelectedProjectId,
    handleApplyTteToEditors,
  });

  const { handleResetDemoData, handleLoadContohPenjualan } = useDemoData({
    db,
    setDb,
    setSelectedProjectId,
    setConfirmResetOpen,
    saveNow: sync.saveNow,
    showToast,
  });

  const handleGlobalPrintOrPdf = async () => {
    if (printingGlobal) return;
    setPrintingGlobal(true);
    try {
      const a4Node = document.querySelector('.a4-paper') as HTMLElement | null;
      const targetEl = a4Node || workspaceRef.current;
      const safeTitle = currentTabInfo.title.replace(/[^a-zA-Z0-9_-]+/g, '-');
      const fileName = `Portal-SLO-${safeTitle}.pdf`;
      await printWithPdfFallback({
        element: targetEl,
        filename: fileName,
        singlePageFit: Boolean(a4Node),
        marginMm: a4Node ? 0 : 8,
        onFallbackToPdf: () => {
          showToast(`Mode preview membatasi cetak — mengunduh "${fileName}" langsung`);
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mencetak / membuat PDF');
    } finally {
      setPrintingGlobal(false);
    }
  };

  if (!session) {
    return (
      <>
        <LoginView
          inspectors={db.insp}
          onPortalLogin={handlePortalLogin}
          authError={authError}
        />
        <ToastBanner message={toastMsg} />
      </>
    );
  }

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    // Satu menu "Penjualan" (tab ikon Pelanggan / Penawaran / Sales Order) menggantikan tiga grup submenu.
    { id: 'data-pelanggan', label: 'Penjualan', icon: Table2, badge: isDirektur(db.role) ? menungguTtd.total || undefined : undefined },
    { id: 'proyek', label: 'Daftar Pekerjaan', icon: FolderKanban, badge: db.proj.length },
    { id: 'layanan-slo', label: 'Layanan SLO', icon: ClipboardList },
    // Satu menu "Dokumen" berisi empat tab ikon: Rekap Dokumen, Inventaris, Personel TTK, Alat Uji (lihat DokumenTabs).
    // Peran tanpa akses Rekap (mis. Sales) langsung masuk ke Inventaris.
    {
      id: TAB_ACCESS[db.role].includes('rekap-dokumen') ? 'rekap-dokumen' : 'inventaris',
      label: 'Dokumen',
      icon: Archive,
      badge: (getSignedArchives(db.docArchives, db.proj).length + db.companyDocs.length) || undefined,
    },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ].filter((item) => TAB_ACCESS[db.role].includes(item.id as ActiveTab)) as {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[];

  // Menu jarang dipakai: ikon kecil di bawah sidebar (Profil LIT, Aplikasi, Kelola Akun untuk Admin).
  const footerTabs = (
    [
      { id: 'profil', label: 'Profil LIT', icon: Building2 },
      { id: 'aplikasi', label: 'Aplikasi', icon: AppWindow },
      { id: 'rekap-absensi', label: 'Rekap Absensi', icon: CalendarCheck },
      { id: 'akun', label: 'Kelola Akun', icon: UserCog },
    ] as { id: ActiveTab; label: string; icon: typeof Building2 }[]
  ).filter((t) => TAB_ACCESS[db.role].includes(t.id));

  const dokumenTabs = (
    [
      { id: 'rekap-dokumen', label: 'Rekap Dokumen & Scan TTD', short: 'Rekap Dokumen', desc: 'Arsip PDF & scan TTD', icon: Archive, count: getSignedArchives(db.docArchives, db.proj).length },
      { id: 'inventaris', label: 'Inventaris Perusahaan', short: 'Inventaris', desc: 'Dokumen legal perusahaan', icon: FolderArchive, count: db.companyDocs.length },
      { id: 'personel', label: 'Personel TTK (SKTTK & K3)', short: 'Personel TTK', desc: 'SKTTK & sertifikat K3', icon: Users, count: undefined },
      { id: 'alat', label: 'Alat Uji & Kalibrasi', short: 'Alat Uji', desc: 'Kalibrasi & masa berlaku', icon: Wrench, count: undefined },
    ] as { id: DokumenTabId; label: string; short: string; desc: string; icon: typeof Archive; count?: number }[]
  ).filter((t) => TAB_ACCESS[db.role].includes(t.id));

  // Proyek yang boleh dilihat di Layanan SLO — aturan yang sama dengan daftar di Daftar Pekerjaan.
  const layananProjects = db.proj.filter((p) => {
    if (db.role === 'inspektor') {
      const id = session.inspectorId || activeInspectorId;
      return (
        Boolean(p.team && (p.team.lead === id || p.team.ins.includes(id))) ||
        Boolean(p.instalasi?.some((i) => i.teamIds?.includes(id)))
      );
    }
    if (db.role === 'pjt') {
      const me = session.pjtName || session.name;
      const id = session.inspectorId || activeInspectorId;
      const asTtk = Boolean(p.team && (p.team.lead === id || p.team.ins.includes(id)));
      return asTtk || Boolean(p.pjtName && isSamePersonName(p.pjtName, me));
    }
    return true;
  });

  const currentTabInfo = TAB_META[activeTab];
  // Surat Tugas/JSA/Surat Jalan dibuat Tenaga Teknik (& Admin). PJT hanya mereview untuk proyek miliknya.
  const linkedStProject = db.proj.find((x) => x.id === db.suratTugas.projectId);
  // Tenaga Teknik: hanya Leader & anggota tim yang ditunjuk pada proyek terkait yang boleh mengisi dokumen.
  const myInspectorId = session.inspectorId || activeInspectorId;
  const notInProjectTeam =
    db.role === 'inspektor' &&
    !(
      linkedStProject?.team &&
      (linkedStProject.team.lead === myInspectorId || linkedStProject.team.ins.includes(myInspectorId))
    );
  const docEditorReadOnly =
    isDirektur(db.role) ||
    db.role === 'sales' ||
    notInProjectTeam ||
    (db.role === 'pjt' &&
      Boolean(linkedStProject?.pjtName) &&
      isSamePersonName(linkedStProject?.pjtName, session.pjtName || session.name));
  const isDocEditor = activeTab === 'proyek' && docView !== null;


  // Dibuka dari kolom Action Daftar Pekerjaan: hanya popup langkah, Daftar Pekerjaan tetap di belakangnya.
  const popupOnlyAktif = Boolean(alurRow?.popupOnly && alurRow.projectId === selectedProjectId && activeTab === 'proyek');
  const docProject = db.proj.find((x) => x.id === selectedProjectId) || linkedStProject || null;

  return (
    <div className="min-h-dvh w-full bg-[#0B1221] flex flex-col lg:flex-row font-sans">
      {/* Mobile top bar */}
      <MobileTopBar onGoHome={goHome} />

      <AppSidebar
        mobileMenuOpen={mobileMenuOpen}
        navItems={navItems}
        footerTabs={footerTabs}
        activeTab={activeTab}
        session={session}
        role={db.role}
        onCloseMenu={() => setMobileMenuOpen(false)}
        onGoHome={goHome}
        onNavigate={handleNavigate}
        onOpenFoto={() => setFotoOpen(true)}
        onOpenChangePw={() => setChangePwOpen(true)}
        onLogout={() => void handleLogout()}
      />

      {/* Bilah tab bawah: hanya di HP, disembunyikan saat editor dokumen terbuka */}
      {!isDocEditor && (
        <MobileBottomNav
          navItems={navItems}
          activeTab={activeTab}
          mobileMenuOpen={mobileMenuOpen}
          onNavigate={handleNavigate}
          onOpenMenu={() => setMobileMenuOpen(true)}
          onCloseMenu={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Main Light Workspace Canvas */}
      <main className={`${isDocEditor ? 'no-print ' : ''}flex-1 bg-[#F8FAFC] lg:rounded-tl-[28px] min-h-dvh flex flex-col overflow-x-hidden ${isDocEditor ? '' : 'pb-[calc(3.5rem+env(safe-area-inset-bottom))]'} lg:pb-0`}>
        <AppHeader
          currentTabInfo={currentTabInfo}
          activeTab={activeTab}
          role={db.role}
          alerts={alerts}
          syncStatus={sync.status}
          syncLabel={syncLabel}
          printingGlobal={printingGlobal}
          onOpenPanduan={() => setPanduanOpen(true)}
          onNavigate={handleNavigate}
          onPrint={handleGlobalPrintOrPdf}
        />

        {/* Active View Content */}
        <div
          ref={workspaceRef}
          // Berganti halaman = isi memudar masuk. Tab dalam satu menu (Dokumen / Penjualan) tidak memuat ulang
          // wadah ini, supaya penanda tab bisa bergeser mulus.
          key={`${
            ['rekap-dokumen', 'inventaris', 'personel', 'alat'].includes(activeTab)
              ? 'dokumen'
              : PELANGGAN_TABS.includes(activeTab)
              ? 'penjualan'
              : activeTab
          }:${selectedProjectId && !popupOnlyAktif ? 'detail' : ''}`}
          className="view-enter flex-1 p-5 md:p-7"
        >
          <ActiveView
            db={db}
            setDb={setDb}
            session={session}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            selectedProjectId={selectedProjectId}
            setSelectedProjectId={setSelectedProjectId}
            alurRow={alurRow}
            setAlurRow={setAlurRow}
            activeInspectorId={activeInspectorId}
            setActiveInspectorId={setActiveInspectorId}
            editingPelangganId={editingPelangganId}
            setEditingPelangganId={setEditingPelangganId}
            editingPenawaranId={editingPenawaranId}
            setEditingPenawaranId={setEditingPenawaranId}
            layananProjects={layananProjects}
            dokumenTabs={dokumenTabs}
            popupOnlyAktif={popupOnlyAktif}
            syncLabel={syncLabel}
            showToast={showToast}
            onOpenFoto={() => setFotoOpen(true)}
            onOpenResetConfirm={() => setConfirmResetOpen(true)}
            handleNavigate={handleNavigate}
            projectActions={projectActions}
            salesActions={salesActions}
            docActions={docActions}
          />
        </div>
        <footer className="no-print px-5 md:px-7 pb-5 pt-1 text-center text-xs text-slate-500">
          Design by <span className="font-semibold text-slate-500">Bagus Indra</span>
        </footer>
      </main>


      {/* Editor ST / Surat Jalan / JSA: jendela di atas halaman Daftar Pekerjaan (tanpa pindah halaman) */}
      {isDocEditor && docView && (
        <DocEditorOverlay
          docView={docView}
          setDocView={setDocView}
          db={db}
          setDb={setDb}
          session={session}
          docProject={docProject}
          linkedStProject={linkedStProject}
          docEditorReadOnly={docEditorReadOnly}
          handleSaveDocArchive={docActions.handleSaveDocArchive}
          handleNavigate={handleNavigate}
          handleWizardSave={projectActions.handleWizardSave}
          showToast={showToast}
        />
      )}

      {regenJob && (
        <SignedPdfRenderer
          regenJob={regenJob}
          db={db}
          session={session}
          onSaveDocArchive={docActions.handleSaveDocArchive}
          onDone={handleRegenDone}
        />
      )}

      {changePwOpen && <GantiPasswordModal onClose={() => setChangePwOpen(false)} onToast={showToast} />}
      {fotoOpen && session && (
        <FotoProfilModal
          nama={session.name}
          username={session.username}
          fotoUrl={session.photoURL}
          onSaved={handleFotoSaved}
          onClose={() => setFotoOpen(false)}
          onToast={showToast}
        />
      )}

      {idle.secondsLeft !== null && (
        <IdleWarningModal
          secondsLeft={idle.secondsLeft}
          onStay={idle.stayActive}
          onLogout={() => void handleLogout()}
        />
      )}

      {/* Reset Demo Data Confirmation Modal (no window.confirm) */}
      {confirmResetOpen && (
        <ResetDataDialog
          onClose={() => setConfirmResetOpen(false)}
          onLoadContoh={handleLoadContohPenjualan}
          onReset={handleResetDemoData}
        />
      )}

      {panduanOpen && <PanduanDialog role={db.role} onClose={() => setPanduanOpen(false)} />}

      {/* Non-intrusive Toast Notification */}
      <ToastBanner message={toastMsg} />
    </div>
  );
}
