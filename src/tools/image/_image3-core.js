// Pure (DOM-free) logic for the third image batch: colour maths, palette extraction, sprite packing,
// animated WebP mux/demux, APNG loop patching, photo filters, histograms. Runs in the browser and in Node tests.

/* ------------------------------------------------------------------ */
/* Colour                                                              */
/* ------------------------------------------------------------------ */

export const clamp = (v, lo = 0, hi = 255) => (v < lo ? lo : v > hi ? hi : v);
export const toHex = (r, g, b) => '#' + [r, g, b].map((v) => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('');
export function fromHex(hex) {
  let s = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** RGB 0..255 → [h 0..360, s 0..100, l 0..100] */
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
}
export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
export const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Black or white, whichever reads better on the colour. */
export function textOn(r, g, b) {
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.179 ? '#000000' : '#ffffff';
}
export function describeColor([r, g, b]) {
  const [h, s, l] = rgbToHsl(r, g, b);
  return { hex: toHex(r, g, b), rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)` };
}

export const HARMONIES = {
  complementary: { label: 'Complementary', hues: [0, 180] },
  analogous: { label: 'Analogous', hues: [-30, -15, 0, 15, 30] },
  triadic: { label: 'Triadic', hues: [0, 120, 240] },
  split: { label: 'Split complementary', hues: [0, 150, 210] },
  tetradic: { label: 'Tetradic (rectangle)', hues: [0, 60, 180, 240] },
  square: { label: 'Square', hues: [0, 90, 180, 270] },
  monochrome: { label: 'Monochromatic', hues: null },
  shades: { label: 'Tints & shades', hues: null },
};
/** Harmony palette from a base colour. Returns [[r,g,b],...] (base colour included). */
export function harmony(baseHex, type = 'complementary') {
  const rgb = fromHex(baseHex) || [59, 130, 246];
  const [h, s, l] = rgbToHsl(...rgb);
  const def = HARMONIES[type] || HARMONIES.complementary;
  if (type === 'monochrome') return [-30, -15, 0, 15, 30].map((d, i) => (d === 0 ? rgb : hslToRgb(h, clamp(s + (i % 2 ? -12 : 8), 5, 100), clamp(l + d, 6, 94))));
  if (type === 'shades') return [90, 75, 60, 45, 30, 15].map((L) => hslToRgb(h, s, L));
  return def.hues.map((d) => (d === 0 ? rgb : hslToRgb(h + d, s, l)));
}

/* ------------------------------------------------------------------ */
/* Palette extraction: median cut + k-means refinement                 */
/* ------------------------------------------------------------------ */

/**
 * Dominant colours of RGBA pixel data.
 * Returns [{ rgb:[r,g,b], share:0..1 }] sorted by share (largest first). Transparent pixels are ignored.
 */
export function extractPalette(data, count = 6, { maxSamples = 40000, iterations = 8 } = {}) {
  const total = data.length / 4;
  const step = Math.max(1, Math.floor(total / maxSamples));
  // 5-bit histogram keeps exact flat colours exact (bucket mean) while bounding the work.
  const hist = new Map();
  for (let p = 0; p < total; p += step) {
    const i = p * 4;
    if (data[i + 3] < 128) continue;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    let e = hist.get(key);
    if (!e) { e = [0, 0, 0, 0]; hist.set(key, e); }
    e[0] += data[i]; e[1] += data[i + 1]; e[2] += data[i + 2]; e[3]++;
  }
  const pts = [...hist.values()].map((e) => ({ r: e[0] / e[3], g: e[1] / e[3], b: e[2] / e[3], n: e[3] }));
  if (!pts.length) return [];
  count = Math.max(1, Math.min(count, pts.length));
  // Median cut.
  let boxes = [pts];
  const range = (box, k) => { let lo = 255, hi = 0; for (const p of box) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; } return hi - lo; };
  while (boxes.length < count) {
    let best = -1, bestScore = 0, bestK = 'r';
    boxes.forEach((box, bi) => {
      if (box.length < 2) return;
      const w = box.reduce((s, p) => s + p.n, 0);
      for (const k of ['r', 'g', 'b']) { const sc = range(box, k) * Math.sqrt(w); if (sc > bestScore) { bestScore = sc; best = bi; bestK = k; } }
    });
    if (best < 0) break;
    const box = boxes[best].slice().sort((a, b) => a[bestK] - b[bestK]);
    const w = box.reduce((s, p) => s + p.n, 0);
    let acc = 0, cut = 1;
    for (let i = 0; i < box.length - 1; i++) { acc += box[i].n; if (acc >= w / 2) { cut = i + 1; break; } cut = i + 1; }
    boxes.splice(best, 1, box.slice(0, cut), box.slice(cut));
  }
  let cents = boxes.map((box) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (const p of box) { r += p.r * p.n; g += p.g * p.n; b += p.b * p.n; n += p.n; }
    return { r: r / n, g: g / n, b: b / n, n };
  });
  // k-means refinement.
  for (let it = 0; it < iterations; it++) {
    const acc = cents.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      for (let c = 0; c < cents.length; c++) { const q = cents[c]; const d = (p.r - q.r) ** 2 + (p.g - q.g) ** 2 + (p.b - q.b) ** 2; if (d < bd) { bd = d; bi = c; } }
      const a = acc[bi]; a[0] += p.r * p.n; a[1] += p.g * p.n; a[2] += p.b * p.n; a[3] += p.n;
    }
    cents = cents.map((c, i) => (acc[i][3] ? { r: acc[i][0] / acc[i][3], g: acc[i][1] / acc[i][3], b: acc[i][2] / acc[i][3], n: acc[i][3] } : { ...c, n: 0 }));
  }
  const sum = cents.reduce((s, c) => s + c.n, 0) || 1;
  // Merge near-identical centroids, drop empty ones.
  const out = [];
  for (const c of cents.filter((x) => x.n > 0).sort((a, b) => b.n - a.n)) {
    const rgb = [Math.round(c.r), Math.round(c.g), Math.round(c.b)];
    const dup = out.find((o) => Math.abs(o.rgb[0] - rgb[0]) + Math.abs(o.rgb[1] - rgb[1]) + Math.abs(o.rgb[2] - rgb[2]) < 6);
    if (dup) dup.share += c.n / sum; else out.push({ rgb, share: c.n / sum });
  }
  return out;
}

/** Adobe Swatch Exchange (.ase) file for a list of colours. */
export function encodeASE(colors, groupName = 'Palette') {
  const parts = [];
  const u16 = (v) => [(v >> 8) & 255, v & 255];
  const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const str = (s) => { const out = [...u16(s.length + 1)]; for (const ch of s) out.push(...u16(ch.charCodeAt(0))); out.push(0, 0); return out; };
  const f32 = (v) => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, v); return [b.getUint8(0), b.getUint8(1), b.getUint8(2), b.getUint8(3)]; };
  const block = (type, body) => parts.push(...u16(type), ...u32(body.length), ...body);
  block(0xc001, str(groupName));
  for (const c of colors) block(0x0001, [...str(c.name || toHex(...c.rgb).toUpperCase()), 0x52, 0x47, 0x42, 0x20, ...f32(c.rgb[0] / 255), ...f32(c.rgb[1] / 255), ...f32(c.rgb[2] / 255), 0, 2]);
  block(0xc002, []);
  return new Uint8Array([0x41, 0x53, 0x45, 0x46, 0, 1, 0, 0, ...u32(colors.length + 2), ...parts]);
}

/* ------------------------------------------------------------------ */
/* Sprite packing / slicing                                            */
/* ------------------------------------------------------------------ */

const nextPow2 = (v) => { let p = 1; while (p < v) p *= 2; return p; };

/** Uniform grid: every cell is the size of the largest sprite; sprites are centred in their cell. */
export function packGrid(items, { padding = 0, columns = 0, pot = false } = {}) {
  const n = items.length;
  const cw = Math.max(...items.map((i) => i.w)), ch = Math.max(...items.map((i) => i.h));
  const cols = columns > 0 ? Math.min(columns, n) : Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const rects = items.map((it, i) => {
    const cx = (i % cols) * (cw + padding) + padding, cy = Math.floor(i / cols) * (ch + padding) + padding;
    return { ...it, x: cx + Math.floor((cw - it.w) / 2), y: cy + Math.floor((ch - it.h) / 2), cellX: cx, cellY: cy };
  });
  let width = cols * (cw + padding) + padding, height = rows * (ch + padding) + padding;
  if (pot) { width = nextPow2(width); height = nextPow2(height); }
  return { width, height, rects, cols, rows, cellW: cw, cellH: ch };
}

/** Tight packing with the MaxRects (best short side fit) heuristic. No rotation. */
export function packTight(items, { padding = 0, pot = false, maxSize = 16384 } = {}) {
  const sorted = items.map((it, index) => ({ ...it, index })).sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  const area = sorted.reduce((s, i) => s + (i.w + padding) * (i.h + padding), 0);
  const minW = Math.max(...sorted.map((i) => i.w)) + padding * 2;
  const tryPack = (W, H) => {
    let free = [{ x: padding, y: padding, w: W - padding, h: H - padding }];
    const placed = [];
    for (const it of sorted) {
      const w = it.w + padding, hh = it.h + padding;
      let best = null, bs = Infinity, bl = Infinity;
      for (const f of free) {
        if (f.w >= w && f.h >= hh) {
          const ss = Math.min(f.w - w, f.h - hh), ls = Math.max(f.w - w, f.h - hh);
          if (ss < bs || (ss === bs && ls < bl)) { best = f; bs = ss; bl = ls; }
        }
      }
      if (!best) return null;
      const node = { x: best.x, y: best.y, w, h: hh };
      placed.push({ ...it, x: node.x, y: node.y });
      const next = [];
      for (const f of free) {
        if (node.x >= f.x + f.w || node.x + node.w <= f.x || node.y >= f.y + f.h || node.y + node.h <= f.y) { next.push(f); continue; }
        if (node.x > f.x) next.push({ x: f.x, y: f.y, w: node.x - f.x, h: f.h });
        if (node.x + node.w < f.x + f.w) next.push({ x: node.x + node.w, y: f.y, w: f.x + f.w - (node.x + node.w), h: f.h });
        if (node.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: node.y - f.y });
        if (node.y + node.h < f.y + f.h) next.push({ x: f.x, y: node.y + node.h, w: f.w, h: f.y + f.h - (node.y + node.h) });
      }
      free = next.filter((a, i) => !next.some((b, j) => i !== j && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (i > j || !(a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h))));
    }
    return placed;
  };
  let W = Math.max(minW, Math.ceil(Math.sqrt(area)));
  if (pot) W = nextPow2(W);
  for (let guard = 0; guard < 60; guard++) {
    if (W > maxSize) break;
    // Height: generous, then trimmed to what was used.
    const H = pot ? maxSize : Math.max(Math.ceil((area / W) * 3), Math.max(...sorted.map((i) => i.h)) + padding * 2);
    const placed = tryPack(W, Math.min(H, maxSize));
    if (placed) {
      let usedW = 0, usedH = 0;
      for (const p of placed) { usedW = Math.max(usedW, p.x + p.w + padding); usedH = Math.max(usedH, p.y + p.h + padding); }
      const width = pot ? W : usedW, height = pot ? nextPow2(usedH) : usedH;
      // Prefer roughly square sheets: widen while the sheet is much taller than wide.
      if (!pot && height > width * 1.6 && guard < 40) { W = Math.ceil(W * 1.12); continue; }
      if (pot && height > width && W * 2 <= maxSize) { W *= 2; continue; }
      return { width, height, rects: placed.sort((a, b) => a.index - b.index) };
    }
    W = pot ? W * 2 : Math.ceil(W * 1.15);
  }
  throw new Error('These images are too large to fit on one sheet (limit 16384 px). Use fewer or smaller images.');
}

const safeIdent = (name) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').replace(/^(\d)/, '_$1') || 'sprite';

export function spriteCss(layout, sheetName = 'sprites.png', prefix = 'sprite') {
  const seen = {};
  const lines = [`.${prefix} { background-image: url('${sheetName}'); background-repeat: no-repeat; display: inline-block; }`];
  for (const r of layout.rects) {
    let id = safeIdent(r.name);
    if (seen[id]) id = `${id}-${++seen[id]}`; else seen[id] = 1;
    lines.push(`.${prefix}-${id} { width: ${r.w}px; height: ${r.h}px; background-position: ${r.x ? -r.x : 0}px ${r.y ? -r.y : 0}px; }`);
  }
  return lines.join('\n') + '\n';
}

/** TexturePacker "JSON (Hash)" compatible atlas. */
export function spriteJson(layout, sheetName = 'sprites.png') {
  const frames = {};
  for (const r of layout.rects) {
    let key = r.name, n = 1;
    while (frames[key]) key = `${r.name}#${++n}`;
    frames[key] = { frame: { x: r.x, y: r.y, w: r.w, h: r.h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h }, sourceSize: { w: r.w, h: r.h } };
  }
  return { frames, meta: { app: 'OneForAll Sprite Sheet Maker', version: '1.0', image: sheetName, format: 'RGBA8888', size: { w: layout.width, h: layout.height }, scale: '1' } };
}

/**
 * Find separate sprites on a sheet: connected regions of non-transparent pixels (8-connectivity),
 * then boxes closer than `gap` px are merged. Returns [{x,y,w,h}] in reading order.
 */
export function detectSprites(data, w, h, { alphaMin = 8, gap = 1, minSize = 2, bg = null, tolerance = 12 } = {}) {
  const solid = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    if (bg) solid[p] = (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > tolerance * 3 && data[i + 3] >= alphaMin) ? 1 : 0;
    else solid[p] = data[i + 3] >= alphaMin ? 1 : 0;
  }
  const boxes = [];
  const stack = new Int32Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (solid[start] !== 1) continue;
    let sp = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    stack[sp++] = start; solid[start] = 2;
    while (sp) {
      const p = stack[--sp];
      const x = p % w, y = (p - x) / w;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy; if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx; if (nx < 0 || nx >= w) continue;
          const q = ny * w + nx;
          if (solid[q] === 1) { solid[q] = 2; stack[sp++] = q; }
        }
      }
    }
    boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  // Merge boxes that touch or sit within `gap` px of each other.
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.x - gap <= b.x + b.w && b.x - gap <= a.x + a.w && a.y - gap <= b.y + b.h && b.y - gap <= a.y + a.h) {
          const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
          boxes[i] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
          boxes.splice(j, 1); merged = true; break outer;
        }
      }
    }
  }
  const out = boxes.filter((b) => b.w >= minSize && b.h >= minSize);
  // Reading order: rows (by overlapping vertical extent), then left to right.
  out.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const b of out) {
    const row = rows.find((r) => b.y < r.y1 - (r.y1 - r.y0) * 0.3);
    if (row) { row.items.push(b); row.y1 = Math.max(row.y1, b.y + b.h); } else rows.push({ y0: b.y, y1: b.y + b.h, items: [b] });
  }
  return rows.flatMap((r) => r.items.sort((a, b) => a.x - b.x));
}

/* ------------------------------------------------------------------ */
/* Animated WebP container (RIFF) mux / demux, APNG loop count          */
/* ------------------------------------------------------------------ */

const fourcc = (u8, o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
const le32 = (u8, o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
const le24 = (u8, o) => u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16);
const le16 = (u8, o) => u8[o] | (u8[o + 1] << 8);

function riffChunks(u8, start, end) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    const size = le32(u8, o + 4);
    out.push({ id: fourcc(u8, o), start: o + 8, size, end: Math.min(end, o + 8 + size) });
    o += 8 + size + (size & 1);
  }
  return out;
}
const chunk = (id, payload) => {
  const out = new Uint8Array(8 + payload.length + (payload.length & 1));
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
};
const concat = (arrs) => { const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; };
const put24 = (arr, o, v) => { arr[o] = v & 255; arr[o + 1] = (v >> 8) & 255; arr[o + 2] = (v >> 16) & 255; };

export const isWebp = (u8) => u8.length > 12 && fourcc(u8, 0) === 'RIFF' && fourcc(u8, 8) === 'WEBP';

/** Image payload chunks (ALPH / VP8 / VP8L) of a still WebP file, concatenated, plus whether it carries alpha. */
function stillPayload(u8) {
  if (!isWebp(u8)) throw new Error('Frame is not a WebP image.');
  const parts = []; let alpha = false;
  for (const c of riffChunks(u8, 12, u8.length)) {
    if (c.id === 'ALPH') { alpha = true; parts.push(u8.subarray(c.start - 8, c.end + (c.size & 1))); }
    else if (c.id === 'VP8 ') parts.push(u8.subarray(c.start - 8, c.end + (c.size & 1)));
    else if (c.id === 'VP8L') { if ((u8[c.start + 4] >> 4) & 1) alpha = true; parts.push(u8.subarray(c.start - 8, c.end + (c.size & 1))); }
  }
  if (!parts.length) throw new Error('WebP frame has no image data.');
  // A chunk at the very end of a file may lack its pad byte: re-pad.
  const fixed = parts.map((p) => (p.length & 1 ? concat([p, new Uint8Array(1)]) : p));
  return { payload: concat(fixed), alpha };
}

/**
 * Build an animated WebP from still WebP frames.
 * frames: [{ bytes: Uint8Array (a complete still .webp), delay: ms, x?, y?, w, h }]
 * opts: { width, height, loop (0 = forever), background [r,g,b,a] }
 */
export function muxWebp(frames, { width, height, loop = 0 } = {}) {
  if (!frames.length) throw new Error('No frames.');
  if (width > 16383 || height > 16383) throw new Error('Animated WebP is limited to 16383 × 16383 px.');
  let anyAlpha = false;
  const anmf = frames.map((f) => {
    const { payload, alpha } = stillPayload(f.bytes);
    if (alpha) anyAlpha = true;
    const head = new Uint8Array(16);
    put24(head, 0, Math.floor((f.x || 0) / 2));
    put24(head, 3, Math.floor((f.y || 0) / 2));
    put24(head, 6, f.w - 1);
    put24(head, 9, f.h - 1);
    put24(head, 12, Math.max(0, Math.min(0xffffff, Math.round(f.delay))));
    head[15] = 0b10; // blend = do not blend (frame replaces its area), dispose = none
    return chunk('ANMF', concat([head, payload]));
  });
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x02 | (anyAlpha ? 0x10 : 0);
  put24(vp8x, 4, width - 1);
  put24(vp8x, 7, height - 1);
  const anim = new Uint8Array(6); // background colour 0 (transparent), loop count
  anim[4] = loop & 255; anim[5] = (loop >> 8) & 255;
  const body = concat([chunk('VP8X', vp8x), chunk('ANIM', anim), ...anmf]);
  const out = new Uint8Array(12 + body.length);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  new DataView(out.buffer).setUint32(4, 4 + body.length, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8);
  out.set(body, 12);
  return out;
}

/**
 * Split an animated WebP into its frames. Each frame is returned as a standalone still WebP file.
 * Returns { width, height, loop, animated, frames: [{ x, y, w, h, delay, blend (true = alpha blend), dispose (true = clear to background), bytes }] }
 */
export function demuxWebp(u8) {
  if (!isWebp(u8)) throw new Error('Not a WebP file.');
  const chunks = riffChunks(u8, 12, u8.length);
  const vp8x = chunks.find((c) => c.id === 'VP8X');
  const anmf = chunks.filter((c) => c.id === 'ANMF');
  if (!vp8x || !anmf.length) return { animated: false, width: 0, height: 0, loop: 0, frames: [] };
  const width = le24(u8, vp8x.start + 4) + 1, height = le24(u8, vp8x.start + 7) + 1;
  const anim = chunks.find((c) => c.id === 'ANIM');
  const loop = anim ? le16(u8, anim.start + 4) : 0;
  const frames = anmf.map((c) => {
    const o = c.start;
    const w = le24(u8, o + 6) + 1, h = le24(u8, o + 9) + 1;
    const flags = u8[o + 15];
    const sub = riffChunks(u8, o + 16, c.end);
    const hasAlph = sub.some((s) => s.id === 'ALPH');
    const parts = sub.filter((s) => ['ALPH', 'VP8 ', 'VP8L'].includes(s.id)).map((s) => chunk(s.id, u8.subarray(s.start, s.end)));
    let body;
    if (hasAlph) { // needs the extended header to carry alpha
      const x = new Uint8Array(10); x[0] = 0x10; put24(x, 4, w - 1); put24(x, 7, h - 1);
      body = concat([chunk('VP8X', x), ...parts]);
    } else body = concat(parts);
    const file = new Uint8Array(12 + body.length);
    file.set([0x52, 0x49, 0x46, 0x46], 0);
    new DataView(file.buffer).setUint32(4, 4 + body.length, true);
    file.set([0x57, 0x45, 0x42, 0x50], 8);
    file.set(body, 12);
    return { x: le24(u8, o) * 2, y: le24(u8, o + 3) * 2, w, h, delay: le24(u8, o + 12), blend: !(flags & 2), dispose: !!(flags & 1), bytes: file };
  });
  return { animated: true, width, height, loop, frames };
}

const PNG_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function pngCrc(u8, start, end) { let c = 0xffffffff; for (let i = start; i < end; i++) c = PNG_CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** Read { frames, plays } from an APNG's acTL chunk (null when the PNG is not animated). */
export function readApngInfo(u8) {
  let o = 8;
  while (o + 12 <= u8.length) {
    const len = new DataView(u8.buffer, u8.byteOffset + o, 4).getUint32(0);
    const id = fourcc(u8, o + 4);
    if (id === 'acTL') { const dv = new DataView(u8.buffer, u8.byteOffset + o + 8, 8); return { frames: dv.getUint32(0), plays: dv.getUint32(4) }; }
    if (id === 'IDAT' || id === 'IEND') return null;
    o += 12 + len;
  }
  return null;
}
/** Set the loop count (num_plays, 0 = forever) of an APNG in place; returns the same array. */
export function setApngPlays(u8, plays) {
  let o = 8;
  while (o + 12 <= u8.length) {
    const dv = new DataView(u8.buffer, u8.byteOffset + o);
    const len = dv.getUint32(0);
    if (fourcc(u8, o + 4) === 'acTL') {
      dv.setUint32(12, plays >>> 0);
      dv.setUint32(8 + len, pngCrc(u8, o + 4, o + 8 + len));
      return u8;
    }
    o += 12 + len;
  }
  return u8;
}

/** GIF loop count from the NETSCAPE2.0 extension: 0 = forever, n = n repeats, -1 = no extension (plays once). */
export function readGifLoop(u8) {
  for (let i = 0; i < u8.length - 19; i++) {
    if (u8[i] === 0x21 && u8[i + 1] === 0xff && u8[i + 2] === 0x0b && fourcc(u8, i + 3) === 'NETS') return u8[i + 16] | (u8[i + 17] << 8);
    if (u8[i] === 0x2c && i > 800) break; // first image descriptor passed (extension always precedes it)
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Photo filters (operate in place on RGBA bytes)                       */
/* ------------------------------------------------------------------ */

/** Monotone curve through control points [[x,y],...] (0..255) → 256-entry LUT. */
export function curve(points) {
  const lut = new Uint8ClampedArray(256);
  const p = points.slice().sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < 256; i++) {
    let k = 0;
    while (k < p.length - 2 && i > p[k + 1][0]) k++;
    const [x0, y0] = p[k], [x1, y1] = p[k + 1];
    const t = x1 === x0 ? 0 : clamp((i - x0) / (x1 - x0), 0, 1);
    const s = t * t * (3 - 2 * t); // smoothstep between points keeps the curve gentle
    lut[i] = Math.round(y0 + (y1 - y0) * (p.length > 2 ? (t + s) / 2 : t));
  }
  return lut;
}
const IDENT = curve([[0, 0], [255, 255]]);

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Separable box blur of one channel plane (Float32/Uint8), radius r, `passes` times (3 ≈ Gaussian). */
export function blurPlane(src, w, h, r, passes = 3) {
  r = Math.max(1, Math.round(r));
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  const div = 2 * r + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w; let acc = 0;
      for (let i = -r; i <= r; i++) acc += a[row + clamp(i, 0, w - 1)];
      for (let x = 0; x < w; x++) { b[row + x] = acc / div; acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += b[clamp(i, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = acc / div; acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
    }
  }
  return a;
}

// Per-pixel recipe: { r,g,b: LUTs, sat: saturation multiplier, gray: 0..1 mix to luma, tint:[r,g,b,amount], matrix:[9], post: LUT,
//                    vignette: 0..1, grain: 0..1, duo: true (uses the two colours), special: 'sketch'|'glow'|'sharpen'|'posterize'|'invert' }
export const FILTERS = [
  { id: 'none', label: 'Original' },
  { id: 'bw', label: 'Black & White', gray: 1 },
  { id: 'noir', label: 'Noir', gray: 1, post: curve([[0, 0], [70, 30], [128, 128], [185, 228], [255, 255]]), vignette: 0.45, grain: 0.12 },
  { id: 'silver', label: 'Silver', gray: 1, post: curve([[0, 22], [128, 138], [255, 240]]) },
  { id: 'sepia', label: 'Sepia', matrix: [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131] },
  { id: 'vintage', label: 'Vintage', r: curve([[0, 28], [128, 148], [255, 250]]), g: curve([[0, 16], [128, 132], [255, 236]]), b: curve([[0, 36], [128, 112], [255, 196]]), sat: 0.82, vignette: 0.35, grain: 0.1 },
  { id: 'fade', label: 'Faded', post: curve([[0, 38], [64, 82], [192, 196], [255, 232]]), sat: 0.78 },
  { id: 'warm', label: 'Warm', r: curve([[0, 0], [128, 146], [255, 255]]), b: curve([[0, 0], [128, 108], [255, 240]]), sat: 1.08 },
  { id: 'cool', label: 'Cool', r: curve([[0, 0], [128, 112], [255, 244]]), b: curve([[0, 8], [128, 148], [255, 255]]), sat: 1.02 },
  { id: 'vivid', label: 'Vivid', post: curve([[0, 0], [64, 52], [192, 206], [255, 255]]), sat: 1.45 },
  { id: 'dramatic', label: 'Dramatic', post: curve([[0, 0], [60, 34], [128, 124], [200, 222], [255, 255]]), sat: 0.9, vignette: 0.4 },
  { id: 'cross', label: 'Cross Process', r: curve([[0, 0], [90, 60], [170, 205], [255, 255]]), g: curve([[0, 0], [64, 70], [192, 210], [255, 250]]), b: curve([[0, 40], [128, 120], [255, 200]]), sat: 1.15 },
  { id: 'lomo', label: 'Lomo', post: curve([[0, 0], [70, 40], [128, 132], [190, 226], [255, 255]]), sat: 1.3, vignette: 0.7 },
  { id: 'tealorange', label: 'Teal & Orange', r: curve([[0, 0], [90, 78], [180, 204], [255, 255]]), g: curve([[0, 10], [128, 130], [255, 246]]), b: curve([[0, 34], [100, 118], [190, 170], [255, 224]]), sat: 1.12 },
  { id: 'golden', label: 'Golden Hour', tint: [255, 176, 64, 0.16], r: curve([[0, 6], [128, 150], [255, 255]]), sat: 1.1, vignette: 0.2 },
  { id: 'cyanotype', label: 'Cyanotype', gray: 1, duoFixed: [[10, 36, 78], [226, 240, 250]] },
  { id: 'duotone', label: 'Duotone', gray: 1, duo: true },
  { id: 'invert', label: 'Negative', special: 'invert' },
  { id: 'posterize', label: 'Posterize', special: 'posterize' },
  { id: 'sketch', label: 'Pencil Sketch', special: 'sketch' },
  { id: 'glow', label: 'Soft Glow', special: 'glow' },
  { id: 'sharpen', label: 'Sharpen', special: 'sharpen' },
  { id: 'grain', label: 'Film Grain', grain: 0.45, sat: 0.95 },
  { id: 'vignette', label: 'Vignette', vignette: 0.75 },
];
export const filterById = Object.fromEntries(FILTERS.map((f) => [f.id, f]));

/**
 * Apply a filter in place. data: RGBA bytes. opts: { intensity 0..1, vignette 0..1 (extra), grain 0..1 (extra), duo: [[r,g,b],[r,g,b]] }
 * Alpha is never touched.
 */
export function applyFilter(data, w, h, id, { intensity = 1, vignette = 0, grain = 0, duo = [[25, 20, 90], [255, 205, 80]], seed = 1 } = {}) {
  const f = filterById[id] || filterById.none;
  const n = w * h;
  const t = clamp(intensity, 0, 1);
  const vig = Math.min(1, (f.vignette || 0) * t + vignette), gr = Math.min(1, (f.grain || 0) * t + grain);
  if (f.id === 'none' && !vig && !gr) return data;

  // Spatial filters need a blurred copy.
  let blurred = null;
  const scaleR = Math.max(w, h) / 1000;
  if (f.special === 'sketch' || f.special === 'glow' || f.special === 'sharpen') {
    const rad = f.special === 'sketch' ? Math.max(2, 7 * scaleR) : f.special === 'glow' ? Math.max(2, 12 * scaleR) : Math.max(1, 1.6 * scaleR);
    if (f.special === 'sketch') {
      const lum = new Float32Array(n);
      for (let p = 0, i = 0; p < n; p++, i += 4) lum[p] = 255 - luminance(data[i], data[i + 1], data[i + 2]);
      blurred = [blurPlane(lum, w, h, rad, 2)];
    } else {
      blurred = [0, 1, 2].map((ch) => { const pl = new Float32Array(n); for (let p = 0; p < n; p++) pl[p] = data[p * 4 + ch]; return blurPlane(pl, w, h, rad, f.special === 'sharpen' ? 2 : 3); });
    }
  }
  const lr = f.r || IDENT, lg = f.g || IDENT, lb = f.b || IDENT, post = f.post || IDENT;
  const sat = f.sat == null ? 1 : f.sat, gray = f.gray || 0, m = f.matrix, tint = f.tint;
  const duoC = f.duoFixed || (f.duo ? duo : null);
  const rnd = mulberry(seed * 9973 + n);
  const cx = (w - 1) / 2, cy = (h - 1) / 2, maxD2 = cx * cx + cy * cy || 1;
  const grainAmp = gr * 60;
  for (let y = 0, i = 0, p = 0; y < h; y++) {
    const dy2 = (y - cy) * (y - cy);
    for (let x = 0; x < w; x++, i += 4, p++) {
      const r0 = data[i], g0 = data[i + 1], b0 = data[i + 2];
      let r = r0, g = g0, b = b0;
      if (f.special === 'invert') { r = 255 - r; g = 255 - g; b = 255 - b; }
      else if (f.special === 'posterize') { r = Math.round(Math.round(r / 255 * 3) / 3 * 255); g = Math.round(Math.round(g / 255 * 3) / 3 * 255); b = Math.round(Math.round(b / 255 * 3) / 3 * 255); }
      else if (f.special === 'sketch') {
        const l = luminance(r, g, b), inv = blurred[0][p]; // colour dodge of luma with blurred inverse
        const v = inv >= 254.5 ? 255 : Math.min(255, (l * 255) / (255 - inv));
        const k = clamp(Math.pow(v / 255, 1.6) * 255); r = g = b = k;
      } else if (f.special === 'glow') {
        r = 255 - ((255 - r) * (255 - blurred[0][p] * 0.75)) / 255; g = 255 - ((255 - g) * (255 - blurred[1][p] * 0.75)) / 255; b = 255 - ((255 - b) * (255 - blurred[2][p] * 0.75)) / 255;
      } else if (f.special === 'sharpen') {
        r = clamp(r + (r - blurred[0][p]) * 1.4); g = clamp(g + (g - blurred[1][p]) * 1.4); b = clamp(b + (b - blurred[2][p]) * 1.4);
      } else {
        r = lr[r]; g = lg[g]; b = lb[b];
        if (m) { const R = m[0] * r + m[1] * g + m[2] * b, G = m[3] * r + m[4] * g + m[5] * b, B = m[6] * r + m[7] * g + m[8] * b; r = R > 255 ? 255 : R; g = G > 255 ? 255 : G; b = B > 255 ? 255 : B; }
        if (sat !== 1 || gray) {
          const l = luminance(r, g, b), s2 = sat * (1 - gray);
          r = clamp(l + (r - l) * s2); g = clamp(l + (g - l) * s2); b = clamp(l + (b - l) * s2);
        }
        if (post !== IDENT) { r = post[Math.round(r)]; g = post[Math.round(g)]; b = post[Math.round(b)]; }
        if (duoC) { const l = luminance(r, g, b) / 255; r = duoC[0][0] + (duoC[1][0] - duoC[0][0]) * l; g = duoC[0][1] + (duoC[1][1] - duoC[0][1]) * l; b = duoC[0][2] + (duoC[1][2] - duoC[0][2]) * l; }
        if (tint) { r += (tint[0] - r) * tint[3]; g += (tint[1] - g) * tint[3]; b += (tint[2] - b) * tint[3]; }
      }
      if (t < 1) { r = r0 + (r - r0) * t; g = g0 + (g - g0) * t; b = b0 + (b - b0) * t; }
      if (vig) {
        const d = ((x - cx) * (x - cx) + dy2) / maxD2; // 0 centre → 1 corner
        const k = 1 - vig * Math.max(0, (d - 0.18) / 0.82) ** 1.35;
        r *= k; g *= k; b *= k;
      }
      if (grainAmp) { const nz = (rnd() + rnd() - 1) * grainAmp; r += nz; g += nz; b += nz; }
      data[i] = r; data[i + 1] = g; data[i + 2] = b; // Uint8ClampedArray clamps and rounds
    }
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Histogram / statistics                                              */
/* ------------------------------------------------------------------ */

/**
 * Full-image statistics. Pixels with alpha 0 are excluded from colour statistics.
 * Returns { r,g,b,l: Uint32Array(256), stats: {r,g,b,l: {mean, median, min, max, std}}, pixels, counted, unique,
 *           alpha: {transparent, partial, opaque}, clipping: {shadows, highlights} (share of counted pixels), average:[r,g,b] }
 */
export function analyze(data, w, h) {
  const n = w * h;
  const H = { r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256), l: new Uint32Array(256) };
  let transparent = 0, partial = 0, counted = 0, clipLo = 0, clipHi = 0;
  const seen = new Uint8Array(1 << 21); // 2^24 colours as a bitset
  let unique = 0;
  for (let i = 0; i < n * 4; i += 4) {
    const a = data[i + 3];
    if (a === 0) { transparent++; continue; }
    if (a < 255) partial++;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    H.r[r]++; H.g[g]++; H.b[b]++;
    const l = Math.round(luminance(r, g, b));
    H.l[l]++;
    if (r <= 2 && g <= 2 && b <= 2) clipLo++;
    if (r >= 253 && g >= 253 && b >= 253) clipHi++;
    const key = (r << 16) | (g << 8) | b, byte = key >> 3, bit = 1 << (key & 7);
    if (!(seen[byte] & bit)) { seen[byte] |= bit; unique++; }
    counted++;
  }
  const stat = (hist) => {
    if (!counted) return { mean: 0, median: 0, min: 0, max: 0, std: 0 };
    let sum = 0, min = -1, max = 0;
    for (let v = 0; v < 256; v++) if (hist[v]) { if (min < 0) min = v; max = v; sum += v * hist[v]; }
    const mean = sum / counted;
    let acc = 0, median = 0, varSum = 0;
    for (let v = 0, found = false; v < 256; v++) { acc += hist[v]; if (!found && acc >= counted / 2) { median = v; found = true; } varSum += hist[v] * (v - mean) ** 2; }
    return { mean, median, min, max, std: Math.sqrt(varSum / counted) };
  };
  const stats = { r: stat(H.r), g: stat(H.g), b: stat(H.b), l: stat(H.l) };
  return {
    ...H, stats, pixels: n, counted, unique,
    alpha: { transparent, partial, opaque: n - transparent - partial },
    clipping: { shadows: counted ? clipLo / counted : 0, highlights: counted ? clipHi / counted : 0 },
    average: [Math.round(stats.r.mean), Math.round(stats.g.mean), Math.round(stats.b.mean)],
  };
}

export function histogramCsv(a) {
  const rows = ['value,red,green,blue,luminance'];
  for (let v = 0; v < 256; v++) rows.push(`${v},${a.r[v]},${a.g[v]},${a.b[v]},${a.l[v]}`);
  return rows.join('\n') + '\n';
}
