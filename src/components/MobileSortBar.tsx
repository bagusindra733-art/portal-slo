import { ArrowDown, ArrowUp } from 'lucide-react';

/**
 * Pengurut untuk daftar berbentuk kartu di HP. Di layar lebar, pengurutan dilakukan
 * lewat judul kolom tabel; di HP judul kolom tidak ada, jadi pengganti ini dipakai.
 */
export function MobileSortBar({
  cols,
  sortKey,
  dir,
  onToggle,
}: {
  cols: { key: string; label: string }[];
  sortKey: string;
  dir: 'asc' | 'desc';
  /** Dipanggil dengan kolom yang sama = balik arah; kolom lain = urut naik. */
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <label className="flex-1 min-w-0 flex items-center gap-2 text-xs text-slate-600">
        <span className="shrink-0">Urutkan</span>
        <select
          value={sortKey}
          onChange={(e) => onToggle(e.target.value)}
          className="flex-1 min-w-0 h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800"
        >
          {cols.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => onToggle(sortKey)}
        aria-label={dir === 'asc' ? 'Urutan naik, ketuk untuk menurun' : 'Urutan turun, ketuk untuk menaik'}
        className="w-9 h-9 shrink-0 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center cursor-pointer"
      >
        {dir === 'asc' ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
      </button>
    </div>
  );
}
