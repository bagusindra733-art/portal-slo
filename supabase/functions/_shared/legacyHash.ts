// Verifikasi password format lama dari tab "Akun" (salinan checkPassword_/hashPw_ di Code.gs).
// Hanya sintaks yang bisa dihapus tipenya, agar bisa dijalankan Deno (Edge Function) maupun Node (scripts/test_legacy_hash.mjs).

const enc = new TextEncoder();

const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', data as BufferSource));
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** SHA-256 berulang dengan salt: h = SHA256(salt:pw); ulangi (iter-1) kali h = SHA256(h || salt:pw). */
export async function hashPw(salt: string, pw: string, iter: number): Promise<string> {
  const base = enc.encode(`${salt}:${pw}`);
  let h = await sha256(base);
  for (let i = 1; i < iter; i++) h = await sha256(concat(h, base));
  return toHex(h);
}

export function safeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Format: "sha256i:<putaran>:<salt>:<hash>" | "sha256:<salt>:<hash>" (lama) | teks biasa (lama). */
export async function checkLegacyPassword(stored: string, input: string): Promise<boolean> {
  if (stored.startsWith('sha256i:')) {
    const p = stored.split(':');
    const iter = Number(p[1]);
    if (p.length !== 4 || !(iter > 0) || iter > 5000) return false;
    return safeEq(await hashPw(p[2], input, iter), p[3]);
  }
  if (stored.startsWith('sha256:')) {
    const p = stored.split(':');
    if (p.length !== 3) return false;
    return safeEq(toHex(await sha256(enc.encode(p[1] + input))), p[2]);
  }
  return stored.length > 0 && safeEq(stored, input);
}
