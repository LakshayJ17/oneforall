// Minimal baseline TIFF writer: multi-page, RGB / 8-bit gray / 1-bit bilevel,
// with LZW (+ horizontal predictor), Deflate, PackBits or no compression.

/** RGBA canvas pixels → { width, height, mode, data } ready for encodeTiff. */
export function fromRGBA(rgba, width, height, mode, { dither = false, threshold = 128 } = {}) {
  const n = width * height;
  if (mode === 'rgb') {
    const d = new Uint8Array(n * 3);
    for (let i = 0, j = 0; i < n; i++) { const a = rgba[i * 4 + 3] / 255; d[j++] = rgba[i * 4] * a + 255 * (1 - a); d[j++] = rgba[i * 4 + 1] * a + 255 * (1 - a); d[j++] = rgba[i * 4 + 2] * a + 255 * (1 - a); }
    return { width, height, mode, data: d };
  }
  const gray = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    const l = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    gray[i] = Math.round(l * a + 255 * (1 - a));
  }
  if (mode === 'gray') return { width, height, mode, data: gray };
  // 1-bit, WhiteIsZero: bit 1 = black.
  const rowBytes = (width + 7) >> 3;
  const d = new Uint8Array(rowBytes * height);
  if (dither) {
    const err = new Float32Array(n);
    for (let i = 0; i < n; i++) err[i] = gray[i];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const old = err[i];
        const black = old < threshold;
        const e = old - (black ? 0 : 255);
        if (black) d[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
        if (x + 1 < width) err[i + 1] += (e * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) err[i + width - 1] += (e * 3) / 16;
          err[i + width] += (e * 5) / 16;
          if (x + 1 < width) err[i + width + 1] += e / 16;
        }
      }
    }
  } else {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (gray[y * width + x] < threshold) d[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return { width, height, mode, data: d };
}

/* ------------------------------------------------------------------ compression */

/** TIFF LZW as libtiff writes it: MSB-first codes, Clear at start, width grows when the next code no longer fits
 *  (decoders apply TIFF's "early change" on their side), Clear when the table reaches 4094. */
export function lzwEncode(data) {
  const out = [];
  let acc = 0, accBits = 0;
  const emit = (code, width) => {
    acc = (acc << width) | code;
    accBits += width;
    while (accBits >= 8) { accBits -= 8; out.push((acc >>> accBits) & 0xff); }
    acc &= (1 << accBits) - 1;
  };
  let dict = new Map();
  let next = 258, width = 9;
  emit(256, width);
  if (!data.length) { emit(257, width); if (accBits) out.push((acc << (8 - accBits)) & 0xff); return Uint8Array.from(out); }
  let prefix = data[0];
  for (let i = 1; i < data.length; i++) {
    const c = data[i];
    const key = prefix * 256 + c;
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix, width);
    dict.set(key, next++);
    if (next === 4094) { emit(256, width); dict = new Map(); next = 258; width = 9; } else if (next > (1 << width) - 1) width++;
    prefix = c;
  }
  emit(prefix, width);
  // The decoder adds one more table entry after reading the last code; mirror that before EOI.
  next++;
  if (next === 4094) { emit(256, width); width = 9; } else if (next > (1 << width) - 1) width++;
  emit(257, width);
  if (accBits) out.push((acc << (8 - accBits)) & 0xff);
  return Uint8Array.from(out);
}

/** PackBits (per row, as the TIFF spec requires). */
export function packBits(data, rowBytes) {
  const out = [];
  for (let r = 0; r < data.length; r += rowBytes) {
    const row = data.subarray(r, Math.min(data.length, r + rowBytes));
    let i = 0;
    while (i < row.length) {
      let run = 1;
      while (i + run < row.length && run < 128 && row[i + run] === row[i]) run++;
      if (run >= 2) { out.push((257 - run) & 0xff, row[i]); i += run; continue; }
      let lit = 1;
      while (i + lit < row.length && lit < 128 && !(i + lit + 1 < row.length && row[i + lit] === row[i + lit + 1])) lit++;
      out.push(lit - 1);
      for (let k = 0; k < lit; k++) out.push(row[i + k]);
      i += lit;
    }
  }
  return Uint8Array.from(out);
}

async function deflate(data) {
  const cs = new CompressionStream('deflate'); // zlib format, as TIFF compression 8 expects
  const buf = await new Response(new Blob([data]).stream().pipeThrough(cs)).arrayBuffer();
  return new Uint8Array(buf);
}

/** Horizontal differencing predictor (TIFF Predictor=2), 8-bit samples. In place on a copy. */
function predict(data, width, height, spp) {
  const d = data.slice();
  const row = width * spp;
  for (let y = 0; y < height; y++) {
    const o = y * row;
    for (let x = row - 1; x >= spp; x--) d[o + x] = (d[o + x] - d[o + x - spp]) & 0xff;
  }
  return d;
}

/* ------------------------------------------------------------------ container */

const COMP = { none: 1, lzw: 5, deflate: 8, packbits: 32773 };

/**
 * pages: [{ width, height, mode: 'rgb'|'gray'|'bw', data, dpi }]
 * compression: 'lzw' | 'deflate' | 'packbits' | 'none'
 */
export async function encodeTiff(pages, compression = 'lzw', software = 'OneForAll') {
  const parts = [];
  let offset = 8;
  const push = (u8) => { parts.push(u8); offset += u8.length; if (offset & 1) { parts.push(new Uint8Array(1)); offset++; } };
  const header = new Uint8Array(8);
  const hv = new DataView(header.buffer);
  header[0] = 0x49; header[1] = 0x49; hv.setUint16(2, 42, true);
  parts.push(header);
  let prevNextPtr = { part: header, pos: 4 };

  for (let pi = 0; pi < pages.length; pi++) {
    const pg = pages[pi];
    const spp = pg.mode === 'rgb' ? 3 : 1;
    const bps = pg.mode === 'bw' ? 1 : 8;
    const rowBytes = pg.mode === 'bw' ? (pg.width + 7) >> 3 : pg.width * spp;
    let comp = compression;
    if (comp === 'packbits' && pg.mode !== 'bw') comp = 'lzw';
    const usePred = (comp === 'lzw' || comp === 'deflate') && bps === 8;
    const src = usePred ? predict(pg.data, pg.width, pg.height, spp) : pg.data;
    const rps = Math.max(1, Math.min(pg.height, Math.floor(65536 / rowBytes)));
    const offsets = [], counts = [];
    for (let y = 0; y < pg.height; y += rps) {
      const rows = Math.min(rps, pg.height - y);
      const raw = src.subarray(y * rowBytes, (y + rows) * rowBytes);
      let enc;
      if (comp === 'lzw') enc = lzwEncode(raw);
      else if (comp === 'deflate') enc = await deflate(raw);
      else if (comp === 'packbits') enc = packBits(raw, rowBytes);
      else enc = raw.slice();
      offsets.push(offset);
      counts.push(enc.length);
      push(enc);
    }

    // External values
    const ext = [];
    const extVal = (u8) => { const at = offset; push(u8); ext.push(at); return at; };
    const u16s = (arr) => { const b = new Uint8Array(arr.length * 2); const v = new DataView(b.buffer); arr.forEach((x, i) => v.setUint16(i * 2, x, true)); return b; };
    const u32s = (arr) => { const b = new Uint8Array(arr.length * 4); const v = new DataView(b.buffer); arr.forEach((x, i) => v.setUint32(i * 4, x, true)); return b; };
    const dpi = Math.round((pg.dpi || 72) * 100);
    const rational = u32s([dpi, 100]);
    const soft = new TextEncoder().encode(`${software}\0`);

    const entries = []; // [tag, type, count, valueBytes(Uint8Array <=4) | offset]
    const SHORT = 3, LONG = 4, RATIONAL = 5, ASCII = 2;
    const inline = (tag, type, vals) => {
      const b = type === SHORT ? u16s(vals) : u32s(vals);
      if (b.length <= 4) { const v = new Uint8Array(4); v.set(b); entries.push([tag, type, vals.length, v]); } else entries.push([tag, type, vals.length, extVal(b)]);
    };
    inline(254, LONG, [pages.length > 1 ? 2 : 0]);
    inline(256, LONG, [pg.width]);
    inline(257, LONG, [pg.height]);
    inline(258, SHORT, Array(spp).fill(bps));
    inline(259, SHORT, [COMP[comp]]);
    inline(262, SHORT, [pg.mode === 'rgb' ? 2 : pg.mode === 'gray' ? 1 : 0]);
    inline(273, LONG, offsets);
    inline(277, SHORT, [spp]);
    inline(278, LONG, [rps]);
    inline(279, LONG, counts);
    entries.push([282, RATIONAL, 1, extVal(rational)]);
    entries.push([283, RATIONAL, 1, extVal(rational.slice())]);
    inline(284, SHORT, [1]);
    inline(296, SHORT, [2]);
    if (pages.length > 1) inline(297, SHORT, [pi, pages.length]);
    entries.push([305, ASCII, soft.length, soft.length <= 4 ? (() => { const v = new Uint8Array(4); v.set(soft); return v; })() : extVal(soft)]);
    if (usePred) inline(317, SHORT, [2]);
    entries.sort((a, b) => a[0] - b[0]);

    // IFD
    const ifd = new Uint8Array(2 + entries.length * 12 + 4);
    const iv = new DataView(ifd.buffer);
    iv.setUint16(0, entries.length, true);
    entries.forEach(([tag, type, count, val], i) => {
      const o = 2 + i * 12;
      iv.setUint16(o, tag, true);
      iv.setUint16(o + 2, type, true);
      iv.setUint32(o + 4, count, true);
      if (val instanceof Uint8Array) ifd.set(val, o + 8); else iv.setUint32(o + 8, val, true);
    });
    const ifdAt = offset;
    new DataView(prevNextPtr.part.buffer, prevNextPtr.part.byteOffset).setUint32(prevNextPtr.pos, ifdAt, true);
    push(ifd);
    prevNextPtr = { part: ifd, pos: ifd.length - 4 };
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const outBuf = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { outBuf.set(p, o); o += p.length; }
  return outBuf;
}
