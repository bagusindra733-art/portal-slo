import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EXIT_CONFIRM_WINDOW_MS,
  LOGIN_HASH,
  hashToNav,
  navKey,
  navToHash,
  type NavState,
} from '../navHistory';
import { backNav } from '../backNavigation';

interface HistoryEntry {
  state: unknown;
  url: string;
}

function createFakeBrowser() {
  const stack: HistoryEntry[] = [{ state: null, url: '/' }];
  let idx = 0;
  const winListeners = new Map<string, Set<(e: unknown) => void>>();
  const docListeners = new Map<string, Set<(e: unknown) => void>>();

  const updateHash = (url: string) => {
    const hashPos = url.indexOf('#');
    fakeWindow.location.hash = hashPos >= 0 ? url.slice(hashPos) : '';
  };

  const fakeWindow = {
    location: { pathname: '/', search: '', hash: '' },
    history: {
      get length() {
        return stack.length;
      },
      get state() {
        return stack[idx]?.state ?? null;
      },
      pushState(state: unknown, _title: string, url = '') {
        stack.splice(idx + 1);
        stack.push({ state, url });
        idx = stack.length - 1;
        updateHash(url);
      },
      replaceState(state: unknown, _title: string, url = '') {
        stack[idx] = { state, url };
        updateHash(url);
      },
      back() {
        if (idx <= 0) return false;
        idx -= 1;
        updateHash(stack[idx].url);
        const listeners = winListeners.get('popstate');
        listeners?.forEach((fn) => fn({ state: stack[idx].state }));
        return true;
      },
    },
    addEventListener(type: string, fn: (e: unknown) => void) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchTap() {
      const listeners = winListeners.get('click');
      listeners?.forEach((fn) => fn({ type: 'click' }));
    },
    pressHardwareBack(): 'handled' | 'exited' {
      if (idx <= 0) return 'exited';
      this.history.back();
      return 'handled';
    },
    canGoBack() {
      return idx > 0;
    },
  };

  const fakeDocument = {
    visibilityState: 'visible',
    addEventListener(type: string, fn: (e: unknown) => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const fakeNavigator = { userActivation: { isActive: true } };

  return { fakeWindow, fakeDocument, fakeNavigator };
}

describe('navHistory', () => {
  it('round-trips tab, project, doc, and popup state via hash', () => {
    const cases: NavState[] = [
      { tab: 'overview', proj: null, doc: null },
      { tab: 'proyek', proj: null, doc: null },
      { tab: 'data-penawaran', proj: null, doc: null },
      { tab: 'proyek', proj: 'p-123', doc: null },
      { tab: 'proyek', proj: 'p-123', doc: 'surat-tugas' },
      { tab: 'proyek', proj: 'p-123', doc: null, row: 'prep_docs', popupOnly: true },
    ];
    for (const c of cases) {
      const hash = navToHash(c);
      const parsed = hashToNav(hash);
      expect(parsed).toEqual({
        tab: c.tab,
        proj: c.proj,
        doc: c.doc,
        row: c.row ?? null,
        popupOnly: Boolean(c.popupOnly),
      });
    }
  });

  it('strips overlay suffix and ignores non-route hashes', () => {
    expect(hashToNav('#data-penawaran~ov=ov-2')).toEqual({
      tab: 'data-penawaran',
      proj: null,
      doc: null,
      row: null,
      popupOnly: false,
    });
    expect(hashToNav('')).toBeNull();
    expect(hashToNav('#')).toBeNull();
    expect(hashToNav(LOGIN_HASH)).toBeNull();
    expect(hashToNav('#_guard')).toBeNull();
  });
});

describe('BackNavigationManager (Browser + Capacitor Android)', () => {
  let cleanup: (() => void) | null = null;
  let browser: ReturnType<typeof createFakeBrowser>;

  beforeEach(() => {
    vi.useFakeTimers();
    browser = createFakeBrowser();
    vi.stubGlobal('window', browser.fakeWindow);
    vi.stubGlobal('document', browser.fakeDocument);
    vi.stubGlobal('navigator', browser.fakeNavigator);
  });

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('navigates Penawaran -> Daftar Pekerjaan -> Overview -> 2x back to exit', () => {
    let current: NavState = { tab: 'overview', proj: null, doc: null };
    const exitPrompts: number[] = [];

    cleanup = backNav.init({
      initialRoute: current,
      onExitPrompt: () => exitPrompts.push(Date.now()),
      onRoutePop: (target) => {
        if (navKey(target) === navKey(current)) return false;
        current = target;
        return true;
      },
    });

    browser.fakeWindow.dispatchTap();
    current = { tab: 'proyek', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    browser.fakeWindow.dispatchTap();
    current = { tab: 'data-penawaran', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(current.tab).toBe('proyek');
    expect(exitPrompts).toHaveLength(0);

    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(current.tab).toBe('overview');
    expect(exitPrompts).toHaveLength(0);

    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(exitPrompts).toHaveLength(1);
    expect(current.tab).toBe('overview');
    expect(browser.fakeWindow.canGoBack()).toBe(false);

    expect(browser.fakeWindow.pressHardwareBack()).toBe('exited');
  });

  it('handles native Capacitor Android backButton (Daftar Pekerjaan -> Penawaran -> 2x exit)', () => {
    let current: NavState = { tab: 'overview', proj: null, doc: null };
    let prompts = 0;
    let exited = false;
    const exitApp = () => {
      exited = true;
    };

    cleanup = backNav.init({
      initialRoute: current,
      onExitPrompt: () => {
        prompts += 1;
      },
      onRoutePop: (target) => {
        if (navKey(target) === navKey(current)) return false;
        current = target;
        return true;
      },
    });

    browser.fakeWindow.dispatchTap();
    current = { tab: 'proyek', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    browser.fakeWindow.dispatchTap();
    current = { tab: 'data-penawaran', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    // Back 1: Penawaran -> Daftar Pekerjaan
    backNav.handleCapacitorBack(exitApp);
    expect(current.tab).toBe('proyek');
    expect(exited).toBe(false);

    // Back 2: Daftar Pekerjaan -> Overview
    backNav.handleCapacitorBack(exitApp);
    expect(current.tab).toBe('overview');
    expect(exited).toBe(false);

    // Back 3: Root -> shows prompt, does NOT exit yet
    backNav.handleCapacitorBack(exitApp);
    expect(prompts).toBe(1);
    expect(exited).toBe(false);

    // Back 4 within 2.5s -> calls Capacitor exitApp()
    backNav.handleCapacitorBack(exitApp);
    expect(exited).toBe(true);
  });

  it('re-arms exit guard after timeout if user did not press back a second time', () => {
    const current: NavState = { tab: 'overview', proj: null, doc: null };
    let prompts = 0;
    let exited = false;

    cleanup = backNav.init({
      initialRoute: current,
      onExitPrompt: () => {
        prompts += 1;
      },
      onRoutePop: () => false,
    });

    browser.fakeWindow.dispatchTap();
    backNav.handleCapacitorBack(() => {
      exited = true;
    });
    expect(prompts).toBe(1);
    expect(exited).toBe(false);

    vi.advanceTimersByTime(EXIT_CONFIRM_WINDOW_MS + 150);
    backNav.handleCapacitorBack(() => {
      exited = true;
    });
    expect(prompts).toBe(2);
    expect(exited).toBe(false);
  });

  it('closes open overlay on back, and skips stale overlay entries closed via UI', () => {
    let current: NavState = { tab: 'proyek', proj: null, doc: null };
    let modalOpen = false;
    let prompts = 0;

    cleanup = backNav.init({
      initialRoute: current,
      onExitPrompt: () => {
        prompts += 1;
      },
      onRoutePop: (target) => {
        if (navKey(target) === navKey(current)) return false;
        current = target;
        return true;
      },
    });

    browser.fakeWindow.dispatchTap();
    current = { tab: 'data-penawaran', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    modalOpen = true;
    const ov1 = backNav.registerOverlay(() => {
      modalOpen = false;
    });
    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(modalOpen).toBe(false);
    expect(current.tab).toBe('data-penawaran');
    backNav.unregisterOverlay(ov1);

    modalOpen = true;
    const ov2 = backNav.registerOverlay(() => {
      modalOpen = false;
    });
    modalOpen = false;
    backNav.unregisterOverlay(ov2);

    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(current.tab).toBe('proyek');
    expect(prompts).toBe(0);
  });

  it('skips pre-logout history entries and guards LoginView with 2x back', () => {
    let current: NavState | null = { tab: 'overview', proj: null, doc: null };
    let prompts = 0;

    cleanup = backNav.init({
      initialRoute: current,
      onExitPrompt: () => {
        prompts += 1;
      },
      onRoutePop: (target) => {
        if (!current || navKey(target) === navKey(current)) return false;
        current = target;
        return true;
      },
    });

    browser.fakeWindow.dispatchTap();
    current = { tab: 'proyek', proj: null, doc: null };
    backNav.syncRoute(current, 'push');

    current = null;
    backNav.syncRoute(null, 'replace');

    expect(browser.fakeWindow.pressHardwareBack()).toBe('handled');
    expect(current).toBeNull();
    expect(prompts).toBe(1);
    expect(browser.fakeWindow.canGoBack()).toBe(false);
  });
});
