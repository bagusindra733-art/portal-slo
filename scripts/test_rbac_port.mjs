// Uji diferensial: port TypeScript (supabase/functions/_shared/rbac.ts) vs rbacCheck_ asli di Code.gs.
// Pakai: npm run test:rbac-port   (butuh Node >= 22.6; berkas .ts dibaca lewat --experimental-strip-types)
//
// 1) 20 kasus tetap di scripts/rbac_test.cjs dijalankan dengan KEDUA implementasi; hasilnya harus sama persis.
// 2) Fuzz berbenih tetap: ratusan ribu perubahan acak x 5 peran x beberapa inspectorId, hasil (null atau teks
//    pelanggaran) harus sama persis.
// 3) Beberapa kasus kunci-aneh (constructor / __proto__) yang sengaja diperketat di port.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const codeGs = path.join(here, '..', 'google-apps-script', 'Code.gs');
const ctx = vm.createContext({ Logger: { log() {} } });
vm.runInContext(fs.readFileSync(codeGs, 'utf8'), ctx);
const gas = ctx.rbacCheck_;
const { rbacCheck: port } = await import('../supabase/functions/_shared/rbac.ts');

let problems = 0;
const mismatches = [];
function both(role, o, n, insp) {
  const a = gas(role, o, n, insp);
  const b = port(role, o, n, insp);
  if (a !== b) {
    problems++;
    if (mismatches.length < 5) mismatches.push({ role, insp, gas: a, port: b, old: JSON.stringify(o).slice(0, 400), neu: JSON.stringify(n).slice(0, 400) });
  }
  return a;
}

/* ---------- 1) kasus tetap dari rbac_test.cjs ---------- */
globalThis.__rbacBoth = both;
const src = fs.readFileSync(path.join(here, 'rbac_test.cjs'), 'utf8').replace('const rbac = ctx.rbacCheck_;', 'const rbac = globalThis.__rbacBoth;');
let fixedExit = null;
const realLog = console.log;
let fixedLines = [];
console.log = (...a) => fixedLines.push(a.join(' '));
try {
  new Function('require', '__dirname', 'process', src)(require, here, { argv: ['node', 'x'], exit: (c) => { fixedExit = c; } });
} finally {
  console.log = realLog;
}
const fixedSummary = fixedLines[fixedLines.length - 1] || '';
console.log(`1) Kasus tetap rbac_test.cjs: ${fixedSummary.trim()} (kode keluar ${fixedExit}); beda GAS vs port: ${problems}`);

/* ---------- 2) fuzz ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(20261203);
const pick = (arr) => arr[Math.floor(R() * arr.length)];
const chance = (p) => R() < p;
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

const ROLES = ['direktur', 'direktur_utama', 'teknis', 'sales', 'pjt', 'inspektor'];
const INSP = ['', 'i1', 'i2', 'i3'];
const SECTIONS = ['seq', 'seq2', 'insp', 'tools', 'signatures', 'suratTugas', 'suratJalan', 'jsa', 'docArchives', 'joSoRecords', 'pelanggan', 'suratPenawaran', 'companyDocs', 'bagianBaru', 'role'];
const PROJ_FIELDS_ALL = ['log', 'status', 'workflowStage', 'no', 'perusahaan', 'kota', 'jenis', 'sub', 'kap', 'files', 'penawaran', 'po', 'transfer', 'joSoId', 'salesReadiness', 'salesMessage', 'publishedToWorkMenu',
  'instalasi', 'pjtName', 'team', 'pjt', 'docs', 'prepReview', 'reportReview', 'sloNotice', 'leaderMessages', 'adminForwardNote', 'directorReview',
  'att', 'form', 'finds', 'bap', 'reports', 'leaderStatus', 'signedScans', 'docTte', 'flowVersion', 'kolomBaru', 'id'];
const STATUSES = ['pending', 'signed', 'revision', 'approved', 'submitted', 'draft', undefined];

const randVal = () => pick([() => 0, () => 1 + Math.floor(R() * 5), () => 'x' + Math.floor(R() * 3), () => null, () => true, () => [], () => [1, 2], () => ({ a: Math.floor(R() * 3) }), () => ({})])();
const randComments = () => pick([() => [], () => [{ id: 'c1', text: 'ok' }], () => [{ id: 'c1', text: 'ok' }, { id: 'c2' }], () => undefined])();
const randReview = () => {
  const r = { status: pick(STATUSES) };
  if (chance(0.5)) r.comments = randComments();
  if (chance(0.25)) r.signedBy = 'Dir';
  if (chance(0.25)) r.signedAt = 't';
  if (chance(0.2)) r.by = 'x';
  if (chance(0.2)) r.at = 't';
  return r;
};
const randTeam = () => pick([
  () => ({ lead: 'i1', ins: ['i1', 'i2'], tools: [] }),
  () => ({ lead: 'i2', ins: ['i2'], tools: [] }),
  () => ({ lead: 'i3', ins: [], tools: ['t1'] }),
  () => ({ lead: 'i1', ins: ['i1', 'i2'], tools: ['t1'] }),
  () => null, () => undefined, () => ({}),
])();

function baseState() {
  const s = {
    seq: 1, seq2: 1, insp: [], tools: [], signatures: {},
    suratTugas: { projectId: 'p1' }, suratJalan: {}, jsa: {}, docArchives: [],
    joSoRecords: [], pelanggan: [], suratPenawaran: [], companyDocs: [], role: 'x',
    proj: [{
      id: 'p1', status: 'paid', log: [], docs: { issued: false, ack: false },
      team: { lead: 'i1', ins: ['i1', 'i2'], tools: [] }, pjtName: 'Kusno', workflowStage: 'leader_assigned',
      prepReview: { status: 'approved', submittedAt: 'x', submittedBy: 'Bagus' },
      directorReview: { status: 'pending', comments: [{ id: 'c1', text: 'ok' }] },
      pjt: { at: 'a', note: 'n' },
    }, {
      id: 'p2', status: 'paid', log: [], team: { lead: 'i2', ins: ['i2', 'i3'], tools: [] }, perusahaan: 'PT B',
      reportReview: { status: 'pending' },
    }],
  };
  return s;
}

function mutateProject(p) {
  const f = pick(PROJ_FIELDS_ALL);
  const k = R();
  if (f === 'directorReview' || f === 'reportReview') p[f] = chance(0.15) ? randVal() : randReview();
  else if (f === 'team') p[f] = randTeam();
  else if (f === 'log') p[f] = [...(p.log || []), ['t', 'x']];
  else if (k < 0.12) delete p[f];
  else p[f] = randVal();
}

function mutate(s) {
  const n = 1 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const k = R();
    if (k < 0.25) {
      const sec = pick(SECTIONS);
      if (chance(0.2)) delete s[sec];
      else s[sec] = randVal();
    } else if (k < 0.32) {
      s.suratTugas = { projectId: pick(['p1', 'p2', 'p9', '', undefined]) };
    } else if (k < 0.37) {
      s[pick(['suratJalan', 'jsa'])] = { x: Math.floor(R() * 4) };
    } else if (k < 0.78) {
      if (Array.isArray(s.proj) && s.proj.length) mutateProject(pick(s.proj));
    } else if (k < 0.85) {
      if (Array.isArray(s.proj)) s.proj.push(pick([{ id: 'p3', status: 'paid' }, { id: 'p4', perusahaan: 'PT C', team: { lead: 'i1' } }, { id: 'p1', status: 'dup' }, { status: 'noid' }, { id: '7' }, { id: '10' }]));
    } else if (k < 0.91) {
      if (Array.isArray(s.proj) && s.proj.length) s.proj.splice(Math.floor(R() * s.proj.length), 1);
    } else if (k < 0.93) {
      s.proj = pick([null, {}, 'x', [], undefined]);
      if (s.proj === undefined) delete s.proj;
    } else {
      // tukar urutan proyek (hasil harus tidak bergantung urutan)
      if (Array.isArray(s.proj)) s.proj.reverse();
    }
  }
}

function mutateOld(s) {
  if (chance(0.5)) s.proj[0].directorReview = pick([undefined, randReview()]);
  if (chance(0.3)) s.proj[0].team = randTeam();
  if (chance(0.2)) s.suratTugas = { projectId: pick(['p1', 'p2', '']) };
  if (chance(0.15)) s.proj[1].reportReview = pick([undefined, randReview()]);
}

const N = 150000;
const stat = {};
for (const r of ROLES) stat[r] = { ok: 0, tolak: 0 };
for (let i = 0; i < N; i++) {
  const o = baseState();
  if (chance(0.5)) mutateOld(o);
  const n = clone(o);
  mutate(n);
  const role = pick(ROLES);
  const res = both(role, o, n, pick(INSP));
  stat[role][res === null ? 'ok' : 'tolak']++;
}
console.log(`2) Fuzz ${N} kasus: beda GAS vs port = ${problems}`);
for (const r of ROLES) console.log(`   ${r.padEnd(9)} sah=${String(stat[r].ok).padStart(6)}  ditolak=${String(stat[r].tolak).padStart(6)}`);

/* ---------- 3) kunci aneh yang sengaja diperketat ---------- */
function expect(name, got, want) {
  const ok = want === 'tolak' ? typeof got === 'string' : got === null;
  if (!ok) { problems++; console.log(`   GAGAL ${name}: hasil=${JSON.stringify(got)}`); }
  else console.log(`   ok    ${name}`);
}
console.log('3) Kunci aneh (hanya port):');
{
  const o = baseState(); o.proj.push({ id: 'constructor', status: 'paid' });
  const n = clone(o); n.proj = n.proj.filter((p) => p.id !== 'constructor');
  expect('Sales menghapus proyek ber-ID "constructor"', port('sales', o, n, ''), 'tolak');
}
{
  const o = baseState(); const n = clone(o); n.constructor = { x: 1 };
  expect('Sales menambah bagian "constructor"', port('sales', o, n, ''), 'tolak');
}
{
  const o = baseState(); const n = clone(o); n.proj[0].constructor = 'x';
  expect('Sales menambah kolom proyek "constructor"', port('sales', o, n, ''), 'tolak');
}
{
  const o = baseState(); const n = clone(o); n.proj[0].log.push(['t', 'x']);
  expect('Kontrol: Sales menambah log (sah)', port('sales', o, n, ''), 'ok');
}

if (mismatches.length) {
  console.log('\nContoh perbedaan:');
  for (const m of mismatches) console.log(JSON.stringify(m, null, 1));
}
console.log(problems ? `\nGAGAL: ${problems} masalah.` : '\nLULUS: port TypeScript identik dengan rbacCheck_ di Code.gs.');
process.exit(problems || fixedExit ? 1 : 0);
