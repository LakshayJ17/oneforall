// LSB steganography over RGBA pixel data (pure functions; PNG I/O lives in steganography.js).
//
// Layout: bits are written MSB-first into the lowest `bpc` bits (1 or 2) of the R, G and B bytes of every fully opaque
// pixel, in row order. Stream = "OFS1" | flags(1: bit0 encrypted, bit1 file) | length(u32 BE) | payload.
// Payload: text → UTF-8; file → u16 name length | name (UTF-8) | bytes. If encrypted, that payload is wrapped in the
// password container from _security-core.js (AES-256-GCM, PBKDF2-HMAC-SHA256).
import { enc, dec, concat, encryptMessage, decryptMessage } from './_security-core.js';

const MAGIC = enc.encode('OFS1');
export const STEGO_HEADER = 9;

export function usableChannels(rgba) {
  let n = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] === 255) n++;
  return n * 3;
}
/** Max payload bytes for an image at the given bits-per-channel. */
export const capacity = (rgba, bpc = 1) => Math.max(0, Math.floor((usableChannels(rgba) * bpc) / 8) - STEGO_HEADER);

export async function buildPayload({ text, file, password }) {
  let body; let flags = 0;
  if (file) {
    let name = enc.encode(file.name); if (name.length > 65535) name = name.subarray(0, 65535);
    const head = new Uint8Array(2); new DataView(head.buffer).setUint16(0, name.length);
    body = concat(head, name, file.bytes); flags |= 2;
  } else body = enc.encode(text);
  if (password) { body = await encryptMessage(body, password); flags |= 1; }
  return { body, flags };
}

/** Writes the stream into a copy of rgba. Throws if it does not fit. */
export function embed(rgba, body, flags, bpc = 1) {
  if (body.length > capacity(rgba, bpc)) throw new Error('The message is too large for this image.');
  const head = new Uint8Array(STEGO_HEADER);
  head.set(MAGIC, 0); head[4] = flags; new DataView(head.buffer).setUint32(5, body.length);
  const stream = concat(head, body);
  const out = new Uint8ClampedArray(rgba);
  const mask = bpc === 2 ? 0xfc : 0xfe;
  const totalBits = stream.length * 8;
  let bit = 0;
  for (let i = 0; i < out.length && bit < totalBits; i += 4) {
    if (out[i + 3] !== 255) continue;
    for (let c = 0; c < 3 && bit < totalBits; c++) {
      let v = 0;
      for (let k = 0; k < bpc; k++) { v = (v << 1) | (bit < totalBits ? (stream[bit >> 3] >> (7 - (bit & 7))) & 1 : 0); bit++; }
      out[i + c] = (out[i + c] & mask) | v;
    }
  }
  return out;
}

function reader(rgba, bpc) {
  let i = 0; let c = 0; let k = 0;
  const nextBit = () => {
    for (;;) {
      if (i >= rgba.length) return -1;
      if (rgba[i + 3] !== 255) { i += 4; c = 0; k = 0; continue; }
      const b = (rgba[i + c] >> (bpc - 1 - k)) & 1;
      if (++k === bpc) { k = 0; if (++c === 3) { c = 0; i += 4; } }
      return b;
    }
  };
  return (n) => {
    const out = new Uint8Array(n);
    for (let j = 0; j < n * 8; j++) { const b = nextBit(); if (b < 0) return null; out[j >> 3] |= b << (7 - (j & 7)); }
    return out;
  };
}

/** Returns { flags, body } or null when the image carries no message. */
export function extract(rgba) {
  for (const bpc of [1, 2]) {
    const read = reader(rgba, bpc);
    const head = read(STEGO_HEADER);
    if (!head || !MAGIC.every((v, i) => head[i] === v)) continue;
    const len = new DataView(head.buffer).getUint32(5);
    if (len > capacity(rgba, bpc)) continue;
    const body = read(len);
    if (!body) continue;
    return { flags: head[4], body, bpc };
  }
  return null;
}

/** Decode an extracted payload → { text } or { file: { name, bytes } }. */
export async function openPayload({ flags, body }, password) {
  let b = body;
  if (flags & 1) {
    if (!password) { const e = new Error('This message is protected with a password.'); e.needPassword = true; throw e; }
    b = await decryptMessage(b, password);
  }
  if (flags & 2) {
    const n = new DataView(b.buffer, b.byteOffset).getUint16(0);
    let name = 'hidden-file';
    try { name = dec.decode(b.subarray(2, 2 + n)).replace(/[\\/\0]/g, '_') || name; } catch { /* keep */ }
    return { file: { name, bytes: b.subarray(2 + n) } };
  }
  try { return { text: dec.decode(b) }; } catch { throw new Error('The hidden data is damaged.'); }
}
