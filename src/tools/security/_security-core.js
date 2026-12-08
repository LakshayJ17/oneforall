// Pure crypto/encoding helpers (no DOM) for the Security & Privacy tools; importable from Node for tests.
export const enc = new TextEncoder();
export const dec = new TextDecoder('utf-8', { fatal: true });
const subtle = globalThis.crypto?.subtle;

export function needSubtle() {
  if (!subtle) throw new Error('This tool needs a secure page (https:// or localhost): the browser hides its cryptography on plain http pages.');
  return subtle;
}

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
export const hex = (buf) => [...new Uint8Array(buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export function unhex(s) {
  const c = s.replace(/[\s:]/g, '');
  if (c.length % 2 || /[^0-9a-f]/i.test(c)) throw new Error('Not valid hexadecimal.');
  const out = new Uint8Array(c.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(c.substr(i * 2, 2), 16);
  return out;
}
export function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s) {
  const c = s.replace(/[\s]/g, '').replace(/-/g, '+').replace(/_/g, '/');
  let bin;
  try { bin = atob(c); } catch { throw new Error('Not valid Base64.'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function concat(...arrs) {
  const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
export function pem(label, der) {
  const s = b64(new Uint8Array(der));
  return `-----BEGIN ${label}-----\n${s.match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;
}
/** All PEM blocks in a text: [{label, der:Uint8Array}] */
export function parsePem(text) {
  const out = [];
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;
  let m;
  while ((m = re.exec(text))) out.push({ label: m[1], der: unb64(m[2].replace(/^[A-Za-z-]+:.*$/gm, '')) });
  return out;
}

/* ------------------------------ Password-based AES-256-GCM ------------------------------ */

export const PBKDF2_ITERATIONS = 600000;

/** PBKDF2-HMAC-SHA256 → AES-256-GCM key. */
export async function deriveAesKey(password, salt, iterations = PBKDF2_ITERATIONS) {
  const s = needSubtle();
  const base = await s.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Small-message container ("OFAT"), used for text and steganography payloads:
//   "OFAT" | version(1)=1 | kdf(1)=1 PBKDF2-HMAC-SHA256 | iterations(u32 BE) | salt(16) | nonce(12) | AES-256-GCM(ciphertext||tag16)
//   The first 38 bytes (everything before the ciphertext) are the GCM additional data.
const MSG_MAGIC = enc.encode('OFAT');
export const MSG_HEADER = 38;

export async function encryptMessage(bytes, password, iterations = PBKDF2_ITERATIONS) {
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const head = new Uint8Array(MSG_HEADER);
  head.set(MSG_MAGIC, 0); head[4] = 1; head[5] = 1;
  new DataView(head.buffer).setUint32(6, iterations);
  head.set(salt, 10); head.set(nonce, 26);
  const key = await deriveAesKey(password, salt, iterations);
  const ct = new Uint8Array(await needSubtle().encrypt({ name: 'AES-GCM', iv: nonce, additionalData: head }, key, bytes));
  return concat(head, ct);
}

export const isMessage = (b) => b.length >= MSG_HEADER + 16 && MSG_MAGIC.every((v, i) => b[i] === v);

export async function decryptMessage(bytes, password) {
  if (!isMessage(bytes)) throw new Error('This is not an encrypted message made by this tool.');
  if (bytes[4] !== 1 || bytes[5] !== 1) throw new Error('This message was made by a newer version of the tool.');
  const head = bytes.subarray(0, MSG_HEADER);
  const iterations = new DataView(bytes.buffer, bytes.byteOffset).getUint32(6);
  if (iterations < 1000 || iterations > 50000000) throw new Error('The message header is damaged.');
  const key = await deriveAesKey(password, bytes.subarray(10, 26), iterations);
  try {
    return new Uint8Array(await needSubtle().decrypt({ name: 'AES-GCM', iv: bytes.subarray(26, 38), additionalData: head }, key, bytes.subarray(MSG_HEADER)));
  } catch {
    throw new Error('Wrong password, or the message was changed or damaged.');
  }
}

/* ------------------------------ Password helpers ------------------------------ */

const SETS = { lower: 'abcdefghijkmnopqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digit: '23456789', symbol: '!@#$%^&*-_=+?' };

/** Uniform random integer in [0, n) without modulo bias. */
export function randomInt(n) {
  const lim = Math.floor(0x100000000 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}

export function generatePassword(len = 20) {
  const all = Object.values(SETS).join('');
  for (;;) {
    let p = '';
    for (let i = 0; i < len; i++) p += all[randomInt(all.length)];
    if (Object.values(SETS).every((s) => [...p].some((c) => s.includes(c)))) return p;
  }
}

