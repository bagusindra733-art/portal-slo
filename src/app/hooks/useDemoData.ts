import type { Dispatch, SetStateAction } from 'react';
import type { AppDatabaseState } from '../../types/portal';
import { seedDatabase } from '../../utils/portalUtils';
import { contohPelanggan, contohPenawaran, contohSalesOrder } from '../../data/contohPenjualan';

/** Reset penuh ke data contoh, atau muat contoh Pelanggan/Penawaran/Sales Order saja. */
export function useDemoData({
  db,
  setDb,
  setSelectedProjectId,
  setConfirmResetOpen,
  saveNow,
  showToast,
}: {
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  setConfirmResetOpen: Dispatch<SetStateAction<boolean>>;
  saveNow: (next: AppDatabaseState) => Promise<boolean>;
  showToast: (msg: string, ms?: number) => void;
}) {
  const handleResetDemoData = async () => {
    const next = { ...seedDatabase(), role: db.role };
    setDb(next);
    setSelectedProjectId(null);
    setConfirmResetOpen(false);
    const ok = await saveNow(next);
    showToast(
      ok
        ? 'Data portal dikembalikan ke contoh awal dan sudah tersimpan di server.'
        : 'Data direset di layar ini, tetapi GAGAL tersimpan ke server. Jangan refresh; cek status sinkron lalu ulangi.',
    );
  };

  /** Ganti hanya Pelanggan, Penawaran, dan Sales Order contoh; data lain (proyek, personel, dll.) tidak diubah. */
  const handleLoadContohPenjualan = async () => {
    const pel = contohPelanggan();
    const pnw = contohPenawaran(pel);
    const so = contohSalesOrder(pel, pnw);
    const soLama = new Set(['joso-1', 'joso-2']); // contoh lama bawaan
    const pelAsli = db.pelanggan.filter((x) => !x.id.startsWith('pel-contoh-'));
    const maxId = Math.max(0, ...pelAsli.map((x) => parseInt(x.idPelanggan, 10)).filter(Number.isFinite));
    const next: AppDatabaseState = {
      ...db,
      pelanggan: [...pelAsli, ...pel.map((x, i) => ({ ...x, idPelanggan: String(maxId + i + 1) }))],
      suratPenawaran: [...pnw, ...db.suratPenawaran.filter((x) => !x.id.startsWith('pnw-contoh-'))],
      joSoRecords: [
        ...so,
        ...db.joSoRecords.filter((x) => !x.id.startsWith('so-contoh-') && !soLama.has(x.id)),
      ],
      proj: db.proj.map((p) => (p.joSoId && soLama.has(p.joSoId) ? { ...p, joSoId: undefined } : p)),
    };
    setDb(next);
    setConfirmResetOpen(false);
    const ok = await saveNow(next);
    showToast(
      ok
        ? 'Contoh Pelanggan, Penawaran, dan Sales Order dimuat dan tersimpan di server.'
        : 'Contoh dimuat di layar ini, tetapi GAGAL tersimpan ke server. Jangan refresh; cek status sinkron lalu ulangi.',
    );
  };

  return { handleResetDemoData, handleLoadContohPenjualan };
}
