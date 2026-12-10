import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { isDirektur } from '../types/portal';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardList,
  Eye,
  FileText,
  History,
  Lock,
  PenLine,
  Users,
  Repeat,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { Istilah } from './Istilah';
import { useBackOverlay } from '../utils/backNavigation';
import { DOC_CONFIG, Inspector, JoSoRecord, Project, UserSession } from '../types/portal';
import {
  FLOW_STEPS,
  HARI_MACET,
  certStatus,
  currentFlowIndex,
  formatDateTime,
  getPelanggan,
  giliranSaya,
  hariDiLangkah,
  inspectorLocked,
  isSamePersonName,
  k3Status,
  pekerjaanSudahDipilih,
} from '../utils/portalUtils';
import { kumpulkanPekerjaan, labelInstalasiLengkap, langkahIndex, rincianPekerjaan, type RincianPekerjaan } from '../utils/overviewUtils';

export interface BarisInstalasi {
  id: string;
  jenis: string;
  kapasitas: string;
}

/** Baris Daftar Pekerjaan: satu Sales Order (+ proyek terkait bila sudah dibuat). */
export interface PekerjaanRow {
  key: string;
  no: number;
  poNo: string;
  title: string;
  pelanggan: string;
  /** Jenis instalasi pekerjaan ini, mis. "IPTL TM · PLTD" (untuk urut & cari). */
  instalasi: string;
  /** Kapasitas gabungan (untuk urut & cari). */
  kapasitas: string;
  /** Rincian pekerjaan (item Jasa SLO di Sales Order), tampil di kolom Pekerjaan & Instalasi. */
  pekerjaan: RincianPekerjaan[];
  /** Jenis instalasi + kapasitas per item (dari item Penawaran/Sales Order), satu baris per item. */
  barisInstalasi: BarisInstalasi[];
  /** Teks langkah aktif, mis. "Review Dokumen · PJT". */
  langkah: string;
  /** Pekerjaan menunggu tindakan pengguna yang sedang login. */
  giliran: boolean;
  /** Langkah alur (0..5; 6 = selesai), dipakai filter dari pipeline Overview. */
  langkahIdx: number;
  rec?: JoSoRecord;
  project?: Project;
}

export interface PilihPekerjaanTarget {
  recId?: string;
  projectId?: string;
}

/** Pekerjaan masih bisa ganti PJT selama Leader belum ditunjuk. */
export function bisaGantiPjt(p?: Project): boolean {
  return Boolean(p && pekerjaanSudahDipilih(p) && p.workflowStage === 'forwarded_to_pjt' && !p.team?.lead);
}

const btnPrimary =
  'inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-900/20 cursor-pointer';
const btnGreen =
  'inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-400 text-white text-xs font-bold shadow-sm shadow-emerald-500/30 cursor-pointer';
const btnSecondary =
  'inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer';

const btnDone =
  'inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold cursor-not-allowed';
const btnWait =
  'inline-flex items-center gap-1.5 px-3.5 h-10 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 text-xs font-bold cursor-not-allowed';

/** Tombol langkah yang sudah dikerjakan: hijau, bertanda centang, tidak bisa diklik. */
function TombolSelesai({ label, title }: { label: string; title?: string }) {
  return (
    <button type="button" disabled aria-disabled="true" title={title || 'Sudah dikerjakan'} className={btnDone}>
      <CheckCircle2 className="w-3.5 h-3.5" /> {label}
    </button>
  );
}

/** Tombol langkah yang belum gilirannya: abu-abu, bergembok, tidak bisa diklik. */
function TombolMenunggu({ label }: { label: string }) {
  return (
    <button type="button" disabled aria-disabled="true" title="Menunggu langkah sebelumnya selesai" className={btnWait}>
      <Lock className="w-3.5 h-3.5" /> {label}
    </button>
  );
}

function HariBadge({ hari }: { hari: number }) {
  const macet = hari > HARI_MACET;
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-xs font-bold ${
        macet ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      {hari === 0 ? 'Hari ini di langkah ini' : `${hari} hari di langkah ini`}
      {macet ? ' · perlu ditindaklanjuti' : ''}
    </span>
  );
}

/** PJT boleh menunjuk/mengganti Leader & tim selama dokumen belum dikirim Leader ke Direktur. */
export function bisaTunjukLeader(p: Project | undefined, pjtName: string): boolean {
  return Boolean(
    p &&
      pekerjaanSudahDipilih(p) &&
      isSamePersonName(p.pjtName, pjtName) &&
      (p.workflowStage === 'forwarded_to_pjt' || p.workflowStage === 'leader_assigned') &&
      !p.prepReview
  );
}

/** Ringkas progres instalasi SLO, mis. "2 dari 3 instalasi SLO terbit". Kosong bila belum ada instalasi. */
export function ringkasInstalasi(p?: Project): string {
  const list = p?.instalasi || [];
  if (list.length === 0) return '';
  const terbit = list.filter((i) => i.tahap === 'slo_terbit').length;
  return `${terbit} dari ${list.length} instalasi SLO terbit`;
}

/** Jumlah instalasi yang belum punya No. Agenda DJK (tugas Admin). */
export const instalasiTanpaAgenda = (p?: Project): number => (p?.instalasi || []).filter((i) => !i.noAgenda?.trim()).length;

function textLangkah(p?: Project): string {
  if (!p || !pekerjaanSudahDipilih(p)) return 'Belum dipilih Admin';
  const idx = currentFlowIndex(p);
  const base = idx >= FLOW_STEPS.length ? 'Selesai — SLO terbit' : `${FLOW_STEPS[idx].label} · ${FLOW_STEPS[idx].owner}`;
  return base;
}

type SortKey = 'no' | 'poNo' | 'pelanggan' | 'instalasi' | 'kapasitas';
const PAGE_SIZES = [10, 25, 50, 100];

const COLS: { key: SortKey; label: string }[] = [
  { key: 'no', label: 'No' },
  { key: 'poNo', label: 'No PO' },
  { key: 'pelanggan', label: 'Pelanggan' },
  { key: 'instalasi', label: 'Jenis Instalasi' },
  { key: 'kapasitas', label: 'Kapasitas' },
];

/**
 * Jenis + kapasitas per item Jasa SLO (sudah diselaraskan dengan Penawaran). Bila Sales Order tidak punya
 * item berjenis (data lama / proyek tanpa SO), jatuh ke daftar instalasi proyek dan kapasitas proyek.
 */
function barisInstalasiDari(rincian: RincianPekerjaan[], p?: Project, rec?: JoSoRecord): BarisInstalasi[] {
  const dariItem = rincian.filter((x) => x.jenis || x.kapasitas).map((x) => ({ id: x.id, jenis: x.jenisLengkap, kapasitas: x.kapasitas }));
  if (dariItem.length > 0) return dariItem;
  // Nama instalasi proyek yang bukan jenis katalog ("KODE | Nama", mis. nama PT yang diketik Admin) tidak ditampilkan sebagai jenis.
  const inst = (p?.instalasi || [])
    .filter((i) => (i.nama || '').includes('|'))
    .map((i, n) => ({ id: `inst-${n}`, jenis: labelInstalasiLengkap(i.nama || ''), kapasitas: '' }));
  if (inst.length > 0) {
    if (p?.kap && inst.length === 1) inst[0].kapasitas = p.kap;
    return inst;
  }
  // Data lama: jenis hanya ada di header Penawaran / Job Order.
  const jenisHeader = (rec?.jenisInstalasiPenawaran || rec?.jenisInstalasiJo || '').trim();
  const jenis = jenisHeader.includes('|') ? labelInstalasiLengkap(jenisHeader) : '';
  const kap = (rec?.kapasitas || p?.kap || '').trim();
  return jenis || kap ? [{ id: 'kap', jenis, kapasitas: kap }] : [];
}

interface Props {
  role: UserSession['role'];
  records: JoSoRecord[];
  projects: Project[];
  /** Proyek yang boleh dilihat peran ini (Admin/Marketing/Direktur = semua). */
  visibleProjects: Project[];
  onPilihPekerjaan: (target: PilihPekerjaanTarget, pjtName: string, note: string) => void;
  inspectors: Inspector[];
  /** ID Tenaga Teknik pengguna (untuk penanda giliran). */
  myInspectorId: string;
  /** Nama PJT yang sedang login. */
  pjtName: string;
  onTunjukLeader: (projectId: string, leaderId: string, memberIds: string[]) => void;
  /** Buka detail pekerjaan; `row` = panel langkah yang langsung dibuka (mis. 'prep_docs', 'director'). */
  onOpenProject: (projectId: string, row?: 'prep_docs' | 'director') => void;
  /** Admin: buka menu Layanan SLO untuk input Verifikasi LIT & No. Agenda DJK. */
  onLayananSlo: () => void;
}

export function DaftarPekerjaan({
  role,
  records,
  projects,
  visibleProjects,
  inspectors,
  myInspectorId,
  pjtName,
  onPilihPekerjaan,
  onTunjukLeader,
  onOpenProject,
  onLayananSlo,
}: Props) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'no', dir: 'asc' });
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [pilihRow, setPilihRow] = useState<PekerjaanRow | null>(null);
  const [gantiMode, setGantiMode] = useState(false);
  // Filter awal dari Overview (klik angka pipeline / "Lihat semua"): 'mine' atau 'langkah:N'.
  // Dibaca saat dibuka; dihapus lewat efek di bawah (initializer bisa dipanggil dua kali di StrictMode).
  const [awal] = useState(() => {
    try {
      return sessionStorage.getItem('daftar.filter') || '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem('daftar.filter');
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, []);
  const [onlyMine, setOnlyMine] = useState(awal === 'mine');
  const [langkahFilter, setLangkahFilter] = useState<number | null>(() => {
    const m = /^langkah:(\d)$/.exec(awal);
    return m ? Number(m[1]) : null;
  });
  const [leaderRow, setLeaderRow] = useState<PekerjaanRow | null>(null);
  const [historyRow, setHistoryRow] = useState<PekerjaanRow | null>(null);

  useBackOverlay(Boolean(pilihRow), () => setPilihRow(null));
  useBackOverlay(Boolean(leaderRow), () => setLeaderRow(null));
  useBackOverlay(Boolean(historyRow), () => setHistoryRow(null));

  const canPick = role === 'teknis';
  // PJT & Tenaga Teknik hanya melihat pekerjaan yang sudah diteruskan kepada mereka.
  const restricted = role === 'pjt' || role === 'inspektor';

  const rows = useMemo<PekerjaanRow[]>(() => {
    return kumpulkanPekerjaan(records, projects, visibleProjects, restricted).map((it, i) => {
      const { rec, project: p } = it;
      const rincian = rincianPekerjaan(rec);
      return {
        key: it.key,
        no: i + 1,
        poNo: rec ? rec.poNo || '-' : p?.po?.name || '-',
        title: rec ? rec.title || rec.perihal || '-' : `${p?.sub ?? ''}${p?.kap ? ` ${p.kap}` : ''}`.trim(),
        pelanggan: rec ? getPelanggan(rec).nama || '-' : p?.perusahaan || '-',
        instalasi: barisInstalasiDari(rincian, p, rec).map((b) => b.jenis).filter(Boolean).join(' · '),
        kapasitas: barisInstalasiDari(rincian, p, rec).map((b) => b.kapasitas).filter(Boolean).join(' · '),
        pekerjaan: rincian,
        barisInstalasi: barisInstalasiDari(rincian, p, rec),
        langkah: textLangkah(p),
        giliran: giliranSaya(p, role, myInspectorId, pjtName),
        langkahIdx: langkahIndex(p),
        rec,
        project: p,
      };
    });
  }, [records, projects, visibleProjects, restricted, role, myInspectorId, pjtName]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let base = onlyMine ? rows.filter((r) => r.giliran) : rows;
    if (langkahFilter !== null) base = base.filter((r) => r.langkahIdx === langkahFilter);
    const list = needle
      ? base.filter((r) => `${r.poNo} ${r.pelanggan} ${r.instalasi} ${r.kapasitas}`.toLowerCase().includes(needle))
      : base;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const va = a[sort.key];
      const vb = b[sort.key];
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb), 'id', { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [rows, q, sort, onlyMine, langkahFilter]);

  const jumlahGiliran = rows.filter((r) => r.giliran).length;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, totalPages);
  const start = (cur - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  const toggleSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
    setPage(1);
  };

  const renderKolomInstalasi = (r: PekerjaanRow, kolom: 'jenis' | 'kapasitas') => {
    const nilai = r.barisInstalasi.map((b) => ({ id: b.id, teks: b[kolom] }));
    if (nilai.every((x) => !x.teks)) return <span className="text-slate-500">—</span>;
    return (
      <ul className="space-y-1.5">
        {nilai.map((x) => (
          <li key={x.id} className="text-slate-800 whitespace-nowrap">
            {x.teks || <span className="text-slate-400">—</span>}
          </li>
        ))}
      </ul>
    );
  };

  const renderAksi = (r: PekerjaanRow) => {
    const dipilih = pekerjaanSudahDipilih(r.project);
    const idx = r.project ? currentFlowIndex(r.project) : 0;
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          {canPick && !dipilih && (
            <button
              type="button"
              onClick={() => {
                setGantiMode(false);
                setPilihRow(r);
              }}
              title="Pilih PJT sesuai bidang pekerjaan"
              className={btnPrimary}
            >
              <UserCheck className="w-3.5 h-3.5" /> Pilih PJT
            </button>
          )}
          {canPick && bisaGantiPjt(r.project) && (
            <button
              type="button"
              onClick={() => {
                setGantiMode(true);
                setPilihRow(r);
              }}
              title="Ganti PJT (bisa selama Leader belum ditunjuk)"
              className={btnSecondary}
            >
              <Repeat className="w-3.5 h-3.5" /> Ganti PJT
            </button>
          )}
          {canPick && r.project && dipilih && idx === 5 && (
            <button type="button" onClick={onLayananSlo} className={btnPrimary}>
              <ClipboardList className="w-3.5 h-3.5" /> Input Layanan SLO
            </button>
          )}
          {canPick && r.project && dipilih && idx > 5 && <TombolSelesai label="SLO terbit" />}
          {canPick && r.project && dipilih && idx < 5 && <TombolMenunggu label="Input Layanan SLO" />}
          {role === 'pjt' && r.project && isSamePersonName(r.project.pjtName, pjtName) && dipilih && (
            <>
              {r.project.team?.lead ? (
                <TombolSelesai
                  label={`Leader: ${inspectors.find((i) => i.id === r.project?.team?.lead)?.nama || '-'}`}
                  title="Leader & tim sudah ditunjuk"
                />
              ) : (
                bisaTunjukLeader(r.project, pjtName) && (
                  <button type="button" onClick={() => setLeaderRow(r)} className={btnGreen}>
                    <Users className="w-3.5 h-3.5" /> Tunjuk Leader &amp; Tim
                  </button>
                )
              )}
              {r.project.team?.lead && bisaTunjukLeader(r.project, pjtName) && (
                <button type="button" onClick={() => setLeaderRow(r)} className={btnSecondary}>
                  <Users className="w-3.5 h-3.5" /> Ganti Leader &amp; Tim
                </button>
              )}
            </>
          )}
          {role === 'inspektor' && r.project && (
            <>
              {r.giliran && (
                <button type="button" onClick={() => onOpenProject(r.project!.id, 'prep_docs')} className={btnPrimary}>
                  <FileText className="w-3.5 h-3.5" />
                  {r.project.prepReview?.status === 'revision' ? 'Revisi & Kirim Ulang' : 'Buat ST, JSA & Surat Jalan'}
                </button>
              )}
              {!r.giliran && idx === 4 && <TombolSelesai label="Terkirim ke Direktur" />}
              {!r.giliran && idx > 4 && <TombolSelesai label="Surat Tugas ditandatangani" />}
            </>
          )}
          {isDirektur(role) && r.project && (
            <>
              {r.giliran && (
                <button type="button" onClick={() => onOpenProject(r.project!.id, 'director')} className={btnPrimary}>
                  <PenLine className="w-3.5 h-3.5" /> Review & TTD
                </button>
              )}
              {!r.giliran && idx > 4 && <TombolSelesai label="Sudah ditandatangani" />}
              {!r.giliran && idx < 4 && dipilih && <TombolMenunggu label="Review & TTD" />}
            </>
          )}
          {r.project && (
            <button
              type="button"
              onClick={() => onOpenProject(r.project!.id)}
              title="Buka halaman lengkap pekerjaan: alur tiap langkah, dokumen, dan berkas"
              className={btnSecondary}
            >
              <Eye className="w-3.5 h-3.5" /> Detail
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistoryRow(r)}
            title="Lihat posisi langkah, PJT, Leader & tim, dan catatan aktivitas"
            className={btnSecondary}
          >
            <History className="w-3.5 h-3.5" /> History
          </button>
        </div>
        {dipilih ? (
          // Info PJT/Leader/lama di langkah dipindah ke History. Di baris hanya tersisa peringatan macet.
          hariDiLangkah(r.project) !== null &&
          hariDiLangkah(r.project)! > HARI_MACET && (
            <div className="mt-1.5">
              <HariBadge hari={hariDiLangkah(r.project)!} />
            </div>
          )
        ) : (
          !canPick && <p className="mt-1.5 text-xs text-slate-500">Menunggu Admin memilih pekerjaan</p>
        )}
      </>
    );
  };

  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="px-5 py-4 bg-slate-50 border-b border-slate-200/70 text-sm text-slate-700">
        Daftar Pekerjaan: semua tindakan sesuai peran Anda ada di kolom Action (tombol ungu = giliran Anda). Detail membuka halaman lengkap pekerjaan (alur, dokumen, berkas). History menampilkan posisi langkah, PJT, Leader &amp; tim, dan catatan aktivitas. Arahkan kursor ke istilah bergaris titik untuk melihat artinya.
      </div>
      <div className="p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <label className="flex items-center gap-2">
            Tampilkan
            <select
              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            data
          </label>
          <button
            type="button"
            onClick={() => {
              setOnlyMine((v) => !v);
              setPage(1);
            }}
            aria-pressed={onlyMine}
            className={`inline-flex items-center gap-2 h-8 px-3 rounded-md border text-xs font-bold cursor-pointer ${
              onlyMine ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Perlu tindakan saya
            <span className={`rounded-full px-1.5 text-xs ${onlyMine ? 'bg-white/25' : jumlahGiliran > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}>
              {jumlahGiliran}
            </span>
          </button>
          {langkahFilter !== null && (
            <button
              type="button"
              onClick={() => {
                setLangkahFilter(null);
                setPage(1);
              }}
              title="Hapus filter langkah"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 cursor-pointer"
            >
              {langkahFilter >= 6 ? 'Selesai — SLO terbit' : `Langkah ${langkahFilter + 1}: ${FLOW_STEPS[langkahFilter].owner}`}
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <label className="flex items-center gap-2">
            Cari:
            <span className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-56 rounded-md border border-slate-200 pl-8 pr-2 text-xs outline-none focus:border-blue-500"
              />
            </span>
          </label>
        </div>

        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse" style={{ minWidth: 900 }}>
            <thead>
              <tr className="bg-slate-50">
                {COLS.map((c) => {
                  const active = sort.key === c.key;
                  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={c.key}
                      onClick={() => toggleSort(c.key)}
                      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className="px-4 py-3 text-xs font-extrabold text-slate-800 border-r border-slate-200 cursor-pointer select-none whitespace-nowrap"
                    >
                      <span className="flex items-center justify-between gap-2">
                        {c.label}
                        <Icon className={`w-3 h-3 ${active ? 'text-blue-600' : 'text-slate-300'}`} />
                      </span>
                    </th>
                  );
                })}
                <th className="px-4 py-3 text-xs font-extrabold text-slate-800">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={COLS.length + 1} className="px-4 py-10 text-center text-sm text-slate-500">
                    {rows.length === 0 ? 'Belum ada pekerjaan.' : onlyMine ? 'Tidak ada pekerjaan yang menunggu tindakan Anda.' : 'Tidak ada data yang cocok.'}
                  </td>
                </tr>
              ) : (
                pageRows.map((r) => {
                  return (
                    <tr key={r.key} className="border-t border-slate-100 hover:bg-slate-50/70 text-sm text-slate-700">
                      <td className="px-4 py-4 tabular-nums w-14">{r.no}</td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {r.poNo}
                        {r.giliran && (
                          <span className="giliran-pulse mt-1 block w-fit rounded bg-blue-100 px-1.5 py-0.5 text-xs font-bold text-blue-700">
                            Giliran Anda
                          </span>
                        )}
                        {!r.rec && r.project && (
                          <span className="mt-1 block text-xs text-amber-700">Belum ada Sales Order · Ref {r.project.no}</span>
                        )}
                      </td>
                      <td className="px-4 py-4">{r.pelanggan}</td>
                      <td className="px-4 py-4">{renderKolomInstalasi(r, 'jenis')}</td>
                      <td className="px-4 py-4">{renderKolomInstalasi(r, 'kapasitas')}</td>
                      <td className="px-4 py-4">
                        {renderAksi(r)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Tampilan ponsel: satu kartu per pekerjaan */}
        <div className="md:hidden space-y-3">
          {pageRows.length === 0 ? (
            <p className="rounded-xl border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              {rows.length === 0 ? 'Belum ada pekerjaan.' : onlyMine ? 'Tidak ada pekerjaan yang menunggu tindakan Anda.' : 'Tidak ada data yang cocok.'}
            </p>
          ) : (
            pageRows.map((r) => (
              <article
                key={r.key}
                className={`rounded-xl border p-4 space-y-3 ${r.giliran ? 'border-blue-300 bg-slate-50' : 'border-slate-200 bg-white'}`}
              >
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    #{r.no} · {r.poNo}
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-slate-900">{r.pelanggan}</h3>
                  {r.giliran && (
                    <span className="giliran-pulse mt-1 inline-block rounded bg-blue-100 px-1.5 py-0.5 text-xs font-bold text-blue-700">Giliran Anda</span>
                  )}
                  {!r.rec && r.project && (
                    <p className="mt-1 text-xs text-amber-700">Belum ada Sales Order · Ref {r.project.no}</p>
                  )}
                </div>
                {/* Satu blok per instalasi: jenis di atas, kapasitas di bawah. Teks boleh turun baris
                    supaya jenis instalasi yang panjang tidak meluber ke kolom lain di layar sempit. */}
                <ul className="divide-y divide-slate-200/70 rounded-lg bg-slate-50 border border-slate-100 text-sm">
                  {r.barisInstalasi.every((b) => !b.jenis && !b.kapasitas) ? (
                    <li className="px-3 py-2 text-slate-500">—</li>
                  ) : (
                    r.barisInstalasi.map((b) => (
                      <li key={b.id} className="px-3 py-2.5">
                        <span className="block text-xs font-semibold text-slate-500">Jenis Instalasi</span>
                        <span className="block text-slate-800 break-words">{b.jenis || '—'}</span>
                        <span className="mt-1.5 block text-xs font-semibold text-slate-500">Kapasitas</span>
                        <span className="block text-slate-800 break-words">{b.kapasitas || '—'}</span>
                      </li>
                    ))
                  )}
                </ul>
                {renderAksi(r)}
              </article>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <span>
            {filtered.length === 0
              ? 'Menampilkan 0 data'
              : `Menampilkan ${start + 1}–${start + pageRows.length} dari ${filtered.length} data`}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={cur <= 1}
              onClick={() => setPage(cur - 1)}
              aria-label="Halaman sebelumnya"
              className="w-8 h-8 rounded-md border border-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 h-8 rounded-md bg-blue-500 text-white font-bold flex items-center">{cur}</span>
            <button
              type="button"
              disabled={cur >= totalPages}
              onClick={() => setPage(cur + 1)}
              aria-label="Halaman berikutnya"
              className="w-8 h-8 rounded-md border border-slate-200 flex items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {pilihRow && (
        <PilihPjtModal
          row={pilihRow}
          ganti={gantiMode}
          onClose={() => setPilihRow(null)}
          onConfirm={(pjt, note) => {
            onPilihPekerjaan({ recId: pilihRow.rec?.id, projectId: pilihRow.project?.id }, pjt, note);
            setPilihRow(null);
          }}
        />
      )}

      {leaderRow?.project && (
        <TunjukLeaderModal
          row={leaderRow}
          inspectors={inspectors.filter((i) => !isSamePersonName(i.nama, leaderRow.project?.pjtName))}
          onClose={() => setLeaderRow(null)}
          onConfirm={(id, members) => {
            onTunjukLeader(leaderRow.project!.id, id, members);
            setLeaderRow(null);
          }}
        />
      )}

      {historyRow && (
        <HistoryModal
          // Ambil data terbaru dari state (proyek bisa berubah saat modal terbuka)
          row={{
            ...historyRow,
            project:
              projects.find((p) => p.id === historyRow.project?.id || (historyRow.rec && p.joSoId === historyRow.rec.id)) ??
              historyRow.project,
          }}
          inspectors={inspectors}
          onClose={() => setHistoryRow(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: Pilih Penanggung Jawab Teknik                                 */
/* ------------------------------------------------------------------ */

function ModalShell({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-display text-lg font-extrabold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

function PilihPjtModal({
  row,
  ganti,
  onClose,
  onConfirm,
}: {
  row: PekerjaanRow;
  ganti: boolean;
  onClose: () => void;
  onConfirm: (pjt: string, note: string) => void;
}) {
  const [pjt, setPjt] = useState('');
  const [note, setNote] = useState(ganti ? row.project?.adminForwardNote || '' : '');
  const lama = ganti ? row.project?.pjtName : undefined;

  return (
    <ModalShell title={ganti ? 'Ganti Penanggung Jawab Teknik' : 'Pilih Penanggung Jawab Teknik'} subtitle={`${row.poNo} · ${row.title} · ${row.pelanggan}`} onClose={onClose}>
      <div className="space-y-4">
        {lama && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            PJT saat ini: <b>{lama}</b>. Pekerjaan akan berpindah ke PJT yang baru.
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-slate-700 mb-1">Penanggung Jawab Teknik (PJT)</legend>
          {DOC_CONFIG.pjt.filter((name) => name !== lama).map((name) => (
            <label
              key={name}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm cursor-pointer ${
                pjt === name ? 'border-blue-500 bg-blue-50 text-blue-800 font-semibold' : 'border-slate-200 hover:bg-slate-50 text-slate-700'
              }`}
            >
              <input type="radio" name="pjt" value={name} checked={pjt === name} onChange={() => setPjt(name)} className="accent-blue-600" />
              {name}
            </label>
          ))}
        </fieldset>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Catatan untuk PJT (opsional)</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Mohon PJT menunjuk Leader Tenaga Teknik"
            className="w-full h-10 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <p className="text-xs text-slate-500">
          {ganti
            ? 'PJT hanya bisa diganti selama Leader belum ditunjuk. Setelah Leader ditunjuk, PJT dikunci.'
            : 'Setelah dipilih, pekerjaan diteruskan ke PJT untuk menunjuk Leader & tim Tenaga Teknik.'}
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 h-10 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            disabled={!pjt}
            onClick={() => onConfirm(pjt, note.trim())}
            className="px-4 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {ganti ? 'Ganti PJT' : 'Pilih & Teruskan'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

function TunjukLeaderModal({
  row,
  inspectors,
  onClose,
  onConfirm,
}: {
  row: PekerjaanRow;
  inspectors: Inspector[];
  onClose: () => void;
  onConfirm: (leaderId: string, memberIds: string[]) => void;
}) {
  const [pick, setPick] = useState(row.project?.team?.lead || '');
  const [members, setMembers] = useState<string[]>((row.project?.team?.ins || []).filter((id) => id !== row.project?.team?.lead));
  const toggleMember = (id: string) => setMembers((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  return (
    <ModalShell title="Tunjuk Leader & Tim Tenaga Teknik" subtitle={`${row.poNo} · ${row.title} · ${row.pelanggan}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          Pilih satu Leader (bulatan), lalu centang anggota tim (kotak). Nama PJT otomatis tidak bisa dipilih. Personel dengan sertifikat/K3 kedaluwarsa tidak dapat dipilih.
        </p>
        <div className="space-y-2">
          {inspectors.map((ins) => {
            const lock = inspectorLocked(ins);
            const a = certStatus(ins.serkom);
            const b = k3Status(ins);
            return (
              <div
                key={ins.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                  lock
                    ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                    : pick === ins.id
                    ? 'border-emerald-400 bg-emerald-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <label className={`flex items-center gap-3 ${lock ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                  <input type="radio" name="leader" disabled={lock} checked={pick === ins.id} onChange={() => setPick(ins.id)} className="accent-emerald-600" />
                  <span>
                    <span className="block font-semibold text-slate-800">{ins.nama}</span>
                    <span className="block font-mono text-xs text-slate-500">{ins.noReg}</span>
                  </span>
                </label>
                <span className="flex items-center gap-3">
                  <span className="text-xs font-semibold text-slate-600 text-right">
                    SKTTK: {a.t}
                    <br />K3: {b ? b.t : 'Tidak ada'}
                  </span>
                  <label className={`flex items-center gap-1 text-xs font-semibold ${lock || pick === ins.id ? 'opacity-40' : 'cursor-pointer text-slate-700'}`}>
                    <input
                      type="checkbox"
                      disabled={lock || pick === ins.id}
                      checked={pick === ins.id || members.includes(ins.id)}
                      onChange={() => toggleMember(ins.id)}
                      className="accent-emerald-600"
                    />
                    Anggota
                  </label>
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 h-10 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Batal
          </button>
          <button
            type="button"
            disabled={!pick}
            onClick={() => onConfirm(pick, members.filter((id) => id !== pick))}
            className="px-4 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Tugaskan Leader & Tim
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ------------------------------------------------------------------ */
/* Modal: History proses pekerjaan                                      */
/* ------------------------------------------------------------------ */

function HistoryModal({
  row,
  inspectors,
  onClose,
}: {
  row: PekerjaanRow;
  inspectors: Inspector[];
  onClose: () => void;
}) {
  const p = row.project;
  const leadId = p?.team?.lead;
  const leaderNama = leadId ? inspectors.find((i) => i.id === leadId)?.nama || '-' : '';
  const jumlahAnggota = p?.team ? p.team.ins.filter((id) => id !== leadId).length : 0;
  const idx = p ? currentFlowIndex(p) : 0;
  const selesai = idx >= FLOW_STEPS.length;
  const logs = p ? [...p.log].reverse() : [];

  return (
    <ModalShell title="History Pekerjaan" subtitle={`${row.poNo} · ${row.title} · ${row.pelanggan}`} onClose={onClose}>
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700">
          {!p ? (
            <>Pekerjaan belum dipilih. Admin perlu menekan <b>Pilih PJT</b>.</>
          ) : selesai ? (
            <b className="text-emerald-700">Pekerjaan selesai — SLO sudah terbit.</b>
          ) : (
            <>
              Posisi saat ini: <b className="text-blue-700">{FLOW_STEPS[idx].label}</b> (oleh {FLOW_STEPS[idx].owner}) · Langkah{' '}
              {idx + 1} dari {FLOW_STEPS.length}
              {p.pjtName && (
                <>
                  {' '}· PJT: <b>{p.pjtName}</b>
                </>
              )}
            </>
          )}
        </div>

        {p?.pjtName && (
          <dl className="rounded-xl border border-slate-200 px-4 py-3 text-xs space-y-1.5">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-500">
                <Istilah k="PJT" />
              </dt>
              <dd className="font-bold text-slate-800">
                {p.pjtName}
                {!bisaGantiPjt(p) && leadId && (
                  <span className="ml-2 font-normal text-slate-500">· dikunci (Leader sudah ditunjuk)</span>
                )}
              </dd>
            </div>
            {leadId && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-slate-500">Leader</dt>
                <dd className="font-bold text-slate-800">
                  {leaderNama}
                  {jumlahAnggota > 0 && <span className="ml-2 font-normal text-slate-500">· +{jumlahAnggota} anggota</span>}
                </dd>
              </div>
            )}
          </dl>
        )}

        {hariDiLangkah(p) !== null && (
          <div>
            <HariBadge hari={hariDiLangkah(p)!} />
          </div>
        )}

        <ol className="space-y-0">
          {FLOW_STEPS.map((s, i) => {
            const done = p ? i < idx : false;
            const active = p ? i === idx && !selesai : i === 0;
            return (
              <li key={s.key} className="flex gap-3">
                <div className="flex flex-col items-center">
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className={`w-5 h-5 shrink-0 ${active ? 'text-blue-500 fill-blue-100' : 'text-slate-300'}`} />
                  )}
                  {i < FLOW_STEPS.length - 1 && <span className={`w-px flex-1 min-h-4 ${done ? 'bg-emerald-300' : 'bg-slate-200'}`} />}
                </div>
                <div className="pb-3 -mt-0.5">
                  <p className={`text-sm ${active ? 'font-bold text-blue-800' : done ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                    {s.label}
                    {active && <span className="ml-2 text-xs font-bold bg-blue-100 text-blue-700 rounded px-1.5 py-0.5">Sedang berjalan</span>}
                  </p>
                  <p className="text-xs text-slate-500">{s.owner}</p>
                </div>
              </li>
            );
          })}
        </ol>

        {logs.length > 0 && (
          <div>
            <h4 className="text-xs font-extrabold text-slate-700 mb-2">Catatan Aktivitas</h4>
            <ul className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {logs.map(([at, msg], i) => (
                <li key={`${at}-${i}`} className="text-xs text-slate-700 border-l-2 border-blue-200 pl-3">
                  <span className="block text-xs text-slate-500">{formatDateTime(at)}</span>
                  {msg}
                </li>
              ))}
            </ul>
          </div>
        )}

      </div>
    </ModalShell>
  );
}

export default DaftarPekerjaan;
