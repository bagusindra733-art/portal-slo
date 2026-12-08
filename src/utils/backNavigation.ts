import { useLayoutEffect, useRef } from 'react';
import {
  EXIT_CONFIRM_WINDOW_MS,
  LOGIN_HASH,
  NavState,
  RouteHistoryState,
  hashToNav,
  isGuardHistoryState,
  isLoginHistoryState,
  navKey,
  isRouteHistoryState,
  navToHash,
} from './navHistory';

interface OverlayEntry {
  id: string;
  onClose: () => void;
}

export interface BackNavInitOptions {
  initialRoute: NavState | null;
  onExitPrompt: () => void;
  onRoutePop: (nav: NavState) => boolean;
}

function hasActiveUserGesture(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
  if (!ua) return true;
  return Boolean(ua.isActive);
}

class BackNavigationManager {
  private initialized = false;
  private overlays: OverlayEntry[] = [];
  private overlaySeq = 0;
  private guardArmed = false;
  private isLoggedIn = false;
  private currentRoute: NavState | null = null;
  private currentHash: string = LOGIN_HASH;
  /** Tumpukan halaman sebelumnya (dipakai tombol Kembali Android, tidak bergantung riwayat WebView). */
  private routeStack: NavState[] = [];
  private lastExitAttemptAt = 0;
  private rearmTimer: ReturnType<typeof setTimeout> | null = null;
  private onExitPrompt: (() => void) | null = null;
  private onRoutePop: ((nav: NavState) => boolean) | null = null;
  private removeNativeBackListener: (() => void) | null = null;

  init(opts: BackNavInitOptions): () => void {
    this.onExitPrompt = opts.onExitPrompt;
    this.onRoutePop = opts.onRoutePop;
    this.isLoggedIn = opts.initialRoute !== null;
    this.currentRoute = opts.initialRoute;
    this.currentHash = opts.initialRoute ? navToHash(opts.initialRoute) : LOGIN_HASH;
    this.lastExitAttemptAt = 0;
    this.routeStack = [];

    if (!this.initialized && typeof window !== 'undefined') {
      this.initialized = true;
      const baseUrl = `${window.location.pathname}${window.location.search}`;
      try {
        window.history.replaceState({ __sloGuard: true }, '', baseUrl);
      } catch {
        /* abaikan bila environment membatasi replaceState */
      }
      this.guardArmed = false;

      window.addEventListener('click', this.handleUserGesture, true);
      window.addEventListener('touchend', this.handleUserGesture, { capture: true, passive: true });
      window.addEventListener('keydown', this.handleUserGesture, true);
      window.addEventListener('popstate', this.handlePopState);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);

      void this.attachCapacitorBack();
    }

    return () => {
      if (!this.initialized || typeof window === 'undefined') return;
      this.initialized = false;
      this.clearRearmTimer();
      window.removeEventListener('click', this.handleUserGesture, true);
      window.removeEventListener('touchend', this.handleUserGesture, true);
      window.removeEventListener('keydown', this.handleUserGesture, true);
      window.removeEventListener('popstate', this.handlePopState);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.removeNativeBackListener?.();
      this.removeNativeBackListener = null;
      this.overlays = [];
      this.guardArmed = false;
      this.lastExitAttemptAt = 0;
    };
  }

  private async attachCapacitorBack() {
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform() || !this.initialized) return;
      const { App } = await import('@capacitor/app');
      if (!this.initialized) return;
      const listener = await App.addListener('backButton', () => {
        this.handleCapacitorBack(() => {
          void App.exitApp();
        });
      });
      if (!this.initialized) {
        void listener.remove();
        return;
      }
      this.removeNativeBackListener = () => {
        void listener.remove();
      };
    } catch {
      /* berjalan di browser biasa (non-Capacitor) */
    }
  }

  /**
   * Penanganan tombol Kembali hardware di Android Capacitor APK.
   * Urutan: tutup modal/laci teratas -> mundur ke halaman sebelumnya -> (di halaman awal) tekan 2x untuk keluar.
   * Memakai tumpukan rute sendiri sehingga tidak bergantung pada history WebView.
   */
  handleCapacitorBack(exitApp: () => void) {
    // 1. Tutup overlay/modal/laci paling atas.
    if (this.overlays.length > 0) {
      this.overlays.pop()?.onClose();
      return;
    }

    // 2. Mundur ke halaman sebelumnya di dalam aplikasi.
    if (this.isLoggedIn) {
      while (this.routeStack.length > 0) {
        const target = this.routeStack.pop()!;
        if (this.restoreRoute(target)) {
          this.lastExitAttemptAt = 0;
          return;
        }
      }
      // Tumpukan kosong tapi bukan di Beranda (mis. rute dipulihkan setelah aplikasi dibuka ulang) -> ke Beranda dulu.
      if (this.currentRoute && this.currentRoute.tab !== 'overview') {
        if (this.restoreRoute({ tab: 'overview', proj: null, doc: null })) {
          this.lastExitAttemptAt = 0;
          return;
        }
      }
    }

    // 3. Halaman paling awal: tekan Kembali 2x untuk keluar.
    const inExitWindow =
      this.lastExitAttemptAt > 0 && Date.now() - this.lastExitAttemptAt <= EXIT_CONFIRM_WINDOW_MS;
    if (inExitWindow) {
      this.clearRearmTimer();
      this.lastExitAttemptAt = 0;
      exitApp();
      return;
    }
    this.lastExitAttemptAt = Date.now();
    this.clearRearmTimer();
    this.onExitPrompt?.();
    this.rearmTimer = setTimeout(() => {
      this.lastExitAttemptAt = 0;
      this.rearmTimer = null;
    }, EXIT_CONFIRM_WINDOW_MS + 100);
  }

  private restoreRoute(target: NavState): boolean {
    const changed = this.onRoutePop?.(target) ?? false;
    if (!changed) return false;
    this.currentRoute = target;
    this.currentHash = navToHash(target);
    try {
      if (typeof window !== 'undefined') {
        window.history.replaceState(this.buildCurrentState(), '', this.currentHash);
      }
    } catch {
      /* abaikan */
    }
    return true;
  }

  private clearRearmTimer() {
    if (this.rearmTimer !== null) {
      clearTimeout(this.rearmTimer);
      this.rearmTimer = null;
    }
  }

  private buildCurrentState(): RouteHistoryState | { __sloLogin: true } {
    if (this.isLoggedIn && this.currentRoute) {
      return { __sloRoute: true, ...this.currentRoute };
    }
    return { __sloLogin: true };
  }

  private armGuard() {
    this.clearRearmTimer();
    this.lastExitAttemptAt = 0;
    if (this.guardArmed || typeof window === 'undefined') return;
    try {
      window.history.pushState(this.buildCurrentState(), '', this.currentHash);
      this.guardArmed = true;
    } catch {
      /* abaikan */
    }
  }

  private handleUserGesture = (e: Event) => {
    if (this.guardArmed) return;
    // Pada sentuhan layar (Android), touchend bisa berasal dari scroll bukan ketukan;
    // hanya aktifkan guard jika browser mengonfirmasi user activation (atau event click/keydown).
    if (e.type === 'touchend' && typeof navigator !== 'undefined' && 'userActivation' in navigator && !hasActiveUserGesture()) {
      return;
    }
    this.armGuard();
  };

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'visible' && !this.guardArmed && hasActiveUserGesture()) {
      this.armGuard();
    }
  };

  /** Sinkronkan perubahan rute (dari navigasi user, login, atau logout). */
  syncRoute(nav: NavState | null, mode: 'push' | 'replace') {
    if (nav === null) {
      this.routeStack = [];
    } else if (mode === 'push' && this.currentRoute && navKey(this.currentRoute) !== navKey(nav)) {
      this.routeStack.push(this.currentRoute);
      if (this.routeStack.length > 50) this.routeStack.shift();
    }
    this.isLoggedIn = nav !== null;
    this.currentRoute = nav;
    this.currentHash = nav ? navToHash(nav) : LOGIN_HASH;
    this.lastExitAttemptAt = 0;
    if (typeof window === 'undefined') return;

    const nextState = this.buildCurrentState();
    try {
      if (mode === 'replace') {
        if (!this.guardArmed) {
          if (hasActiveUserGesture()) {
            this.armGuard();
          }
        } else {
          window.history.replaceState(nextState, '', this.currentHash);
        }
      } else {
        this.clearRearmTimer();
        window.history.pushState(nextState, '', this.currentHash);
        this.guardArmed = true;
      }
    } catch {
      /* abaikan */
    }
  }

  registerOverlay(onClose: () => void): string {
    if (!this.guardArmed) {
      this.armGuard();
    }
    const id = `ov-${++this.overlaySeq}`;
    this.overlays.push({ id, onClose });
    if (typeof window !== 'undefined') {
      try {
        const base = this.buildCurrentState();
        window.history.pushState({ ...base, __sloOverlay: id }, '', `${this.currentHash}~ov=${id}`);
      } catch {
        /* abaikan */
      }
    }
    return id;
  }

  unregisterOverlay(id: string) {
    this.overlays = this.overlays.filter((o) => o.id !== id);
  }

  private triggerExitGuard() {
    this.guardArmed = false;
    this.lastExitAttemptAt = Date.now();
    this.clearRearmTimer();
    this.onExitPrompt?.();
    this.rearmTimer = setTimeout(() => {
      this.lastExitAttemptAt = 0;
      if (!this.guardArmed && typeof document !== 'undefined' && document.visibilityState !== 'hidden') {
        this.armGuard();
      }
    }, EXIT_CONFIRM_WINDOW_MS + 100);
  }

  private handlePopState = (e: PopStateEvent) => {
    const st = e.state;

    // 1. Tutup overlay/modal/laci paling atas terlebih dahulu.
    if (this.overlays.length > 0) {
      const top = this.overlays.pop()!;
      top.onClose();
      if (isGuardHistoryState(st) || (!st && !hashToNav(window.location.hash))) {
        this.guardArmed = false;
        this.armGuard();
      }
      return;
    }

    // 2. Mencapai penjaga dasar riwayat -> minta tekan kembali sekali lagi untuk keluar.
    if (isGuardHistoryState(st)) {
      this.triggerExitGuard();
      return;
    }

    // 3. Saat belum login (LoginView): lewati sisa riwayat pra-logout hingga ke penjaga dasar.
    if (!this.isLoggedIn) {
      if (!st && !hashToNav(window.location.hash)) {
        this.triggerExitGuard();
        return;
      }
      window.history.back();
      return;
    }

    // 4. Abaikan entri login lama di bawah sesi aktif.
    if (isLoginHistoryState(st)) {
      window.history.back();
      return;
    }

    // 5. Pulihkan rute tujuan dari history.state atau fallback #hash.
    let target: NavState | null = null;
    if (isRouteHistoryState(st)) {
      target = {
        tab: st.tab,
        proj: st.proj ?? null,
        doc: st.doc ?? null,
        row: st.row ?? null,
        popupOnly: Boolean(st.popupOnly),
      };
    } else {
      const parsed = hashToNav(window.location.hash);
      if (parsed?.tab) {
        target = {
          tab: parsed.tab,
          proj: parsed.proj ?? null,
          doc: parsed.doc ?? null,
          row: parsed.row ?? null,
          popupOnly: Boolean(parsed.popupOnly),
        };
      }
    }

    if (!target) {
      this.triggerExitGuard();
      return;
    }

    this.guardArmed = true;
    const changed = this.onRoutePop?.(target) ?? false;
    if (!changed) {
      // Entri overlay usang (sudah ditutup lewat tombol UI) -> mundur satu langkah lagi.
      window.history.back();
      return;
    }

    const top = this.routeStack[this.routeStack.length - 1];
    if (top && navKey(top) === navKey(target)) this.routeStack.pop();
    this.currentRoute = target;
    this.currentHash = navToHash(target);
  };
}

export const backNav = new BackNavigationManager();

/**
 * Daftarkan modal, laci, atau sub-tampilan ke penanganan tombol Kembali (Android/browser).
 * Saat terbuka, menekan tombol Kembali akan memanggil `onClose` alih-alih keluar atau berpindah menu.
 */
export function useBackOverlay(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    if (!isOpen) return;
    const id = backNav.registerOverlay(() => onCloseRef.current());
    return () => {
      backNav.unregisterOverlay(id);
    };
  }, [isOpen]);
}
