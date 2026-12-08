// Text ⇄ bytes ⇄ binary / hex / octal / decimal / Base32 / Base58 / Ascii85 / code points (pure).

export const ENCODINGS = [['utf-8', 'UTF-8'], ['utf-16le', 'UTF-16 LE'], ['utf-16be', 'UTF-16 BE'], ['utf-32le', 'UTF-32 LE'], ['utf-32be', 'UTF-32 BE'], ['latin1', 'Latin-1 (ISO-8859-1)'], ['ascii', 'ASCII (7-bit)']];
export const FORMATS = [['binary', 'Binary'], ['hex', 'Hexadecimal'], ['octal', 'Octal'], ['decimal', 'Decimal bytes'], ['base32', 'Base32'], ['base58', 'Base58'], ['ascii85', 'Ascii85 / Base85'], ['codepoints', 'Unicode code points (U+...)'], ['codepoints-dec', 'Code points (decimal)'], ['entities', 'HTML entities (&#...;)'], ['js-escape', 'JS / JSON escapes (\\u...)'], ['percent', 'URL percent-encoding']];

class EncodeError extends Error {}

/* ------------------------------ text ⇄ bytes ------------------------------ */

export function textToBytes(text, enc = 'utf-8') {
  if (enc === 'utf-8') return new TextEncoder().encode(text);
  if (enc === 'utf-16le' || enc === 'utf-16be') {
    const out = new Uint8Array(text.length * 2); const le = enc === 'utf-16le';
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); out[i * 2 + (le ? 0 : 1)] = c & 255; out[i * 2 + (le ? 1 : 0)] = c >> 8; }
    return out;
  }
  if (enc === 'utf-32le' || enc === 'utf-32be') {
    const cps = Array.from(text, (ch) => ch.codePointAt(0));
    const out = new Uint8Array(cps.length * 4); const v = new DataView(out.buffer);
    cps.forEach((c, i) => v.setUint32(i * 4, c, enc === 'utf-32le'));
    return out;
  }
  const max = enc === 'ascii' ? 0x7f : 0xff;
  const cps = Array.from(text);
  const out = new Uint8Array(cps.length);
  cps.forEach((ch, i) => {
    const c = ch.codePointAt(0);
    if (c > max) throw new EncodeError(`"${ch}" (U+${c.toString(16).toUpperCase().padStart(4, '0')}) at position ${i + 1} cannot be written in ${enc === 'ascii' ? 'ASCII' : 'Latin-1'}. Choose UTF-8 instead.`);
    out[i] = c;
  });
  return out;
}

export function bytesToText(bytes, enc = 'utf-8') {
  if (enc === 'utf-8') {
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes); } catch { throw new EncodeError(`These bytes are not valid UTF-8${utf8ErrorAt(bytes)}. Check the input, or try another text encoding.`); }
  }
  if (enc === 'utf-16le' || enc === 'utf-16be') {
    if (bytes.length % 2) throw new EncodeError(`UTF-16 needs an even number of bytes, but there are ${bytes.length}.`);
    const le = enc === 'utf-16le'; let s = '';
    for (let i = 0; i < bytes.length; i += 2) {
      const c = le ? bytes[i] | (bytes[i + 1] << 8) : (bytes[i] << 8) | bytes[i + 1];
      if (c >= 0xd800 && c <= 0xdbff) {
        const n = i + 3 < bytes.length ? (le ? bytes[i + 2] | (bytes[i + 3] << 8) : (bytes[i + 2] << 8) | bytes[i + 3]) : 0;
        if (n < 0xdc00 || n > 0xdfff) throw new EncodeError(`Invalid UTF-16: unpaired surrogate at byte ${i + 1}.`);
        s += String.fromCharCode(c, n); i += 2;
      } else if (c >= 0xdc00 && c <= 0xdfff) throw new EncodeError(`Invalid UTF-16: unpaired surrogate at byte ${i + 1}.`);
      else s += String.fromCharCode(c);
    }
    return s;
  }
  if (enc === 'utf-32le' || enc === 'utf-32be') {
    if (bytes.length % 4) throw new EncodeError(`UTF-32 needs a multiple of 4 bytes, but there are ${bytes.length}.`);
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let s = '';
    for (let i = 0; i < bytes.length; i += 4) {
      const c = v.getUint32(i, enc === 'utf-32le');
      if (c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)) throw new EncodeError(`Invalid UTF-32: 0x${c.toString(16).toUpperCase()} at byte ${i + 1} is not a Unicode character.`);
      s += String.fromCodePoint(c);
    }
    return s;
  }
  if (enc === 'ascii') { const bad = bytes.findIndex((b) => b > 0x7f); if (bad >= 0) throw new EncodeError(`Byte ${bad + 1} (0x${bytes[bad].toString(16).toUpperCase()}) is outside 7-bit ASCII.`); }
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return s;
}

function utf8ErrorAt(b) {
  for (let i = 0; i < b.length;) {
    const c = b[i];
    const need = c < 0x80 ? 0 : c >= 0xc2 && c <= 0xdf ? 1 : c >= 0xe0 && c <= 0xef ? 2 : c >= 0xf0 && c <= 0xf4 ? 3 : -1;
    if (need < 0) return ` (unexpected byte 0x${c.toString(16).toUpperCase().padStart(2, '0')} at position ${i + 1})`;
    for (let k = 1; k <= need; k++) {
      if (i + k >= b.length) return ` (the sequence starting at byte ${i + 1} is cut off)`;
      const lo = k === 1 && c === 0xe0 ? 0xa0 : k === 1 && c === 0xf0 ? 0x90 : 0x80;
      const hi = k === 1 && c === 0xed ? 0x9f : k === 1 && c === 0xf4 ? 0x8f : 0xbf;
      if (b[i + k] < lo || b[i + k] > hi) return ` (bad continuation byte 0x${b[i + k].toString(16).toUpperCase().padStart(2, '0')} at position ${i + k + 1})`;
    }
    i += need + 1;
  }
  return '';
}

/* ------------------------------ radix formats ------------------------------ */

const RADIX = { binary: [2, 8], octal: [8, 3], decimal: [10, 0], hex: [16, 2] };

export function bytesToRadix(bytes, fmt, { sep = ' ', upper = false, prefix = '' } = {}) {
  const [radix, pad] = RADIX[fmt];
  const out = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) { let s = bytes[i].toString(radix).padStart(pad, '0'); if (upper) s = s.toUpperCase(); out[i] = prefix + s; }
  return out.join(sep);
}

export function radixToBytes(str, fmt) {
  const [radix, width] = RADIX[fmt];
  const valid = { binary: /^[01]+$/, octal: /^[0-7]+$/, decimal: /^\d+$/, hex: /^[0-9a-f]+$/i }[fmt];
  let s = str.trim();
  if (!s) return new Uint8Array(0);
  // Strip common prefixes/suffixes and separators.
  // Separators first, then a per-token prefix that belongs to this format only ("0b" is also a valid hex byte).
  s = s.replace(/\\x/gi, ' 0x').replace(/[,;:|_\-[\]{}()<>"']+/g, ' ');
  const prefix = { hex: /^(?:0x|%|&#x|#)/i, binary: /^0b/i, octal: /^0o/i, decimal: /^&#/ }[fmt];
  let tokens = s.split(/\s+/).filter(Boolean).map((t) => t.replace(prefix, '')).filter(Boolean);
  if (fmt === 'hex') tokens = tokens.flatMap((t) => t.replace(/h$/i, '').split(/0x|%/i)).filter(Boolean);
  const bad = tokens.find((t) => !valid.test(t));
  if (bad != null) throw new EncodeError(`"${bad.slice(0, 20)}" is not ${fmt === 'hex' ? 'hexadecimal' : fmt}.`);
  // A single unbroken run (or runs longer than one byte): cut into fixed-width groups.
  if (fmt !== 'decimal' && tokens.some((t) => t.length > width)) {
    const joined = tokens.join('');
    if (joined.length % width) throw new EncodeError(`The ${fmt} input has ${joined.length} digits, which is not a multiple of ${width} (one byte = ${width} digits).`);
    tokens = joined.match(new RegExp(`.{${width}}`, 'g'));
  }
  const out = new Uint8Array(tokens.length);
  tokens.forEach((t, i) => { const v = parseInt(t, radix); if (v > 255) throw new EncodeError(`${t} is larger than one byte (max ${(255).toString(radix)}).`); out[i] = v; });
  return out;
}

/* ------------------------------ Base32 (RFC 4648) ------------------------------ */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(bytes, pad = true) {
  let out = '', bits = 0, val = 0;
  for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } val &= (1 << bits) - 1; }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  if (pad) while (out.length % 8) out += '=';
  return out;
}
export function base32Decode(str) {
  const s = str.replace(/[\s-]+/g, '').replace(/=+$/, '').toUpperCase();
  const out = []; let bits = 0, val = 0;
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new EncodeError(`"${ch}" is not a Base32 character (A-Z and 2-7).`);
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; val &= (1 << bits) - 1; }
  }
  if ([1, 3, 6].includes(s.length % 8)) throw new EncodeError('The Base32 text is cut off (invalid length).');
  return Uint8Array.from(out);
}

/* ------------------------------ Base58 (Bitcoin alphabet) ------------------------------ */

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58Encode(bytes) {
  if (bytes.length > 4096) throw new EncodeError('Base58 is meant for short data (keys, IDs). The limit here is 4 KB.');
  let zeros = 0; while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  return '1'.repeat(zeros) + digits.reverse().map((d) => B58[d]).join('');
}
export function base58Decode(str) {
  const s = str.replace(/\s+/g, '');
  let zeros = 0; while (zeros < s.length && s[zeros] === '1') zeros++;
  const bytes = [];
  for (let i = zeros; i < s.length; i++) {
    let carry = B58.indexOf(s[i]);
    if (carry < 0) throw new EncodeError(`"${s[i]}" is not a Base58 character (no 0, O, I or l).`);
    for (let j = 0; j < bytes.length; j++) { carry += bytes[j] * 58; bytes[j] = carry & 255; carry >>= 8; }
    while (carry) { bytes.push(carry & 255); carry >>= 8; }
  }
  return Uint8Array.from([...new Array(zeros).fill(0), ...bytes.reverse()]);
}

/* ------------------------------ Ascii85 (Adobe) ------------------------------ */

export function ascii85Encode(bytes, { wrap = true } = {}) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 4) {
    const n = Math.min(4, bytes.length - i);
    let v = 0;
    for (let k = 0; k < 4; k++) v = v * 256 + (k < n ? bytes[i + k] : 0);
    if (v === 0 && n === 4) { out += 'z'; continue; }
    let chunk = '';
    for (let k = 0; k < 5; k++) { chunk = String.fromCharCode((v % 85) + 33) + chunk; v = Math.floor(v / 85); }
    out += chunk.slice(0, n + 1);
  }
  return wrap ? `<~${out}~>` : out;
}
export function ascii85Decode(str) {
  let s = str.replace(/\s+/g, '');
  if (s.startsWith('<~')) s = s.slice(2);
  if (s.endsWith('~>')) s = s.slice(0, -2);
  const out = [];
  let group = [];
  const flush = (partial) => {
    const n = group.length;
    if (partial && n === 1) throw new EncodeError('The Ascii85 text is cut off (a final group needs at least 2 characters).');
    while (group.length < 5) group.push(84);
    let v = 0;
    for (const g of group) v = v * 85 + g;
    if (v > 0xffffffff) throw new EncodeError('Invalid Ascii85 group (value too large).');
    const b = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    out.push(...b.slice(0, n - 1));
    group = [];
  };
  for (const ch of s) {
    if (ch === 'z') { if (group.length) throw new EncodeError('"z" may only appear between groups in Ascii85.'); out.push(0, 0, 0, 0); continue; }
    const c = ch.charCodeAt(0);
    if (c < 33 || c > 117) throw new EncodeError(`"${ch}" is not an Ascii85 character.`);
    group.push(c - 33);
    if (group.length === 5) flush(false);
  }
  if (group.length) flush(true);
  return Uint8Array.from(out);
}

/* ------------------------------ code points & escapes ------------------------------ */

const cpHex = (c) => c.toString(16).toUpperCase().padStart(4, '0');
export const toCodePoints = (text, sep = ' ') => Array.from(text, (ch) => `U+${cpHex(ch.codePointAt(0))}`).join(sep);
export const toCodePointsDec = (text, sep = ' ') => Array.from(text, (ch) => ch.codePointAt(0)).join(sep);
export const toEntities = (text, { hex = false, all = false } = {}) => Array.from(text, (ch) => { const c = ch.codePointAt(0); return all || c > 126 || c < 32 && c !== 10 && c !== 9 || '<>&"\''.includes(ch) ? (hex ? `&#x${c.toString(16).toUpperCase()};` : `&#${c};`) : ch; }).join('');
export const toJsEscapes = (text, { all = false, es6 = false } = {}) => {
  let out = '';
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (!all && c >= 32 && c < 127) { out += ch === '\\' ? '\\\\' : ch === '"' ? '\\"' : ch; continue; }
    if (!all && c === 10) { out += '\\n'; continue; } if (!all && c === 9) { out += '\\t'; continue; } if (!all && c === 13) { out += '\\r'; continue; }
    if (c > 0xffff) out += es6 ? `\\u{${c.toString(16).toUpperCase()}}` : `\\u${cpHex(ch.charCodeAt(0))}\\u${cpHex(ch.charCodeAt(1))}`;
    else out += `\\u${cpHex(c)}`;
  }
  return out;
};

function fromCodePointList(str, radix) {
  const tokens = str.replace(/U\+|\\u\{?|0x|&#x?|[;,}]/gi, ' ').split(/\s+/).filter(Boolean);
  let out = '';
  for (const t of tokens) {
    if (!(radix === 16 ? /^[0-9a-f]{1,6}$/i : /^\d{1,7}$/).test(t)) throw new EncodeError(`"${t.slice(0, 20)}" is not a ${radix === 16 ? 'hexadecimal' : 'decimal'} code point.`);
    const c = parseInt(t, radix);
    if (c > 0x10ffff) throw new EncodeError(`${radix === 16 ? `U+${t.toUpperCase()}` : t} is beyond the Unicode range (max U+10FFFF).`);
    out += c >= 0xd800 && c <= 0xdfff ? String.fromCharCode(c) : String.fromCodePoint(c);
  }
  // Join surrogate pairs written as two \uXXXX escapes; reject lone ones.
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(out)) throw new EncodeError('The input contains an unpaired surrogate (U+D800-U+DFFF), which is not a valid character on its own.');
  return out;
}
const fromEntities = (s) => s.replace(/&#(x?)([0-9a-f]+);?/gi, (m, x, n) => { const c = parseInt(n, x ? 16 : 10); if (!(c <= 0x10ffff)) throw new EncodeError(`${m} is not a valid character reference.`); return String.fromCodePoint(c); })
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (m, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n]));
const fromJsEscapes = (s) => s.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\([ntrbfv0'"\\/])/gi, (m, a, b, c, d) => {
  if (d) return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[d] ?? d;
  const cpv = parseInt(a || b || c, 16);
  if (cpv > 0x10ffff) throw new EncodeError(`${m} is beyond the Unicode range.`);
  return a ? String.fromCodePoint(cpv) : String.fromCharCode(cpv);
});

/* ------------------------------ top level ------------------------------ */

/** Text → encoded string. opts: { encoding, sep, upper, prefix, pad, wrap, all, es6 } */
export function encodeText(text, fmt, o = {}) {
  const enc = o.encoding || 'utf-8';
  switch (fmt) {
    case 'binary': case 'hex': case 'octal': case 'decimal': return bytesToRadix(textToBytes(text, enc), fmt, o);
    case 'base32': return base32Encode(textToBytes(text, enc), o.pad !== false);
    case 'base58': return base58Encode(textToBytes(text, enc));
    case 'ascii85': return ascii85Encode(textToBytes(text, enc), { wrap: o.wrap !== false });
    case 'codepoints': return toCodePoints(text, o.sep ?? ' ');
    case 'codepoints-dec': return toCodePointsDec(text, o.sep ?? ' ');
    case 'entities': return toEntities(text, { hex: o.upper, all: o.all });
    case 'js-escape': return toJsEscapes(text, { all: o.all, es6: o.es6 });
    case 'percent': return Array.from(textToBytes(text, enc), (b) => (!o.all && /[A-Za-z0-9\-._~]/.test(String.fromCharCode(b)) ? String.fromCharCode(b) : `%${b.toString(16).toUpperCase().padStart(2, '0')}`)).join('');
    default: throw new EncodeError(`Unknown format ${fmt}`);
  }
}

/** Encoded string → text. */
export function decodeText(str, fmt, o = {}) {
  const enc = o.encoding || 'utf-8';
  switch (fmt) {
    case 'binary': case 'hex': case 'octal': case 'decimal': return bytesToText(radixToBytes(str, fmt), enc);
    case 'base32': return bytesToText(base32Decode(str), enc);
    case 'base58': return bytesToText(base58Decode(str), enc);
    case 'ascii85': return bytesToText(ascii85Decode(str), enc);
    case 'codepoints': return fromCodePointList(str, 16);
    case 'codepoints-dec': return fromCodePointList(str, 10);
    case 'entities': return fromEntities(str);
    case 'js-escape': return fromJsEscapes(str);
    case 'percent': {
      const bytes = []; const s = str;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '%') { const hx = s.slice(i + 1, i + 3); if (!/^[0-9a-f]{2}$/i.test(hx)) throw new EncodeError(`"%${hx}" at position ${i + 1} is not a valid percent escape.`); bytes.push(parseInt(hx, 16)); i += 2; }
        else if (s[i] === '+' && o.plusAsSpace) bytes.push(32);
        else bytes.push(...new TextEncoder().encode(s[i] >= '\ud800' && s[i] <= '\udbff' ? s.slice(i, ++i + 1) : s[i]));
      }
      return bytesToText(Uint8Array.from(bytes), enc === 'utf-8' ? 'utf-8' : enc);
    }
    default: throw new EncodeError(`Unknown format ${fmt}`);
  }
}

/** Guess the format of encoded input. Returns a format id or null. */
export function detectFormat(str) {
  const s = str.trim();
  if (!s) return null;
  if (/^(?:U\+[0-9a-f]{1,6}[\s,;]*)+$/i.test(s)) return 'codepoints';
  if (/^(?:&#x?[0-9a-f]+;\s*)+$/i.test(s) || (/&#x?[0-9a-f]+;/i.test(s) && !/\\u/.test(s))) return 'entities';
  if (/\\u\{?[0-9a-f]{1,6}\}?|\\x[0-9a-f]{2}/i.test(s)) return 'js-escape';
  if (/^<~[\s\S]*~>$/.test(s)) return 'ascii85';
  if (/%[0-9a-f]{2}/i.test(s) && !/\s/.test(s)) return 'percent';
  const tokens = s.replace(/\\x/gi, ' 0x').replace(/[,;:|_-]+/g, ' ').trim().split(/\s+/).filter(Boolean)
    .map((t) => (/^0b[01]+$/i.test(t) || /^0o[0-7]+$/i.test(t) || /^0x[0-9a-f]+$/i.test(t) ? t.slice(2) : t));
  if (!tokens.length) return null;
  if (tokens.every((t) => /^[01]+$/.test(t)) && (tokens.every((t) => t.length === 8) || (tokens.length === 1 && tokens[0].length % 8 === 0))) return 'binary';
  // 3-digit groups are ambiguous between octal and decimal: prefer octal for leading zeros, or when only the octal reading is printable text.
  if (tokens.length > 1 && tokens.every((t) => /^[0-7]{3}$/.test(t) && parseInt(t, 8) < 256)) {
    const printable = (v) => (v >= 32 && v <= 126) || v === 10;
    const asDec = tokens.every((t) => printable(+t)), asOct = tokens.every((t) => printable(parseInt(t, 8)));
    if (tokens.some((t) => t[0] === '0') || (asOct && !asDec)) return 'octal';
  }
  if (tokens.every((t) => /^\d{1,3}$/.test(t) && +t < 256)) return tokens.length === 1 && /^[0-9a-f]+$/i.test(tokens[0]) && tokens[0].length % 2 === 0 && tokens[0].length > 3 ? 'hex' : 'decimal';
  if (tokens.every((t) => /^[0-9a-f]{2}$/i.test(t)) || (tokens.length === 1 && /^[0-9a-f]+$/i.test(tokens[0]) && tokens[0].length % 2 === 0)) return 'hex';
  if (/^[A-Z2-7\s]+=*$/.test(s) && s.replace(/[\s=]/g, '').length >= 8 && /=$|^[A-Z2-7]{8,}$/.test(s.replace(/\s/g, ''))) return 'base32';
  if (/^[1-9A-HJ-NP-Za-km-z]+$/.test(s) && s.length >= 6) return 'base58';
  return null;
}

export { EncodeError };
