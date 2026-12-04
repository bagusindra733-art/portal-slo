import { BellRing, FileSpreadsheet, Printer } from 'lucide-react';
import type { Role } from '../../types/portal';
import type { SyncStatus } from '../../hooks/useServerSync';
import { TAB_ACCESS, type ActiveTab } from '../navConfig';

export function AppHeader({
  currentTabInfo,
  activeTab,
  role,
  alerts,
  syncStatus,
  syncLabel,
  printingGlobal,
  onOpenPanduan,
  onNavigate,
  onPrint,
}: {
  currentTabInfo: { title: string; subtitle: string };
  activeTab: ActiveTab;
  role: Role;
  alerts: unknown[];
  syncStatus: SyncStatus;
  syncLabel: string;
  printingGlobal: boolean;
  onOpenPanduan: () => void;
  onNavigate: (tab: string) => void;
  onPrint: () => void;
}) {
  return (
    <header className="no-print bg-white border-b border-slate-200/80 lg:rounded-tl-[28px] px-5 md:px-7 py-4 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="font-display text-lg md:text-xl font-extrabold text-slate-900 tracking-tight">
          {currentTabInfo.title}
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          {currentTabInfo.subtitle}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Panduan singkat: dibuka sebagai dialog */}
        <button
          type="button"
          onClick={() => onOpenPanduan()}
          title="Panduan singkat"
          aria-label="Buka panduan singkat"
          className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer font-bold text-sm"
        >
          ?
        </button>

        {/* Peringatan masa berlaku: lonceng dengan jumlah peringatan */}
        {TAB_ACCESS[role].includes('peringatan') && (
          <button
            type="button"
            onClick={() => onNavigate('peringatan')}
            title={alerts.length > 0 ? `Peringatan masa berlaku (${alerts.length})` : 'Peringatan masa berlaku'}
            aria-label={`Peringatan masa berlaku${alerts.length > 0 ? `, ${alerts.length} peringatan` : ''}`}
            className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer ${
              activeTab === 'peringatan'
                ? 'bg-amber-50 border-amber-300 text-amber-700'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <BellRing key={alerts.length} className={`w-4 h-4 ${alerts.length > 0 ? 'bell-ring' : ''}`} />
            {alerts.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-xs leading-[18px] font-bold text-center">
                {alerts.length}
              </span>
            )}
          </button>
        )}

        {/* Status simpan otomatis ke server */}
        <span
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border ${
            syncStatus === 'saved'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : syncStatus === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span className="hidden sm:inline">{syncLabel}</span>
        </span>

        {/* Aksi halaman: cetak / simpan PDF */}
        <button
          type="button"
          disabled={printingGlobal}
          onClick={onPrint}
          title="Cetak / Simpan PDF"
          className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-900/20 hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
        >
          <Printer className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
