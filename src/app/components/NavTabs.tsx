import type { CSSProperties } from 'react';
import { ChevronRight, type Archive } from 'lucide-react';
import { PENJUALAN_SECTIONS, type ActiveTab, type DokumenTabId } from '../navConfig';

/** Penanda aktif pada tab ikon: satu bentuk yang bergeser ke tab terpilih (lebar tombol 44px + jarak 4px). */
function segPillStyle(idx: number): CSSProperties {
  return {
    position: 'absolute',
    left: 4,
    top: 4,
    width: 44,
    height: 40,
    borderRadius: 8,
    background: '#0f172a',
    transform: `translateX(${Math.max(idx, 0) * 48}px)`,
    opacity: idx < 0 ? 0 : 1,
    transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms',
  };
}

export type DokumenTabItem = { id: DokumenTabId; label: string; icon: typeof Archive; count?: number };

/** Tab di dalam menu Dokumen. Hanya ikon; nama muncul sebagai tooltip (title) dan label aksesibilitas. */
export function DokumenTabs({
  active,
  tabs,
  onChange,
}: {
  active: DokumenTabId;
  tabs: DokumenTabItem[];
  onChange: (id: DokumenTabId) => void;
}) {
  if (tabs.length < 2) return null;
  const idx = tabs.findIndex((t) => t.id === active);
  return (
    <div role="tablist" aria-label="Isi menu Dokumen" className="relative mb-4 inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
      <span aria-hidden="true" className="seg-pill" style={segPillStyle(idx)} />
      {tabs.map((t) => {
        const Icon = t.icon;
        const on = active === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            aria-label={t.label}
            title={t.label}
            onClick={() => onChange(t.id)}
            className={`relative z-10 w-11 h-10 rounded-lg flex items-center justify-center cursor-pointer transition-colors duration-200 ${
              on ? 'text-white' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" />
            {typeof t.count === 'number' && t.count > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-xs leading-[18px] font-bold text-center transition-colors duration-200 ${
                  on ? 'bg-yellow-400 text-slate-900' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TombolTambah({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-900/20 cursor-pointer"
    >
      <span aria-hidden="true" className="text-sm leading-none">+</span> {label}
    </button>
  );
}

const DESKRIPSI_PENJUALAN: Record<string, string> = {
  pelanggan: 'Data perusahaan dan kontak pelanggan',
  penawaran: 'Daftar dan pembuatan penawaran',
  'sales-order': 'Sales Order dari penawaran yang disetujui',
};

/** Daftar menu Penjualan (gaya sama dengan Pengaturan). Baris aktif ditandai; tombol Tambah ada di toolbar tiap daftar. */
export function PenjualanBar({
  activeTab,
  canAccess,
  onNavigate,
}: {
  activeTab: ActiveTab;
  canAccess: (tab: ActiveTab) => boolean;
  onNavigate: (tab: ActiveTab) => void;
}) {
  const sections = PENJUALAN_SECTIONS.filter((x) => canAccess(x.data));
  const current = sections.find((x) => x.data === activeTab || x.input === activeTab);
  return (
    <nav aria-label="Isi menu Penjualan" className="mb-4 max-w-2xl">
      <ul className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
        {sections.map((x) => {
          const Icon = x.icon;
          const on = current?.id === x.id;
          return (
            <li key={x.id}>
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => onNavigate(x.data)}
                className={`sentuh-kecil relative w-full flex items-center gap-3 px-4 sm:px-5 py-3 text-left cursor-pointer transition-colors duration-200 ${
                  on ? 'bg-yellow-50' : 'hover:bg-slate-50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 inset-y-2 w-1 rounded-r-full bg-yellow-400 transition-opacity duration-200 ${on ? 'opacity-100' : 'opacity-0'}`}
                />
                <span
                  className={`w-10 h-10 shrink-0 rounded-xl inline-flex items-center justify-center transition-colors duration-200 ${
                    on ? 'bg-yellow-400 text-[#0F1E3D]' : 'bg-[#0F1E3D] text-yellow-300'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{x.label}</span>
                  <span className="block mt-0.5 text-xs text-slate-500 truncate">{DESKRIPSI_PENJUALAN[x.id]}</span>
                </span>
                <ChevronRight className={`w-4 h-4 shrink-0 transition-colors ${on ? 'text-[#0F1E3D]' : 'text-slate-400'}`} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
