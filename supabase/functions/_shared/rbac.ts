// Hak akses (RBAC) database proyek — port TypeScript dari google-apps-script/Code.gs
// (WRITERS, DOC_ROLES, DB_SECTION_ROLES, PROJ_*, rbacCheck_, checkProj_, checkTeamDocs_, ...).
//
// Fungsi murni tanpa dependensi, supaya bisa diuji dari Node: `npm run test:rbac-port`
// membandingkan hasilnya dengan rbacCheck_ asli di Code.gs (kasus tetap + fuzz). Bila Code.gs
// diubah, ubah juga berkas ini, lalu jalankan uji itu: keduanya harus selalu sama.
//
// Beda disengaja (hanya untuk kunci aneh seperti "constructor" / "__proto__"; hasil untuk data normal sama):
// peta proyek memakai objek tanpa prototipe, dan tabel hak dibaca lewat own() — jadi ID proyek atau nama
// bagian bernama "constructor" tidak bisa menyamarkan penghapusan proyek atau melompati pemeriksaan.
/* eslint-disable @typescript-eslint/no-explicit-any */

export type Role = 'direktur' | 'direktur_utama' | 'teknis' | 'sales' | 'pjt' | 'inspektor';

const WRITERS = ['direktur', 'direktur_utama', 'teknis', 'sales', 'pjt', 'inspektor'];
const DOC_ROLES = ['teknis', 'pjt', 'inspektor', 'direktur', 'direktur_utama'];

/** Bagian tingkat-atas database.json -> peran yang boleh mengubahnya. Bagian lain (tak terdaftar) = hanya teknis. 'proj' diatur terpisah. */
const DB_SECTION_ROLES: Record<string, string[]> = {
  seq: WRITERS,
  seq2: WRITERS,
  insp: ['teknis'],
  tools: ['teknis'],
  signatures: ['teknis'],
  suratTugas: DOC_ROLES,
  suratJalan: DOC_ROLES,
  jsa: DOC_ROLES,
  docArchives: DOC_ROLES,
  joSoRecords: ['teknis', 'sales', 'direktur', 'direktur_utama'],
  pelanggan: ['teknis', 'sales', 'direktur', 'direktur_utama'],
  suratPenawaran: ['teknis', 'sales', 'direktur', 'direktur_utama'],
  companyDocs: ['teknis', 'sales', 'pjt', 'inspektor'],
};

/** Kolom proyek yang boleh diubah semua peran penulis (penanda status alur & riwayat). */
const PROJ_COMMON = ['log', 'status', 'workflowStage'];

/** Kolom proyek tambahan per peran. Peran teknis = semua kolom (dikecualikan lebih awal di rbacCheck). */
const PROJ_FIELDS: Record<string, string[]> = {
  sales: ['no', 'perusahaan', 'kota', 'jenis', 'sub', 'kap', 'files', 'penawaran', 'po', 'transfer', 'joSoId', 'salesReadiness', 'salesMessage', 'publishedToWorkMenu'],
  pjt: ['instalasi', 'pjtName', 'team', 'pjt', 'docs', 'prepReview', 'reportReview', 'sloNotice', 'leaderMessages', 'adminForwardNote', 'publishedToWorkMenu', 'directorReview'],
  inspektor: ['instalasi', 'att', 'form', 'finds', 'bap', 'files', 'reports', 'leaderStatus', 'leaderMessages', 'signedScans', 'docTte', 'docs', 'team', 'prepReview', 'directorReview', 'reportReview'],
  direktur: ['directorReview', 'docTte', 'signedScans', 'leaderMessages', 'docs', 'flowVersion', 'publishedToWorkMenu', 'prepReview'],
  direktur_utama: ['directorReview', 'docTte', 'signedScans', 'leaderMessages', 'docs', 'flowVersion', 'publishedToWorkMenu', 'prepReview'],
};

interface SubmitGuard {
  roles: string[];
  ok: string[];
  locked: string[];
  keepComments: boolean;
  clean: string[];
}

/** Kolom review yang oleh peran tertentu hanya boleh DIKIRIM (status awal), bukan disetujui/ditandatangani. */
const PROJ_SUBMIT_ONLY: Record<string, SubmitGuard> = {
  directorReview: { roles: ['pjt', 'inspektor'], ok: ['pending'], locked: ['signed'], keepComments: true, clean: ['signedBy', 'signedAt'] },
  reportReview: { roles: ['inspektor'], ok: ['pending'], locked: ['approved'], keepComments: false, clean: ['by', 'at'] },
};

const TEAM_DOC_SECTIONS = ['suratTugas', 'suratJalan', 'jsa'];

/** Baca kunci milik sendiri saja (bukan warisan prototipe). */
function own<T>(table: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Bentuk kanonik (urutan kunci diurutkan) agar perbandingan JSON tidak terpengaruh urutan properti. */
function canon(v: any): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

/** Anggota (Leader atau anggota ins) tim proyek menurut data SERVER (bukan data kiriman klien). */
function isTeamMember(oldS: any, projectId: any, inspectorId: string): boolean {
  if (!inspectorId) return false;
  const list = Array.isArray(oldS.proj) ? oldS.proj : [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p && p.id === projectId) {
      const t = p.team;
      if (!t) return false;
      return t.lead === inspectorId || (Array.isArray(t.ins) && t.ins.indexOf(inspectorId) >= 0);
    }
  }
  return false;
}

function isTeamLead(oldS: any, projectId: any, inspectorId: string): boolean {
  if (!inspectorId) return false;
  const list = Array.isArray(oldS.proj) ? oldS.proj : [];
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].id === projectId) return !!(list[i].team && list[i].team.lead === inspectorId);
  }
  return false;
}

/** null bila sah. Perubahan Surat Tugas / Surat Jalan / JSA oleh Tenaga Teknik harus dari tim proyek terkait. */
function checkTeamDocs(oldS: any, newS: any, inspectorId: string): string | null {
  const changed = TEAM_DOC_SECTIONS.filter((k) => canon(oldS[k]) !== canon(newS[k]));
  if (!changed.length) return null;
  const oldPid = String((oldS.suratTugas && oldS.suratTugas.projectId) || '');
  const newPid = String((newS.suratTugas && newS.suratTugas.projectId) || '');
  if (!oldPid && !newPid) return 'bagian "' + changed[0] + '" (belum terhubung ke proyek)';
  // Editor dokumen bersifat tunggal: memuat proyek lain menggantikan isinya, jadi yang diperiksa proyek TUJUAN (newPid).
  if (!newPid || !isTeamMember(oldS, newPid, inspectorId)) {
    return 'bagian "' + changed[0] + '" proyek ' + (newPid || '-') + ' (hanya Leader & tim yang ditunjuk)';
  }
  return null;
}

/** true bila perubahan kolom review adalah pengiriman yang sah (lihat PROJ_SUBMIT_ONLY). */
function submitOnlyOk(guard: SubmitGuard, oldV: any, newV: any): boolean {
  if (!newV || typeof newV !== 'object') return false;
  if (guard.ok.indexOf(newV.status) < 0) return false;
  if (oldV && guard.locked.indexOf(oldV.status) >= 0) return false; // sudah ditandatangani/disetujui: terkunci
  for (let i = 0; i < guard.clean.length; i++) {
    if (newV[guard.clean[i]]) return false;
  }
  if (guard.keepComments && canon(newV.comments || []) !== canon((oldV && oldV.comments) || [])) return false;
  return true;
}

function checkProj(role: string, oldP: any, newP: any, oldS: any, inspectorId: string): string | null {
  if (!Array.isArray(oldP) || !Array.isArray(newP)) return 'bagian "proj"';
  const oldMap: Record<string, any> = Object.create(null);
  const newMap: Record<string, any> = Object.create(null);
  oldP.forEach((p: any) => { if (p && p.id) oldMap[p.id] = p; });
  newP.forEach((p: any) => { if (p && p.id) newMap[p.id] = p; });
  for (const id in oldMap) {
    if (!newMap[id]) return 'hapus proyek ' + id; // hapus proyek hanya teknis
  }
  const allowed = PROJ_COMMON.concat(own(PROJ_FIELDS, role) || []);
  for (const id in newMap) {
    if (!oldMap[id]) {
      if (role !== 'sales') return 'tambah proyek ' + id;
      continue;
    }
    const o = oldMap[id];
    const n = newMap[id];
    const seen: Record<string, number> = Object.create(null);
    const fields = Object.keys(o).concat(Object.keys(n));
    for (let j = 0; j < fields.length; j++) {
      const f = fields[j];
      if (seen[f]) continue;
      seen[f] = 1;
      // Tenaga Teknik hanya boleh mengubah tim & alat proyek bila ia Leader proyek itu (data server).
      if (f === 'team' && role === 'inspektor' && canon(o[f]) !== canon(n[f]) && !isTeamLead(oldS, id, inspectorId)) {
        return 'proyek ' + id + ' kolom "team" (hanya Leader proyek)';
      }
      // Kolom review: Leader/PJT hanya boleh mengirim (status awal), tidak boleh memalsukan persetujuan/TTD.
      const guard = own(PROJ_SUBMIT_ONLY, f);
      if (guard && guard.roles.indexOf(role) >= 0 && canon(o[f]) !== canon(n[f])) {
        if (!submitOnlyOk(guard, o[f], n[f])) {
          return 'proyek ' + id + ' kolom "' + f + '" (hanya boleh dikirim, bukan disetujui/ditandatangani)';
        }
        continue;
      }
      // Alur lama: Tenaga Teknik mengirim laporan dengan mengosongkan hasil review PJT (pjt: null).
      if (f === 'pjt' && role === 'inspektor' && (n[f] === null || n[f] === undefined)) continue;
      if (allowed.indexOf(f) >= 0) continue;
      if (canon(o[f]) !== canon(n[f])) return 'proyek ' + id + ' kolom "' + f + '"';
    }
  }
  return null;
}

/**
 * null bila perubahan sah; selain itu teks nama bagian yang dilanggar.
 * oldS = isi database di server, newS = isi kiriman klien, inspectorId = inspector_id milik akun (dari server).
 */
export function rbacCheck(role: string, oldS: any, newS: any, inspectorId: string): string | null {
  if (role === 'teknis') return null;
  const o = oldS && typeof oldS === 'object' ? oldS : {};
  const n = newS && typeof newS === 'object' ? newS : {};
  // Tenaga Teknik: Surat Tugas, Surat Jalan & JSA hanya boleh diisi Leader dan anggota tim proyek yang ditunjuk.
  if (role === 'inspektor') {
    const d = checkTeamDocs(o, n, inspectorId);
    if (d) return d;
  }
  const keys: Record<string, number> = Object.create(null);
  Object.keys(o).forEach((k) => { keys[k] = 1; });
  Object.keys(n).forEach((k) => { keys[k] = 1; });
  const names = Object.keys(keys);
  for (let i = 0; i < names.length; i++) {
    const k = names[i];
    if (k === 'role') continue; // peran milik sesi masing-masing, tidak dipakai
    if (k === 'proj') {
      const m = checkProj(role, o.proj || [], n.proj || [], o, inspectorId);
      if (m) return m;
      continue;
    }
    const allowedRoles = own(DB_SECTION_ROLES, k);
    if (allowedRoles && allowedRoles.indexOf(role) >= 0) continue;
    if (canon(o[k]) !== canon(n[k])) return 'bagian "' + k + '"';
  }
  return null;
}
