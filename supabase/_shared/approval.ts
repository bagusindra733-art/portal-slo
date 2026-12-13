// Pengaman pengesahan Penawaran & Sales Order untuk peran Marketing (`sales`).
// rbac.ts hanya memeriksa "bagian mana yang boleh diubah"; di sini diperiksa agar Marketing tidak bisa
// menandai dokumen "sudah ditandatangani" atau mengubah isi dokumen yang sudah ditandatangani.
// Aturan status harus sama dengan src/utils/salesApproval.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */

const SECTIONS = ['suratPenawaran', 'joSoRecords'] as const;

/** Kolom Sales Order yang ikut diselaraskan otomatis saat penawaran asalnya diubah (tidak tercetak sebagai nilai). */
const SO_SYNC_FIELDS = ['jenisInstalasiPenawaran', 'jenisInstalasiJo'];
const SO_SYNC_ITEM_FIELDS = [
  'penawaranItemId', 'kategori', 'jenisInstalasi', 'klasifikasiBidang', 'klasifikasiSubBidang',
  'klasifikasiJenis', 'kapasitasNilai', 'kapasitasSatuan',
];

function isApproved(section: string, r: any): boolean {
  if (r.approvalStatus) return r.approvalStatus === 'approved';
  if (section === 'suratPenawaran') return r.status === 'approved';
  return !['draft', 'submit', 'cancelled'].includes(r.status);
}

function canon(v: any): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
}

/** Isi dokumen yang ikut ditandatangani (tanpa penanda waktu dan kolom hasil sinkron). */
function signedContent(section: string, r: any): string {
  const copy: any = { ...r };
  delete copy.updatedAt;
  if (section === 'joSoRecords') {
    SO_SYNC_FIELDS.forEach((k) => delete copy[k]);
    if (Array.isArray(copy.items)) {
      copy.items = copy.items.map((it: any) => {
        const item = { ...it };
        SO_SYNC_ITEM_FIELDS.forEach((k) => delete item[k]);
        return item;
      });
    }
  }
  return canon(copy);
}

/** null bila sah; selain itu teks bagian yang dilanggar. */
export function approvalCheck(role: string, oldS: any, newS: any): string | null {
  if (role !== 'sales') return null;
  for (const section of SECTIONS) {
    const oldList: any[] = Array.isArray(oldS?.[section]) ? oldS[section] : [];
    const newList: any[] = Array.isArray(newS?.[section]) ? newS[section] : [];
    const oldById = new Map(oldList.filter((r) => r?.id).map((r) => [r.id, r]));
    for (const r of newList) {
      if (!r || !isApproved(section, r)) continue;
      const before = oldById.get(r.id);
      if (!before || !isApproved(section, before) || signedContent(section, before) !== signedContent(section, r)) {
        return `pengesahan ${section === 'suratPenawaran' ? 'penawaran' : 'Sales Order'} ${r.id ?? '-'}`;
      }
    }
  }
  return null;
}
