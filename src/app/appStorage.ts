import { normalizeDocCategory, type AppDatabaseState, type UserSession } from '../types/portal';
import { seedDatabase } from '../utils/portalUtils';
import { hasSessionToken } from '../services/accountApi';
import { hashToNav } from '../utils/navHistory';
import { DOC_EDITOR_ROLES, TAB_ACCESS, VALID_DOCS, VALID_TABS, type ActiveTab, type NavState } from './navConfig';
import type { DocTab } from '../components/DocEditorSuite';

export const STORAGE_DB_KEY = 'portal-slo-react-v1';
export const SESSION_KEY = 'slo_session';
export const NAV_KEY = 'slo_nav';

/**
 * Salinan data kerja di perangkat hanya disimpan di sessionStorage (hilang saat tab ditutup),
 * karena sumber data sebenarnya ada di server. Salinan lama di localStorage (versi sebelumnya)
 * yang bisa tertinggal di komputer bersama dibuang di sini.
 */
export function purgeLegacyLocalCache() {
  try {
    localStorage.removeItem(STORAGE_DB_KEY);
  } catch {
    /* abaikan */
  }
}

export function loadInitialDatabase(): AppDatabaseState {
  purgeLegacyLocalCache();
  try {
    const raw = hasSessionToken() ? sessionStorage.getItem(STORAGE_DB_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppDatabaseState>;
      const seeded = seedDatabase();
      if (parsed && Array.isArray(parsed.proj) && Array.isArray(parsed.insp) && Array.isArray(parsed.tools)) {
        const existingInspIds = new Set(parsed.insp.map((i) => i.id));
        const mergedInsp = [
          ...parsed.insp,
          ...seeded.insp.filter((si) => !existingInspIds.has(si.id)),
        ];
        const mergedProj = parsed.proj.map((projItem) => {
          if (projItem.pjtName) return projItem;
          const seededMatch = seeded.proj.find((sp) => sp.id === projItem.id);
          return seededMatch?.pjtName ? { ...projItem, pjtName: seededMatch.pjtName } : projItem;
        });
        return {
          ...seeded,
          ...parsed,
          insp: mergedInsp,
          proj: mergedProj,
          suratTugas: parsed.suratTugas || seeded.suratTugas,
          suratJalan: parsed.suratJalan || seeded.suratJalan,
          jsa: parsed.jsa || seeded.jsa,
          joSoRecords:
            Array.isArray(parsed.joSoRecords) && parsed.joSoRecords.length > 0
              ? parsed.joSoRecords
              : seeded.joSoRecords,
          docArchives: Array.isArray(parsed.docArchives) ? parsed.docArchives : seeded.docArchives,
          pelanggan: Array.isArray(parsed.pelanggan) ? parsed.pelanggan : seeded.pelanggan,
          suratPenawaran: Array.isArray(parsed.suratPenawaran) ? parsed.suratPenawaran : seeded.suratPenawaran,
          companyDocs: Array.isArray(parsed.companyDocs)
            ? parsed.companyDocs.map((d) => ({ ...d, category: normalizeDocCategory(d.category) }))
            : seeded.companyDocs,
        };
      }
    }
  } catch {
    // Fallback to clean seed
  }
  return seedDatabase();
}

/** Baca sesi login yang tersimpan (hanya valid bila token server masih ada). */
export function readStoredSession(): UserSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw && hasSessionToken() ? (JSON.parse(raw) as UserSession) : null;
  } catch {
    return null;
  }
}

/** Pulihkan menu terakhir yang dibuka setelah refresh (F5). Jatuh ke Overview bila tidak ada / tidak diizinkan. */
export function readStoredNav(): NavState {
  const fallback: NavState = { tab: 'overview', proj: null, doc: null };
  try {
    const sess = readStoredSession();
    if (!sess) return fallback;
    const hashNav = hashToNav(window.location.hash);
    const stateFromHistory = window.history.state as Partial<NavState> | null;
    const raw = sessionStorage.getItem(NAV_KEY);
    const st = (hashNav?.tab
      ? hashNav
      : stateFromHistory?.tab
      ? stateFromHistory
      : raw
      ? JSON.parse(raw)
      : null) as Partial<NavState> | null;
    if (!st || !st.tab || !VALID_TABS.includes(st.tab as ActiveTab)) return fallback;
    if (!TAB_ACCESS[sess.role]?.includes(st.tab as ActiveTab)) return fallback;
    const doc =
      st.tab === 'proyek' && st.doc && VALID_DOCS.includes(st.doc as DocTab) && DOC_EDITOR_ROLES.includes(sess.role)
        ? (st.doc as DocTab)
        : null;
    return { tab: st.tab as ActiveTab, proj: typeof st.proj === 'string' ? st.proj : null, doc };
  } catch {
    return fallback;
  }
}
