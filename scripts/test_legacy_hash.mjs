// Uji diferensial: verifikasi password di Edge Function (supabase/functions/_shared/legacyHash.ts) harus
// memberi hasil sama dengan checkPassword_/makeHash_ asli di Code.gs. Pakai: npm run test:legacy-hash
// (Node >= 22.18; Apps Script `Utilities` disimulasikan dengan node:crypto.)
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { checkLegacyPassword } from '../supabase/functions/_shared/legacyHash.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
const toBuf = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.map((b) => b & 0xff)));
const Utilities = {
  DigestAlgorithm: { SHA_256: 'sha256' },
  Charset: { UTF_8: 'utf8' },
  computeDigest: (_alg, v) => signed(crypto.createHash('sha256').update(toBuf(v)).digest()),
  newBlob: (s) => ({ getBytes: () => signed(Buffer.from(s, 'utf8')) }),
  getUuid: () => crypto.randomUUID(),
};
const ctx = vm.createContext({ Utilities, Logger: { log() {} } });
vm.runInContext(fs.readFileSync(path.join(here, '..', 'google-apps-script', 'Code.gs'), 'utf8'), ctx);

let fail = 0;
const expect = (name, got, want) => {
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
};

const passwords = ['abc12345', 'P@ssw0rd!', 'kata sandi panjang dengan spasi', 'ñandú-日本語-🔒', 'x'];
for (const pw of passwords) {
  const stored = ctx.makeHash_(pw); // dibuat oleh Apps Script asli (sha256i, 400 putaran)
  expect(`sha256i benar   [${pw}]`, await checkLegacyPassword(stored, pw), ctx.checkPassword_(stored, pw).ok);
  expect(`sha256i salah   [${pw}]`, await checkLegacyPassword(stored, pw + 'x'), ctx.checkPassword_(stored, pw + 'x').ok);
}
// Format lama "sha256:<salt>:<hash>"
const oldHash = `sha256:s4lt:${crypto.createHash('sha256').update('s4lt' + 'rahasia1').digest('hex')}`;
expect('sha256 lama benar', await checkLegacyPassword(oldHash, 'rahasia1'), ctx.checkPassword_(oldHash, 'rahasia1').ok);
expect('sha256 lama salah', await checkLegacyPassword(oldHash, 'rahasia2'), ctx.checkPassword_(oldHash, 'rahasia2').ok);
// Teks biasa
expect('teks biasa benar', await checkLegacyPassword('plain-pw', 'plain-pw'), ctx.checkPassword_('plain-pw', 'plain-pw').ok);
expect('teks biasa salah', await checkLegacyPassword('plain-pw', 'plain-px'), ctx.checkPassword_('plain-pw', 'plain-px').ok);
// Tepi: hash kosong / format rusak tidak boleh lolos
expect('hash kosong ditolak', await checkLegacyPassword('', ''), false);
expect('sha256i rusak ditolak', await checkLegacyPassword('sha256i:400:salt', 'x'), false);
expect('sha256i putaran liar ditolak', await checkLegacyPassword('sha256i:999999:salt:abc', 'x'), false);

console.log(fail ? `\n${fail} gagal` : '\nSemua lolos');
process.exit(fail ? 1 : 0);
