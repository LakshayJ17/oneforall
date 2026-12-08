// Hex viewer data layer: block cache over a File/Blob (never loads the whole file) + patch map. Pure, testable.
export const BLOCK = 64 * 1024;

export class HexDoc {
  constructor(blob, name = 'file.bin') { this.blob = blob; this.name = name; this.size = blob.size; this.cache = new Map(); this.patches = new Map(); this.order = []; }
  async block(bi) {
    let b = this.cache.get(bi);
    if (!b) {
      b = new Uint8Array(await this.blob.slice(bi * BLOCK, Math.min(this.size, (bi + 1) * BLOCK)).arrayBuffer());
      this.cache.set(bi, b); this.order.push(bi);
      if (this.order.length > 64) this.cache.delete(this.order.shift());
    }
    return b;
  }
  /** Bytes [start, start+len) with patches applied. */
  async read(start, len) {
    const end = Math.min(this.size, start + len); const out = new Uint8Array(Math.max(0, end - start));
    for (let p = start; p < end;) {
      const bi = Math.floor(p / BLOCK); const b = await this.block(bi); const off = p - bi * BLOCK; const n = Math.min(b.length - off, end - p);
      out.set(b.subarray(off, off + n), p - start); p += n;
    }
    if (this.patches.size) for (const [o, v] of this.patches) if (o >= start && o < end) out[o - start] = v;
    return out;
  }
  setByte(offset, value) { if (offset < 0 || offset >= this.size) return; this.patches.set(offset, value & 255); }
  isModified(o) { return this.patches.has(o); }
  /** Blob of the edited file, composed from unmodified slices of the original (works for multi-GB files). */
  async toBlob() {
    if (!this.patches.size) return this.blob;
    const offs = [...this.patches.keys()].sort((a, b) => a - b);
    const parts = []; let pos = 0; let i = 0;
    while (i < offs.length) {
      let j = i; while (j + 1 < offs.length && offs[j + 1] === offs[j] + 1) j++;
      const a = offs[i]; const b = offs[j] + 1;
      if (a > pos) parts.push(this.blob.slice(pos, a));
      parts.push(Uint8Array.from(offs.slice(i, j + 1).map((o) => this.patches.get(o))));
      pos = b; i = j + 1;
    }
    if (pos < this.size) parts.push(this.blob.slice(pos));
    return new Blob(parts, { type: 'application/octet-stream' });
  }
  /** Find the next occurrence of `needle` (Uint8Array) at or after `from`, wrapping once. onProgress(fraction). */
  async find(needle, from = 0, { onProgress, signal, caseless = false } = {}) {
    if (!needle.length || needle.length > this.size) return -1;
    const lower = (x) => (caseless && x >= 65 && x <= 90 ? x + 32 : x);
    const nd = caseless ? needle.map(lower) : needle;
    const CH = 4 * 1024 * 1024; const over = needle.length - 1;
    const scan = async (s, e) => {
      for (let p = s; p < e; p += CH) {
        if (signal && signal.aborted) throw new DOMException('Search cancelled', 'AbortError');
        const buf = await this.read(p, Math.min(CH + over, this.size - p));
        const lim = Math.min(buf.length - needle.length, e - 1 - p);
        outer: for (let k = 0; k <= lim; k++) {
          if (lower(buf[k]) !== nd[0]) continue;
          for (let m = 1; m < nd.length; m++) if (lower(buf[k + m]) !== nd[m]) continue outer;
          return p + k;
        }
        if (onProgress) onProgress(Math.min(1, (p + CH) / this.size));
      }
      return -1;
    };
    const r = await scan(from, this.size);
    return r >= 0 ? r : from > 0 ? scan(0, Math.min(this.size, from + needle.length - 1)) : -1;
  }
}

/** Parse "DE AD be ef", "0xdeadbeef", "de:ad:be:ef" → Uint8Array. Throws on bad input. */
export function parseHex(text) {
  const t = text.replace(/0x/gi, '').replace(/[\s,:;-]/g, '');
  if (!t) return new Uint8Array();
  if (!/^[0-9a-fA-F]+$/.test(t) || t.length % 2) throw new Error('Hex must be pairs of 0–9 / A–F, like "DE AD BE EF".');
  const out = new Uint8Array(t.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(t.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Data-inspector values for bytes starting at an offset. */
export function inspect(bytes, little = true) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const has = (n) => bytes.length >= n;
  const r = [];
  if (has(1)) r.push(['Binary', bytes[0].toString(2).padStart(8, '0')], ['UInt8', String(dv.getUint8(0))], ['Int8', String(dv.getInt8(0))]);
  if (has(2)) r.push(['UInt16', String(dv.getUint16(0, little))], ['Int16', String(dv.getInt16(0, little))]);
  if (has(4)) r.push(['UInt32', String(dv.getUint32(0, little))], ['Int32', String(dv.getInt32(0, little))], ['Float32', String(dv.getFloat32(0, little))]);
  if (has(8)) r.push(['UInt64', dv.getBigUint64(0, little).toString()], ['Int64', dv.getBigInt64(0, little).toString()], ['Float64', String(dv.getFloat64(0, little))]);
  if (has(4)) { const t = dv.getUint32(0, little); r.push(['Unix time (32-bit)', t > 0 && t < 4102444800 ? new Date(t * 1000).toISOString() : '—']); }
  if (has(1)) {
    let s = ''; try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, Math.min(4, bytes.length)).subarray(0, utf8Len(bytes[0]))); } catch { s = '—'; }
    r.push(['UTF-8 character', s && s !== '—' ? `${JSON.stringify(s)} (U+${s.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})` : '—']);
  }
  return r;
}
const utf8Len = (b) => (b < 0x80 ? 1 : b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1);

export function selectionAs(bytes, kind) {
  const hx = [...bytes].map((x) => x.toString(16).padStart(2, '0'));
  if (kind === 'hex') return hx.join(' ').toUpperCase();
  if (kind === 'c') return `unsigned char data[${bytes.length}] = {\n${hx.map((x) => `0x${x}`).reduce((a, x, i) => a + (i % 12 === 0 ? (i ? ',\n  ' : '  ') : ', ') + x, '')}\n};`;
  if (kind === 'base64') { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
  if (kind === 'text') return new TextDecoder().decode(bytes);
  throw new Error(kind);
}

/** Recognise common file signatures. */
export function sniff(b) {
  const s = (o, arr) => arr.every((x, i) => b[o + i] === x);
  const ascii = (o, str) => [...str].every((c, i) => b[o + i] === c.charCodeAt(0));
  if (s(0, [0x89, 0x50, 0x4e, 0x47])) return 'PNG image';
  if (s(0, [0xff, 0xd8, 0xff])) return 'JPEG image';
  if (ascii(0, 'GIF8')) return 'GIF image';
  if (ascii(0, '%PDF')) return 'PDF document';
  if (s(0, [0x50, 0x4b, 0x03, 0x04])) return 'ZIP archive (also DOCX/XLSX/PPTX/JAR/APK)';
  if (ascii(0, 'Rar!')) return 'RAR archive';
  if (s(0, [0x37, 0x7a, 0xbc, 0xaf])) return '7-Zip archive';
  if (s(0, [0x1f, 0x8b])) return 'gzip data';
  if (s(0, [0x7f, 0x45, 0x4c, 0x46])) return 'ELF executable';
  if (ascii(0, 'MZ')) return 'Windows executable (PE)';
  if (s(0, [0xcf, 0xfa, 0xed, 0xfe]) || s(0, [0xca, 0xfe, 0xba, 0xbe])) return 'Mach-O executable';
  if (ascii(0, 'RIFF') && ascii(8, 'WAVE')) return 'WAV audio';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'WebP image';
  if (ascii(4, 'ftyp')) return 'MP4 / MOV / HEIC (ISO media)';
  if (ascii(0, 'ID3') || s(0, [0xff, 0xfb])) return 'MP3 audio';
  if (ascii(0, 'OggS')) return 'Ogg media';
  if (ascii(0, 'fLaC')) return 'FLAC audio';
  if (ascii(0, 'SQLite format 3')) return 'SQLite database';
  if (s(0, [0x00, 0x61, 0x73, 0x6d])) return 'WebAssembly module';
  if (ascii(0, 'PAR1')) return 'Parquet file';
  if (s(0, [0xef, 0xbb, 0xbf])) return 'UTF-8 text (with BOM)';
  return '';
}
