/** Konfirmasi reset / muat data contoh (tanpa window.confirm). */
export function ResetDataDialog({
  onClose,
  onLoadContoh,
  onReset,
}: {
  onClose: () => void;
  onLoadContoh: () => void | Promise<void>;
  onReset: () => void | Promise<void>;
}) {
  return (
    <div className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <h3 className="font-display text-lg font-extrabold text-slate-900">
          Reset atau Muat Data Contoh?
        </h3>
        <p className="text-sm text-slate-600">
          Reset penuh mengembalikan proyek, personel, alat uji, dokumen, pelanggan, penawaran, dan sales order ke data contoh awal. Perubahan ikut tersimpan otomatis ke server, sehingga data asli di server akan tertimpa.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => onClose()}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void onLoadContoh()}
            className="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-700 hover:bg-blue-100"
          >
            Muat contoh Pelanggan, Penawaran &amp; SO saja
          </button>
          <button
            type="button"
            onClick={() => void onReset()}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
          >
            Ya, Reset Data
          </button>
        </div>
      </div>
    </div>
  );
}
