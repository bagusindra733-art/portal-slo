import type { ReactNode } from 'react';
import { ArrowUpRight, type Archive } from 'lucide-react';
import { PENJUALAN_SECTIONS, type ActiveTab, type DokumenTabId } from '../navConfig';

/**
 * Kartu menu besar (ikon + judul + keterangan), gaya sama dengan kartu ringkasan di Overview.
 * Kartu aktif berlatar biru tua dengan ikon kuning; kartu lain putih dan terangkat saat disentuh/disorot.
 * `vertikal`: ikon di atas teks pada semua lebar layar (dipakai grid 2 kolom di HP). Bila tidak, ikon di kiri
 * teks di HP dan di atas teks mulai layar `sm`.
 */
function KartuMenu({
  icon: Icon,
  judul,
  keterangan,
  aktif,
  badge,
  vertikal = false,
  role,
  ariaLabel,
  title,
  onClick,
}: {
  icon: typeof Archive;
  judul: string;
  keterangan: string;
  aktif: boolean;
  badge?: ReactNode;
  vertikal?: boolean;
  role?: 'tab';
  ariaLabel?: string;
  title?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-selected={role === 'tab' ? aktif : undefined}
      aria-current={role !== 'tab' && aktif ? 'page' : undefined}
      aria-label={ariaLabel}
      title={title}
      onClick={onClick}
      className={`sentuh-kecil group relative flex w-full min-h-[84px] gap-3 rounded-2xl px-4 py-3.5 text-left cursor-pointer ring-1 transition duration-200 motion-reduce:transition-none ${
        vertikal ? 'flex-col items-start' : 'items-center sm:flex-col sm:items-start sm:gap-3'
      } ${
        aktif
          ? 'bg-gradient-to-br from-[#0F1E3D] to-[#1c3a73] text-white ring-yellow-300/70 shadow-lg shadow-blue-950/20'
          : 'bg-white text-slate-900 ring-slate-200 shadow-xs hover:-translate-y-0.5 hover:shadow-md hover:ring-yellow-300 active:translate-y-0 motion-reduce:hover:translate-y-0'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 ${
          aktif ? 'bg-yellow-400 text-[#0F1E3D]' : 'bg-[#0F1E3D] text-yellow-300 group-hover:bg-[#16295a]'
        }`}
      >
        <Icon className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1 sm:w-full">
        <span className="block text-base font-bold leading-snug break-words">{judul}</span>
        <span className={`mt-0.5 block text-sm leading-snug ${aktif ? 'text-blue-100' : 'text-slate-500'}`}>{keterangan}</span>
      </span>
      {badge !== undefined && badge !== null && (
        <span
          className={`absolute right-3 top-3 min-w-[26px] rounded-full px-2 py-0.5 text-center text-xs font-bold tabular-nums ${
            aktif ? 'bg-yellow-400 text-slate-900' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {badge}
        </span>
      )}
      <ArrowUpRight
        aria-hidden="true"
        className={`absolute right-3 bottom-3 hidden h-4 w-4 transition-opacity sm:block ${
          badge !== undefined && badge !== null ? 'opacity-0' : aktif ? 'opacity-70' : 'opacity-0 group-hover:opacity-60'
        }`}
      />
    </button>
  );
}

export type DokumenTabItem = {
  id: DokumenTabId;
  label: string;
  icon: typeof Archive;
  count?: number;
  /** Judul pendek di kartu (label penuh tetap dipakai sebagai tooltip & label aksesibilitas). */
  short?: string;
  /** Keterangan singkat di bawah judul kartu. */
  desc?: string;
};

/** Menu di dalam Dokumen: kartu besar dengan ikon, nama, dan keterangan (2 kolom di HP, 4 kolom di layar lebar). */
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
  const kolom = tabs.length >= 4 ? 'lg:grid-cols-4' : tabs.length === 3 ? 'lg:grid-cols-3' : '';
  return (
    <div role="tablist" aria-label="Isi menu Dokumen" className={`mb-5 grid grid-cols-2 gap-3 ${kolom}`}>
      {tabs.map((t) => (
        <KartuMenu
          key={t.id}
          role="tab"
          vertikal
          icon={t.icon}
          judul={t.short ?? t.label}
          keterangan={t.desc ?? ''}
          aktif={active === t.id}
          badge={typeof t.count === 'number' && t.count > 0 ? t.count : undefined}
          ariaLabel={t.label}
          title={t.label}
          onClick={() => onChange(t.id)}
        />
      ))}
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

/** Menu Penjualan: kartu besar (1 kolom di HP, 3 kolom mulai layar sedang). Tombol Tambah ada di toolbar tiap daftar. */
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
  const kolom = sections.length >= 3 ? 'sm:grid-cols-3' : sections.length === 2 ? 'sm:grid-cols-2' : '';
  return (
    <nav aria-label="Isi menu Penjualan" className="mb-5">
      <div className={`grid grid-cols-1 gap-3 ${kolom}`}>
        {sections.map((x) => (
          <KartuMenu
            key={x.id}
            icon={x.icon}
            judul={x.label}
            keterangan={DESKRIPSI_PENJUALAN[x.id]}
            aktif={current?.id === x.id}
            onClick={() => onNavigate(x.data)}
          />
        ))}
      </div>
    </nav>
  );
}
