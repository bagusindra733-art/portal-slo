import { useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { Role, UserSession } from '../../types/portal';
import type { DocTab } from '../../components/DocEditorSuite';
import type { AlurRowKey } from '../../components/AlurTabel';
import {
  EXIT_CONFIRM_WINDOW_MS,
  EXIT_TOAST_MESSAGE,
  navKey,
  type NavState as HistoryNavState,
} from '../../utils/navHistory';
import { backNav } from '../../utils/backNavigation';
import { DOC_EDITOR_ROLES, TAB_ACCESS, VALID_DOCS, VALID_TABS, type ActiveTab, type AlurRowState } from '../navConfig';

/**
 * Tombol Kembali (Android Capacitor / browser): ikuti riwayat halaman dalam aplikasi, dan wajib tekan 2x untuk keluar.
 * Menyinkronkan posisi (menu, proyek, editor dokumen, langkah alur) ke riwayat browser.
 */
export function useBackNavigation({
  session,
  role,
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
}: {
  session: UserSession | null;
  role: Role;
  activeTab: ActiveTab;
  selectedProjectId: string | null;
  docView: DocTab | null;
  alurRow: AlurRowState;
  showToast: (msg: string, ms?: number) => void;
  setMobileMenuOpen: Dispatch<SetStateAction<boolean>>;
  setActiveTab: Dispatch<SetStateAction<ActiveTab>>;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  setDocView: Dispatch<SetStateAction<DocTab | null>>;
  setAlurRow: Dispatch<SetStateAction<AlurRowState>>;
}) {
  const navFromPop = useRef(false);
  const lastNavKey = useRef<string | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const roleRef = useRef(role);
  roleRef.current = role;
  const showExitToastRef = useRef(() => {});
  showExitToastRef.current = () => showToast(EXIT_TOAST_MESSAGE, EXIT_CONFIRM_WINDOW_MS);

  const buildNavState = (): HistoryNavState => ({
    tab: activeTab,
    proj: selectedProjectId,
    doc: docView,
    row: alurRow && alurRow.projectId === selectedProjectId ? alurRow.row : null,
    popupOnly: Boolean(alurRow?.popupOnly && alurRow.projectId === selectedProjectId),
  });

  useLayoutEffect(() => {
    const initNav = sessionRef.current ? buildNavState() : null;
    lastNavKey.current = initNav ? navKey(initNav) : null;
    return backNav.init({
      initialRoute: initNav,
      onExitPrompt: () => showExitToastRef.current(),
      onRoutePop: (target) => {
        if (!sessionRef.current) return false;
        const nextTab: ActiveTab =
          VALID_TABS.includes(target.tab as ActiveTab) && TAB_ACCESS[roleRef.current]?.includes(target.tab as ActiveTab)
            ? (target.tab as ActiveTab)
            : 'overview';
        const nextProj = nextTab === 'proyek' ? (target.proj ?? null) : null;
        const nextDoc: DocTab | null =
          nextTab === 'proyek' &&
          target.doc &&
          VALID_DOCS.includes(target.doc as DocTab) &&
          DOC_EDITOR_ROLES.includes(roleRef.current)
            ? (target.doc as DocTab)
            : null;
        const nextRow = nextTab === 'proyek' && nextProj && target.row ? (target.row as AlurRowKey) : null;
        const nextPopupOnly = Boolean(nextRow && target.popupOnly);
        const resolved: HistoryNavState = {
          tab: nextTab,
          proj: nextProj,
          doc: nextDoc,
          row: nextRow,
          popupOnly: nextPopupOnly,
        };
        const nextKey = navKey(resolved);
        if (nextKey === lastNavKey.current) return false;
        navFromPop.current = true;
        lastNavKey.current = nextKey;
        setMobileMenuOpen(false);
        setActiveTab(nextTab);
        setSelectedProjectId(nextProj);
        setDocView(nextDoc);
        setAlurRow(nextRow && nextProj ? { projectId: nextProj, row: nextRow, popupOnly: nextPopupOnly } : null);
        return true;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (!session) {
      if (lastNavKey.current !== null) {
        lastNavKey.current = null;
        backNav.syncRoute(null, 'replace');
      }
      return;
    }
    const nav = buildNavState();
    const key = navKey(nav);
    if (lastNavKey.current === null) {
      lastNavKey.current = key;
      backNav.syncRoute(nav, 'replace');
      return;
    }
    if (key === lastNavKey.current) {
      // Perubahan berasal dari tombol Kembali (sudah dicatat): reset penanda agar navigasi berikutnya tetap tercatat.
      navFromPop.current = false;
      return;
    }
    lastNavKey.current = key;
    navFromPop.current = false;
    backNav.syncRoute(nav, 'push');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, activeTab, selectedProjectId, docView, alurRow]);
}
