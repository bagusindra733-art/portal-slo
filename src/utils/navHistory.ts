export interface NavState {
  tab: string;
  proj: string | null;
  doc: string | null;
  row?: string | null;
  popupOnly?: boolean;
}

export const EXIT_CONFIRM_WINDOW_MS = 2500;
export const EXIT_TOAST_MESSAGE = 'Tekan kembali sekali lagi untuk keluar';
export const LOGIN_HASH = '#login';

export interface GuardHistoryState {
  __sloGuard: true;
}

export interface RouteHistoryState extends NavState {
  __sloRoute: true;
  __sloOverlay?: string;
}

export interface LoginHistoryState {
  __sloLogin: true;
}

export type PortalHistoryState = GuardHistoryState | RouteHistoryState | LoginHistoryState;

export function navKey(nav: NavState): string {
  return `${nav.tab}|${nav.proj ?? ''}|${nav.doc ?? ''}|${nav.row ?? ''}|${nav.popupOnly ? '1' : ''}`;
}

export function navToHash(nav: NavState): string {
  let path = `#${encodeURIComponent(nav.tab)}`;
  if (nav.tab === 'proyek' && nav.proj) {
    path += `/${encodeURIComponent(nav.proj)}`;
    if (nav.doc) {
      path += `/${encodeURIComponent(nav.doc)}`;
    }
  }
  const params = new URLSearchParams();
  if (nav.row) params.set('row', nav.row);
  if (nav.popupOnly) params.set('popup', '1');
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function stripOverlaySuffix(hash: string): string {
  const idx = hash.indexOf('~ov=');
  return idx >= 0 ? hash.slice(0, idx) : hash;
}

export function hashToNav(rawHash: string): Partial<NavState> | null {
  const cleaned = stripOverlaySuffix(rawHash || '').trim();
  if (!cleaned || cleaned === '#' || cleaned === LOGIN_HASH || cleaned === '#_guard') {
    return null;
  }
  const body = cleaned.startsWith('#') ? cleaned.slice(1) : cleaned;
  const qIdx = body.indexOf('?');
  const pathPart = qIdx >= 0 ? body.slice(0, qIdx) : body;
  const queryPart = qIdx >= 0 ? body.slice(qIdx + 1) : '';
  const segments = pathPart.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const decode = (s: string) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };

  const tab = decode(segments[0]);
  const proj = tab === 'proyek' && segments[1] ? decode(segments[1]) : null;
  const doc = tab === 'proyek' && proj && segments[2] ? decode(segments[2]) : null;
  const params = new URLSearchParams(queryPart);
  const row = params.get('row');
  const popupOnly = params.get('popup') === '1';

  return {
    tab,
    proj,
    doc,
    row: row || null,
    popupOnly,
  };
}

export function isGuardHistoryState(st: unknown): st is GuardHistoryState {
  return Boolean(st && typeof st === 'object' && (st as GuardHistoryState).__sloGuard === true);
}

export function isRouteHistoryState(st: unknown): st is RouteHistoryState {
  return Boolean(
    st &&
      typeof st === 'object' &&
      (st as RouteHistoryState).__sloRoute === true &&
      typeof (st as RouteHistoryState).tab === 'string'
  );
}

export function isLoginHistoryState(st: unknown): st is LoginHistoryState {
  return Boolean(st && typeof st === 'object' && (st as LoginHistoryState).__sloLogin === true);
}
