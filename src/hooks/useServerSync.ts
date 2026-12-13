import { useEffect, useRef, useState } from 'react';
import { AppDatabaseState, Role } from '../types/portal';
import { seedDatabase } from '../utils/portalUtils';
import {
  ApiConflictError,
  ApiForbiddenError,
  ApiNotFoundError,
  ApiServerRejectedError,
  remoteDbVersion,
  remoteGetDb,
  remotePutDb,
} from '../services/accountApi';

export type SyncStatus = 'off' | 'loading' | 'saved' | 'saving' | 'error';

const SAVE_DELAY_MS = 2000;
const POLL_MS = 45000;
const FLUSH_TIMEOUT_MS = 10000;

const canWrite = (role: Role) =>
  role === 'teknis' || role === 'sales' || role === 'pjt' || role === 'inspektor' || role === 'direktur' || role === 'direktur_utama';

/** Peran tidak ikut disimpan: itu milik sesi masing-masing pengguna. */
const snapshot = (db: AppDatabaseState) => JSON.stringify({ ...db, role: null });

/**
 * Sinkron otomatis data portal ke server (Drive akun pemilik Apps Script):
 * muat saat login, simpan otomatis setelah ada perubahan, dan ambil perubahan orang lain berkala.
 */
export function useServerSync(
  loggedIn: boolean,
  db: AppDatabaseState,
  setDb: (next: AppDatabaseState) => void,
  onToast: (msg: string, ms?: number) => void
) {
  const [status, setStatus] = useState<SyncStatus>('off');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const dbRef = useRef(db);
  dbRef.current = db;
  const ready = useRef(false); // sudah selesai muat awal
  const serverAt = useRef(''); // versi server terakhir yang dipegang
  const savedJson = useRef(''); // isi terakhir yang sama dengan server
  const busy = useRef(false);
  const toastRef = useRef(onToast);
  toastRef.current = onToast;

  const apply = (remote: AppDatabaseState, at: string) => {
    const role = dbRef.current.role;
    const next = { ...seedDatabase(), ...remote, role };
    savedJson.current = snapshot(next);
    dbRef.current = next; // jangan sampai data lama terkirim sebelum layar sempat dirender ulang
    serverAt.current = at;
    setLastSyncAt(at || new Date().toISOString());
    setDb(next);
  };

  const isDirty = () =>
    ready.current && canWrite(dbRef.current.role) && snapshot(dbRef.current) !== savedJson.current;

  /** keepLocal: batalkan bila pengguna mengubah sesuatu selagi data diambil. */
  const pull = async (keepLocal = false) => {
    const { state, info } = await remoteGetDb<AppDatabaseState>();
    if (keepLocal && snapshot(dbRef.current) !== savedJson.current) return;
    apply(state, info.updatedAt);
  };

  const push = async () => {
    const current = dbRef.current;
    const json = snapshot(current);
    const info = await remotePutDb({ ...current, role: current.role }, serverAt.current);
    savedJson.current = json;
    serverAt.current = info.updatedAt;
    setLastSyncAt(info.updatedAt);
  };

  // Muat awal (dipakai saat login, dan dicoba ulang berkala bila gagal)
  const initialLoad = async (isCancelled: () => boolean = () => false) => {
    const role = dbRef.current.role;
    busy.current = true;
    setStatus('loading');
    try {
      try {
        await pull();
      } catch (err) {
        if (!(err instanceof ApiNotFoundError)) throw err;
        serverAt.current = '';
        if (canWrite(role)) await push(); // server masih kosong: isi dengan data sekarang
      }
      if (!isCancelled()) {
        ready.current = true;
        setStatus('saved');
      }
    } catch {
      if (!isCancelled()) setStatus('error');
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => {
    ready.current = false;
    if (!loggedIn) {
      setStatus('off'); // belum login
      return;
    }
    let cancelled = false;
    void initialLoad(() => cancelled);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  /** Simpan perubahan yang tertunda. quiet: percobaan ulang berkala, jangan ulang-ulang pesan penolakan. */
  const saveDirty = async (quiet = false) => {
    if (busy.current || !isDirty()) return;
    busy.current = true;
    setStatus('saving');
    try {
      await push();
      setStatus('saved');
    } catch (err) {
      if (err instanceof ApiConflictError || err instanceof ApiForbiddenError) {
        try {
          await pull();
          setStatus('saved');
          toastRef.current(
            err instanceof ApiForbiddenError
              ? 'Perubahan ditolak server (di luar hak peran Anda) — data dikembalikan dari server.'
              : 'Data diperbarui pengguna lain — versi terbaru dimuat dari server.'
          );
        } catch {
          setStatus('error');
        }
      } else {
        if (!quiet && err instanceof ApiServerRejectedError) toastRef.current(err.message, 12000);
        setStatus('error');
      }
    } finally {
      busy.current = false;
    }
  };

  // Simpan otomatis (ditunda 2 detik setelah perubahan terakhir)
  useEffect(() => {
    if (!ready.current || !canWrite(db.role)) return;
    let timer: ReturnType<typeof setTimeout>;
    const attempt = () => {
      // Sedang sibuk (muat/polling): coba lagi, jangan dibuang
      if (busy.current) timer = setTimeout(attempt, 1500);
      else void saveDirty();
    };
    timer = setTimeout(attempt, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  // Berkala (dan saat internet tersambung lagi): kirim ulang yang gagal tersimpan, atau ambil perubahan orang lain
  useEffect(() => {
    if (!loggedIn) return;
    const tick = async () => {
      if (busy.current) return;
      if (typeof document !== 'undefined' && document.hidden) return; // tab di latar belakang: hemat kuota & baterai
      if (!ready.current) {
        void initialLoad(); // muat awal sebelumnya gagal: coba lagi
        return;
      }
      if (isDirty()) {
        await saveDirty(true);
        return;
      }
      busy.current = true;
      try {
        const version = await remoteDbVersion();
        if (version !== null && version !== serverAt.current) {
          await pull(true);
        }
        setStatus((s) => (s === 'error' ? 'saved' : s));
      } catch {
        // abaikan: dicoba lagi di putaran berikutnya
      } finally {
        busy.current = false;
      }
    };
    const id = setInterval(tick, POLL_MS);
    window.addEventListener('online', tick);
    return () => {
      clearInterval(id);
      window.removeEventListener('online', tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, db.role]);

  // Peringatan browser bila tab ditutup / dimuat ulang saat masih ada perubahan yang belum tersimpan
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!isDirty()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Dipakai sebelum logout: simpan sekarang juga. false bila masih ada perubahan yang tidak tersimpan. */
  const flush = async (): Promise<boolean> => {
    const work = async () => {
      for (let i = 0; i < 20 && busy.current; i++) await new Promise((r) => setTimeout(r, 500));
      if (!isDirty()) return true;
      if (busy.current) return false;
      busy.current = true;
      setStatus('saving');
      try {
        await push();
        setStatus('saved');
        return true;
      } catch {
        setStatus('error');
        return false;
      } finally {
        busy.current = false;
      }
    };
    return Promise.race([
      work(),
      new Promise<boolean>((r) => setTimeout(() => r(false), FLUSH_TIMEOUT_MS)),
    ]);
  };

  /**
   * Simpan seketika dan sengaja menimpa versi server (dipakai reset / muat contoh).
   * Mengembalikan true hanya bila server benar-benar menerima.
   */
  const saveNow = async (next: AppDatabaseState): Promise<boolean> => {
    if (!ready.current || !canWrite(next.role)) return false;
    for (let i = 0; i < 20 && busy.current; i++) await new Promise((r) => setTimeout(r, 500));
    if (busy.current) return false;
    busy.current = true;
    setStatus('saving');
    dbRef.current = next;
    try {
      try {
        await push();
      } catch (err) {
        if (!(err instanceof ApiConflictError)) throw err;
        // Server sudah berubah: ambil nomor versi terbarunya lalu timpa (pemakai sudah mengonfirmasi).
        const version = await remoteDbVersion();
        serverAt.current = version ?? '';
        await push();
      }
      setStatus('saved');
      return true;
    } catch {
      setStatus('error');
      return false;
    } finally {
      busy.current = false;
    }
  };

  return { status, lastSyncAt, saveNow, flush };
}
