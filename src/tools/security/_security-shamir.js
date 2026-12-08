// Shamir secret sharing over GF(256) using the audited `shamir-secret-sharing` package (Privy, Apache-2.0),
// plus a text format for shares with a set id, the threshold and typo detection.
//
// Share text:  OFASS1-<set id, 4 hex>-<threshold>-<base64url(share bytes)>-<check, 4 hex>
//   share bytes = library share of ( sha256(secret)[0..4] || secret )
//   check       = sha256("OFASS1" || set id || threshold || share bytes)[0..2]
import { split, combine } from 'shamir-secret-sharing';
import { sha256 } from '@noble/hashes/sha2.js';
import { enc, dec, concat, hex, unhex, b64url, unb64, randomBytes } from './_security-core.js';

export const MAX_SECRET = 8192;

function check(setId, k, bytes) { return hex(sha256(concat(enc.encode(`OFASS1${setId}${k}`), bytes)).subarray(0, 2)); }

/** → array of share strings */
export async function splitSecret(secretBytes, n, k) {
  if (!secretBytes.length) throw new Error('Enter the secret to split.');
  if (secretBytes.length > MAX_SECRET) throw new Error(`The secret is too long (limit ${MAX_SECRET} bytes). Split the password or key that protects the data instead.`);
  if (!(Number.isInteger(n) && Number.isInteger(k)) || k < 2 || n < k || n > 255) throw new Error('Choose 2 to 255 shares, and a threshold between 2 and the number of shares.');
  const payload = concat(sha256(secretBytes).subarray(0, 4), secretBytes);
  const shares = await split(payload, n, k);
  const setId = hex(randomBytes(2));
  return shares.map((s) => `OFASS1-${setId}-${k}-${b64url(s)}-${check(setId, k, s)}`);
}

export function parseShare(text) {
  const t = text.trim();
  const m = t.match(/^OFASS1-([0-9a-f]{4})-(\d{1,3})-([A-Za-z0-9_-]+)-([0-9a-f]{4})$/i);
  if (!m) throw new Error('This is not a share made by this tool.');
  const setId = m[1].toLowerCase(); const k = +m[2];
  const bytes = unb64(m[3]);
  if (check(setId, k, bytes) !== m[4].toLowerCase()) throw new Error('This share has a typo or is incomplete (its check code does not match).');
  return { setId, k, bytes, text: t };
}

/** shareTexts: string[] → secret bytes. Throws descriptive errors. */
export async function combineShares(shareTexts) {
  const seen = new Set(); const shares = [];
  shareTexts.map((s) => s.trim()).filter(Boolean).forEach((s, i) => {
    let p;
    try { p = parseShare(s); } catch (e) { throw new Error(`Share ${i + 1}: ${e.message}`); }
    if (seen.has(p.text)) return;
    seen.add(p.text); shares.push(p);
  });
  if (!shares.length) throw new Error('Paste the shares, one per line.');
  const { setId, k } = shares[0];
  if (shares.some((s) => s.setId !== setId || s.k !== k || s.bytes.length !== shares[0].bytes.length)) throw new Error('These shares come from different secrets and cannot be combined.');
  if (shares.length < k) throw new Error(`This secret needs ${k} shares; you entered ${shares.length}. ${k - shares.length} more needed.`);
  const payload = await combine(shares.map((s) => s.bytes));
  const secret = payload.subarray(4);
  if (hex(sha256(secret).subarray(0, 4)) !== hex(payload.subarray(0, 4))) throw new Error('The shares did not produce a valid secret. One of them may have been altered.');
  return { secret, k, used: shares.length };
}

export const textToBytes = (t) => enc.encode(t);
export function bytesToText(b) { try { return dec.decode(b); } catch { return null; } }
export { hex, unhex };
