import { useRef, type Dispatch, type SetStateAction } from 'react';
import { isDirektur } from '../../types/portal';
import {
  ALAT_PILIHAN,
  DOC_CONFIG,
  JENIS_ST,
  type AppDatabaseState,
  type JenisSTKey,
  type JsaData,
  type Project,
  type SavedDocType,
  type SuratJalanData,
  type SuratTugasData,
  type UserSession,
} from '../../types/portal';
import {
  isLeaderReadyForDocs,
  isSamePersonName,
  isoToday,
  nomorDokumenProyek,
  syncJoSoToProject,
  syncJsaWithSuratTugas,
  syncProjectToJoSo,
} from '../../utils/portalUtils';
import { ambilNomorUrut } from '../../services/nomorApi';
import type { DocTab } from '../../components/DocEditorSuite';
import { JOSO_WRITER_ROLES, type ActiveTab, type AlurRowState } from '../navConfig';

/** Aksi pada proyek: pilih pekerjaan, tunjuk leader, buka proyek, perbarui proyek, muat data proyek ke editor dokumen. */
export function useProjectHandlers({
  db,
  setDb,
  session,
  showToast,
  openDocEditor,
  setActiveTab,
  setSelectedProjectId,
  setAlurRow,
  setDocView,
  setMobileMenuOpen,
}: {
  db: AppDatabaseState;
  setDb: Dispatch<SetStateAction<AppDatabaseState>>;
  session: UserSession | null;
  showToast: (msg: string, ms?: number) => void;
  openDocEditor: (docTab: DocTab) => void;
  setActiveTab: Dispatch<SetStateAction<ActiveTab>>;
  setSelectedProjectId: Dispatch<SetStateAction<string | null>>;
  setAlurRow: Dispatch<SetStateAction<AlurRowState>>;
  setDocView: Dispatch<SetStateAction<DocTab | null>>;
  setMobileMenuOpen: Dispatch<SetStateAction<boolean>>;
}) {
  /** Mencegah klik ganda "Pilih Pekerjaan" saat nomor proyek sedang diambil dari server. */
  const pilihBusyRef = useRef(false);

  /** Daftar Pekerjaan → Pilih Pekerjaan: Admin menentukan PJT (Kusno / Fauzan), proyek dibuat bila belum ada, lalu diteruskan ke PJT. */
  const handlePilihPekerjaan = async (target: { recId?: string; projectId?: string }, pjtName: string, note: string) => {
    if (pilihBusyRef.current) return;
    // Proyek baru (nomor RFQ-yymm-NNN, yang juga jadi nomor urut Surat Tugas/JSA/Surat Jalan) mengambil nomor
    // urut dari server (atomik) — hanya bila proyeknya memang belum ada. Bila server tidak dipakai: cara lama.
    let urutServer: number | null = null;
    const recNow = target.recId ? db.joSoRecords.find((r) => r.id === target.recId) : undefined;
    const projNow = db.proj.find((p) => p.id === target.projectId || (recNow && (p.id === recNow.projectId || p.joSoId === recNow.id)));
    if (!projNow && recNow) {
      pilihBusyRef.current = true;
      try {
        const hasil = await ambilNomorUrut('proyek', 0);
        if (hasil.status === 'gagal') {
          showToast(hasil.pesan);
          return;
        }
        if (hasil.status === 'server') urutServer = hasil.urut;
      } finally {
        pilihBusyRef.current = false;
      }
    }
    let label = '';
    setDb((prev) => {
      const rec = target.recId ? prev.joSoRecords.find((r) => r.id === target.recId) : undefined;
      let proj = prev.proj.find((p) => p.id === target.projectId || (rec && (p.id === rec.projectId || p.joSoId === rec.id)));
      let nextSeq = prev.seq;
      let created = false;
      if (!proj && rec) {
        const urut = urutServer ?? prev.seq + 1;
        proj = syncJoSoToProject(rec, undefined, urut);
        nextSeq = Math.max(prev.seq, urut);
        created = true;
      }
      if (!proj) return prev;
      label = rec?.poNo || proj.no;
      const chosen: Project = {
        ...proj,
        pjtName,
        workflowStage: 'forwarded_to_pjt',
        adminForwardNote: note,
        log: [
          ...proj.log,
          [new Date().toISOString(), proj.pjtName && proj.pjtName !== pjtName && proj.workflowStage === 'forwarded_to_pjt'
            ? `Admin mengganti PJT dari ${proj.pjtName} ke ${pjtName}${note ? ` — catatan: ${note}` : ''}`
            : `Admin memilih pekerjaan & menunjuk PJT ${pjtName}${note ? ` — catatan: ${note}` : ''}; diteruskan ke PJT untuk menunjuk Leader TTK`],
        ],
      };
      return {
        ...prev,
        seq: nextSeq,
        proj: created ? [chosen, ...prev.proj] : prev.proj.map((p) => (p.id === chosen.id ? chosen : p)),
        joSoRecords: rec && JOSO_WRITER_ROLES.includes(prev.role)
          ? prev.joSoRecords.map((r) => (r.id === rec.id ? { ...r, projectId: chosen.id } : r))
          : prev.joSoRecords,
      };
    });
    showToast(`Pekerjaan ${label}: PJT ${pjtName}`);
  };

  /** Daftar Pekerjaan → PJT menunjuk Leader Tenaga Teknik (logika sama dengan panel di alur detail). */
  const handleTunjukLeader = (projectId: string, leaderId: string, memberIds: string[] = []) => {
    const p = db.proj.find((x) => x.id === projectId);
    const lead = db.insp.find((i) => i.id === leaderId);
    if (!p || !lead) return;
    const pjt = p.pjtName || session?.pjtName || session?.name || '';
    if (isSamePersonName(lead.nama, pjt)) {
      showToast('Nama PJT tidak dapat menjadi Leader pada pekerjaan yang sama. Pilih Tenaga Teknik lain.');
      return;
    }
    const members = (memberIds.length ? memberIds : p.team?.ins || []).filter(
      (id) => !isSamePersonName(db.insp.find((i) => i.id === id)?.nama, pjt)
    );
    handleUpdateProject({
      ...p,
      pjtName: pjt,
      team: { ins: Array.from(new Set([leaderId, ...members])), tools: p.team?.tools || [], lead: leaderId },
      workflowStage: p.workflowStage === 'published_work' ? 'published_work' : 'leader_assigned',
      status: ['rfq', 'offered', 'approved', 'payproof'].includes(p.status) ? 'paid' : p.status,
      log: [...p.log, [new Date().toISOString(), `PJT (${pjt}) menugaskan Leader ${lead.nama}${members.filter((id) => id !== leaderId).length ? ` & ${members.filter((id) => id !== leaderId).length} anggota tim` : ''}`]],
    });
    showToast(`${lead.nama} ditugaskan sebagai Leader — akses pembuatan Surat Tugas, JSA & Surat Jalan terbuka`);
  };

  const handleOpenProject = (projectId: string, row?: 'prep_docs' | 'director') => {
    // Langsung membuka panel langkah yang dipilih dari kolom Action (dibaca ProjectWorkflow saat tampil).
    setAlurRow(row ? { projectId, row, popupOnly: true } : null);
    setSelectedProjectId(projectId);
    setDocView(null);
    setActiveTab('proyek');
    setMobileMenuOpen(false);
  };

  /** Admin: ke menu Layanan SLO untuk input Verifikasi LIT & No. Agenda DJK. */
  const handleOpenLayananSlo = () => {
    setSelectedProjectId(null);
    setDocView(null);
    setActiveTab('layanan-slo');
    setMobileMenuOpen(false);
  };

  const handleUpdateProject = (updated: Project) => {
    setDb((prev) => {
      // Server hanya mengizinkan Admin, Sales & Direktur mengubah rekap JO/SO (lihat DB_SECTION_ROLES
      // di supabase/functions/_shared/rbac.ts). Peran lain (PJT, Tenaga Teknik) hanya memperbarui proyek, kalau tidak server menolak.
      if (!JOSO_WRITER_ROLES.includes(prev.role)) {
        return {
          ...prev,
          proj: prev.proj.map((p) => (p.id === updated.id ? updated : p)),
        };
      }
      const existingJoSo = prev.joSoRecords.find(
        (r) => r.id === updated.joSoId || r.projectId === updated.id
      );
      if (!existingJoSo) {
        // Direktur tidak berhak mengisi `joSoId` pada proyek (rbac.ts). Untuk proyek lama tanpa
        // Sales Order, cukup perbarui proyeknya; rekap JO/SO dibuat oleh Admin/Marketing.
        if (isDirektur(prev.role)) {
          return { ...prev, proj: prev.proj.map((p) => (p.id === updated.id ? updated : p)) };
        }
        const createdJoSo = syncProjectToJoSo(updated);
        const linkedProj = { ...updated, joSoId: createdJoSo.id };
        return {
          ...prev,
          proj: prev.proj.map((p) => (p.id === updated.id ? linkedProj : p)),
          joSoRecords: [createdJoSo, ...prev.joSoRecords],
        };
      }
      const syncedJoSo = syncProjectToJoSo(updated, existingJoSo);
      return {
        ...prev,
        proj: prev.proj.map((p) =>
          p.id === updated.id ? { ...updated, joSoId: syncedJoSo.id } : p
        ),
        joSoRecords: prev.joSoRecords.map((r) => (r.id === syncedJoSo.id ? syncedJoSo : r)),
      };
    });
  };

  const handleOpenProjectDocInEditor = (project: Project, docTab: DocTab) => {
    // Tenaga Teknik wajib mengirim status "Siap Uji" sebelum Surat Tugas / JSA / Surat Jalan dibuat
    if (db.role === 'inspektor' && !isLeaderReadyForDocs(project)) {
      showToast('Kirim status pekerjaan "Siap Uji" terlebih dahulu sebelum membuat Surat Tugas');
      return;
    }
    const jenisKey: JenisSTKey =
      project.jenis === 'TT'
        ? 'transmisi'
        : project.jenis === 'TM'
        ? 'distribusi'
        : 'pembangkit';

    const cfg = JENIS_ST[jenisKey];
    const teamNames = (project.team?.ins || [])
      .map((id) => db.insp.find((i) => i.id === id)?.nama || '')
      .filter(Boolean);

    const leadName =
      db.insp.find((i) => i.id === project.team?.lead)?.nama ||
      teamNames[0] ||
      DOC_CONFIG.tenagaTeknik[0];

    const kapNumMatch = project.kap.match(/(\d+(?:[.,]\d+)?)/g);
    const parsedUnit =
      kapNumMatch && kapNumMatch.length >= 2 ? kapNumMatch[0] : String(cfg.unit);
    const parsedKap =
      kapNumMatch && kapNumMatch.length >= 2
        ? kapNumMatch[1]
        : kapNumMatch?.[0] || String(cfg.kap);
    const parsedSatuan =
      cfg.satuanOpsi.find((s) => project.kap.toUpperCase().includes(s.toUpperCase())) ||
      cfg.satuan;

    const today = isoToday();
    const nowIso = new Date().toISOString();
    const nextPjt = project.pjtName || db.suratTugas.pjt;
    // Kolom 1 = Leader, kolom 2, 3, dst = anggota
    const filteredTeamNames = [
      ...(leadName && !isSamePersonName(leadName, nextPjt) ? [leadName] : []),
      ...teamNames.filter(
        (n) => !isSamePersonName(n, nextPjt) && !isSamePersonName(n, leadName)
      ),
    ];

    // Nomor ST / Surat Jalan / JSA otomatis dari nomor proyek (urut) + tanggal surat (bulan romawi/tahun).
    // Bila editor sudah memuat proyek ini dengan urut yang sama, bulan & tahun dipertahankan agar tidak bergeser.
    const nomorAuto = nomorDokumenProyek(project.no, today);
    const nomorSama =
      nomorAuto &&
      db.suratTugas.projectId === project.id &&
      db.suratTugas.nomorUrut === nomorAuto.nomorUrut;
    const nomorBaru = nomorAuto && !nomorSama ? nomorAuto : {};

    const nextSt: SuratTugasData = {
      ...db.suratTugas,
      ...nomorBaru,
      projectId: project.id,
      jenisAktif: jenisKey,
      jenisPekerjaan: cfg.jenis,
      tipe: cfg.tipeOpsi.find((t) => project.sub.toUpperCase().includes(t.toUpperCase())) || cfg.tipe,
      tipeManual: '',
      unit: parsedUnit,
      kap: parsedKap,
      satuan: parsedSatuan,
      pemilik: project.perusahaan,
      lokasi: project.kota,
      pjt: nextPjt,
      tenagaTeknik: filteredTeamNames.length
        ? filteredTeamNames
        : db.suratTugas.tenagaTeknik.filter((n) => !isSamePersonName(n, nextPjt)),
      mulai: db.suratTugas.mulai || today,
      selesai: db.suratTugas.selesai || today,
      tgl: today,
      tte: project.docTte?.suratTugas,
      updatedAt: nowIso,
    };

    const projectTools = (project.team?.tools || [])
      .map((tid) => db.tools.find((t) => t.id === tid))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));

    const nextSj: SuratJalanData =
      projectTools.length > 0
        ? {
            ...db.suratJalan,
            suratTugasId: nextSt.id,
            items: [
              { id: 'sj-auto-bag', nama: ALAT_PILIHAN[0], manualNama: '', jml: '1', unit: 'Unit', seri: '', ket: '-' },
              ...projectTools.map((t, idx) => ({
                id: `sj-auto-${idx}-${t.id}`,
                nama: ALAT_PILIHAN.includes(t.nama) ? t.nama : '__manual__',
                manualNama: ALAT_PILIHAN.includes(t.nama) ? '' : t.nama,
                jml: '1',
                unit: 'Unit',
                seri: t.sn,
                ket: 'Didalam tas Koper',
              })),
            ],
            tte: project.docTte?.suratJalan,
            updatedAt: nowIso,
          }
        : {
            ...db.suratJalan,
            tte: project.docTte?.suratJalan,
            updatedAt: nowIso,
          };

    // Nama ketua & pelaksana JSA mengikuti daftar Tenaga Teknik di Surat Tugas
    const nextJsa: JsaData = syncJsaWithSuratTugas(nextSt, {
      ...db.jsa,
      suratTugasId: nextSt.id,
      ketua: leadName,
      tte: project.docTte?.jsa,
      updatedAt: nowIso,
    });

    // Bila dokumen sudah pernah disimpan, pakai versi tersimpan (isian Leader tidak hilang saat direview / direvisi)
    const latestSnap = (t: SavedDocType) =>
      db.docArchives
        .filter((a) => a.projectId === project.id && a.docType === t && a.snapshot)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0]?.snapshot;
    const snapSt = latestSnap('surat-tugas')?.suratTugas;
    const snapSj = latestSnap('surat-jalan')?.suratJalan;
    const snapJsa = latestSnap('jsa')?.jsa;

    setDb((prev) => ({
      ...prev,
      suratTugas: snapSt
        ? { ...snapSt, tte: project.docTte?.suratTugas }
        : nextSt,
      suratJalan: snapSj
        ? { ...snapSj, tte: project.docTte?.suratJalan }
        : nextSj,
      jsa: snapJsa ? { ...snapJsa, tte: project.docTte?.jsa } : nextJsa,
    }));
    setSelectedProjectId(project.id);
    openDocEditor(docTab);
    showToast(`Data proyek ${project.no} dimuat ke editor ${docTab.replace('-', ' ').toUpperCase()}`);
  };

  /** Wizard Leader: setelah dokumen tersimpan, tim & alat proyek mengikuti isi Surat Tugas & Surat Jalan. */
  const handleWizardSave = () => {
    setDb((prev) => {
      const pid = prev.suratTugas.projectId;
      const proj = prev.proj.find((x) => x.id === pid);
      if (!proj || !proj.team) return prev;
      // Server hanya mengizinkan Leader proyek mengubah `team` (lihat rbac.ts). Anggota tim biasa
      // tetap bisa menyimpan dokumen, tetapi penyelarasan tim & alat dilewati agar penyimpanan tidak ditolak.
      if (prev.role === 'inspektor' && session?.inspectorId !== proj.team.lead) return prev;
      const names = prev.suratTugas.tenagaTeknik;
      const insIds = prev.insp
        .filter((i) => names.some((n) => isSamePersonName(n, i.nama)))
        .map((i) => i.id);
      const ins = Array.from(new Set([proj.team.lead, ...insIds]));
      const toolIds = prev.tools
        .filter((t) => t.sn && prev.suratJalan.items.some((it) => (it.seri || '').trim() === t.sn))
        .map((t) => t.id);
      const nextTeam = { ...proj.team, ins, tools: toolIds.length ? toolIds : proj.team.tools };
      return {
        ...prev,
        proj: prev.proj.map((x) => (x.id === proj.id ? { ...x, team: nextTeam } : x)),
      };
    });
  };

  return {
    handlePilihPekerjaan,
    handleTunjukLeader,
    handleOpenProject,
    handleOpenLayananSlo,
    handleUpdateProject,
    handleOpenProjectDocInEditor,
    handleWizardSave,
  };
}
