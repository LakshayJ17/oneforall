// Image helpers shared by the Image tools (decode, encode to many formats, naming).
import { baseName, canvasToBlob, makeCanvas } from '../../ui.js';
import './_image.css';

export const IMAGE_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.svg,.ico,.tif,.tiff,.heic,.heif';
export const RASTER_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.ico';

export const isSvg = (f) => /\.svg$/i.test(f.name || '') || /svg/i.test(f.type || '');

/**
 * Parse an SVG's intrinsic size (width/height attributes, else viewBox, else 300×150)
 * and return { text, width, height } with explicit width/height set on the root so it rasterizes reliably.
 * Pass `width` to render at a specific pixel width (vector-sharp at any size).
 */
export async function prepareSvg(file, width) {
  const text = await file.text();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error(`"${file.name}" is not a valid SVG file.`);
  const num = (v) => { const m = /^\s*([\d.]+)\s*(px)?\s*$/.exec(v || ''); return m ? parseFloat(m[1]) : null; };
  let w = num(svg.getAttribute('width')), h = num(svg.getAttribute('height'));
  const vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const hasVB = vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0;
  if (!w && !h && hasVB) { w = vb[2]; h = vb[3]; }
  else if (w && !h) h = hasVB ? (w * vb[3]) / vb[2] : 150;
  else if (h && !w) w = hasVB ? (h * vb[2]) / vb[3] : 300;
  if (!w || !h) { w = 300; h = 150; }
  if (!hasVB) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  if (width) { h = (h * width) / w; w = width; }
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  if (!svg.getAttribute('preserveAspectRatio')) svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return { text: new XMLSerializer().serializeToString(doc), width: w, height: h };
}

/** Rasterize an SVG file at a given pixel width (default: intrinsic size). */
export async function decodeSvg(file, width) {
  const { text, width: w, height: h } = await prepareSvg(file, width);
  const blob = new Blob([text], { type: 'image/svg+xml' });
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => { URL.revokeObjectURL(url); resolve(el); };
    el.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not render "${file.name}". SVGs that reference external files or fonts may not render.`)); };
    el.src = url;
  });
  const c = makeCanvas(w, h);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { src: c, width: c.width, height: c.height, close: () => {} };
}

const isHeic = (f) => /\.(heic|heif)$/i.test(f.name || '') || /image\/hei[cf]/i.test(f.type || '');

/**
 * Decode a File/Blob into a drawable source with EXIF orientation applied.
 * Returns { src (ImageBitmap|HTMLImageElement), width, height, close() }.
 */
export async function decode(file) {
  if (isSvg(file)) return decodeSvg(file);
  let blob = file;
  if (isHeic(file)) blob = await heicToBlob(file, 'image/png');
  if (typeof createImageBitmap === 'function' && !/svg/i.test(blob.type || '')) {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      return { src: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch { /* fall back to <img> */ }
  }
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => { URL.revokeObjectURL(url); resolve(el); };
    el.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not read "${file.name || 'image'}". The format may not be supported by your browser.`)); };
    el.src = url;
  });
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error(`"${file.name || 'image'}" has no intrinsic size.`);
  return { src: img, width: w, height: h, close: () => {} };
}

/** Convert HEIC/HEIF to a PNG/JPEG blob (lazy-loads heic2any). */
export async function heicToBlob(file, toType = 'image/jpeg', quality = 0.92) {
  const mod = await import('heic2any');
  const heic2any = mod.default || mod;
  let out;
  try {
    out = await heic2any({ blob: file, toType, quality });
  } catch (e) {
    const m = (e && (e.message || e.code)) || String(e);
    throw new Error(`Could not decode HEIC "${file.name}": ${m}`);
  }
  return Array.isArray(out) ? out[0] : out;
}

/** Draw a decoded image into a new canvas of size w×h (optional background). */
export function drawScaled(dec, w, h, background) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Step down in halves for large reductions → noticeably sharper results.
  let src = dec.src, sw = dec.width, sh = dec.height;
  while (sw / 2 > c.width && sh / 2 > c.height) {
    const tmp = makeCanvas(Math.round(sw / 2), Math.round(sh / 2));
    const tctx = tmp.getContext('2d');
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(src, 0, 0, sw, sh, 0, 0, tmp.width, tmp.height);
    src = tmp; sw = tmp.width; sh = tmp.height;
  }
  ctx.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** Copy canvas onto a white (or given) background — for formats without alpha. */
export function flatten(canvas, color = '#ffffff') {
  const c = makeCanvas(canvas.width, canvas.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, 0, 0);
  return c;
}

/* ---------------------------- Formats ---------------------------- */

export const FORMATS = {
  jpg: { label: 'JPG', mime: 'image/jpeg', ext: 'jpg', lossy: true, alpha: false },
  png: { label: 'PNG', mime: 'image/png', ext: 'png', lossy: false, alpha: true },
  webp: { label: 'WEBP', mime: 'image/webp', ext: 'webp', lossy: true, alpha: true },
  avif: { label: 'AVIF', mime: 'image/avif', ext: 'avif', lossy: true, alpha: true },
  bmp: { label: 'BMP', mime: 'image/bmp', ext: 'bmp', lossy: false, alpha: true },
  gif: { label: 'GIF', mime: 'image/gif', ext: 'gif', lossy: false, alpha: true },
  ico: { label: 'ICO', mime: 'image/x-icon', ext: 'ico', lossy: false, alpha: true },
};

const support = {};
/** Feature-detect whether canvas.toBlob can encode a MIME type. */
export async function canEncode(mime) {
  if (mime in support) return support[mime];
  const c = makeCanvas(2, 2);
  c.getContext('2d').fillRect(0, 0, 1, 1);
  support[mime] = await new Promise((res) => c.toBlob((b) => res(!!b && b.type === mime), mime, 0.8));
  return support[mime];
}

/** Map a file to our format key (by MIME, then extension). */
export function formatOf(file) {
  const t = (file.type || '').toLowerCase();
  const e = (file.name || '').split('.').pop().toLowerCase();
  if (t === 'image/jpeg' || e === 'jpg' || e === 'jpeg') return 'jpg';
  if (t === 'image/png' || e === 'png') return 'png';
  if (t === 'image/webp' || e === 'webp') return 'webp';
  if (t === 'image/avif' || e === 'avif') return 'avif';
  if (t === 'image/gif' || e === 'gif') return 'gif';
  if (t === 'image/bmp' || e === 'bmp') return 'bmp';
  if (e === 'ico' || t.includes('icon')) return 'ico';
  return null;
}

/** Encode a canvas to any supported format. quality in 0..1. */
export async function encode(canvas, fmt, quality = 0.9, { background = '#ffffff' } = {}) {
  const f = FORMATS[fmt];
  if (!f) throw new Error(`Unknown format ${fmt}`);
  if (fmt === 'jpg') return canvasToBlob(flatten(canvas, background), 'image/jpeg', quality);
  if (fmt === 'png') return canvasToBlob(canvas, 'image/png');
  if (fmt === 'webp' || fmt === 'avif') {
    if (!(await canEncode(f.mime))) throw new Error(`Your browser cannot encode ${f.label}. Try Chrome, Edge or Firefox, or pick another format.`);
    return canvasToBlob(canvas, f.mime, quality);
  }
  if (fmt === 'bmp') return encodeBMP(canvas);
  if (fmt === 'gif') return encodeGIF([{ canvas, delay: 0 }], { loop: -1 });
  if (fmt === 'ico') return encodeICO([canvas]);
  throw new Error(`Unsupported format ${fmt}`);
}

/** 32-bit BGRA BMP if the image has transparency, otherwise 24-bit BGR. */
export function encodeBMP(canvas) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let alpha = false;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { alpha = true; break; }
  const bpp = alpha ? 32 : 24;
  const rowSize = Math.ceil((bpp * w) / 32) * 4;
  const headerSize = alpha ? 108 : 40; // BITMAPV4HEADER carries channel masks for alpha
  const offset = 14 + headerSize;
  const size = offset + rowSize * h;
  const buf = new ArrayBuffer(size);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  dv.setUint8(0, 0x42); dv.setUint8(1, 0x4d);
  dv.setUint32(2, size, true);
  dv.setUint32(10, offset, true);
  dv.setUint32(14, headerSize, true);
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true); // bottom-up
  dv.setUint16(26, 1, true);
  dv.setUint16(28, bpp, true);
  dv.setUint32(30, alpha ? 3 : 0, true); // BI_BITFIELDS : BI_RGB
  dv.setUint32(34, rowSize * h, true);
  dv.setInt32(38, 2835, true); dv.setInt32(42, 2835, true); // 72 DPI
  if (alpha) {
    dv.setUint32(54, 0x00ff0000, true); // R mask
    dv.setUint32(58, 0x0000ff00, true); // G
    dv.setUint32(62, 0x000000ff, true); // B
    dv.setUint32(66, 0xff000000, true); // A
    dv.setUint32(70, 0x73524742, true); // 'sRGB'
  }
  for (let y = 0; y < h; y++) {
    let p = offset + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      u8[p++] = data[i + 2]; u8[p++] = data[i + 1]; u8[p++] = data[i];
      if (alpha) u8[p++] = data[i + 3];
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/**
 * Animated (or single-frame) GIF via gifenc.
 * frames: [{ canvas, delay(ms) }] — all frames must share the same size.
 * loop: 0 = forever, -1 = play once, n = repeat n times.
 */
export async function encodeGIF(frames, { loop = 0, onProgress } = {}) {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const gif = GIFEncoder();
  const w = frames[0].canvas.width, h = frames[0].canvas.height;
  for (let i = 0; i < frames.length; i++) {
    const { canvas, delay = 100 } = frames[i];
    const { data } = canvas.getContext('2d').getImageData(0, 0, w, h);
    let hasAlpha = false;
    for (let j = 3; j < data.length; j += 4) if (data[j] < 128) { hasAlpha = true; break; }
    const format = hasAlpha ? 'rgba4444' : 'rgb565';
    const palette = quantize(data, 256, { format, oneBitAlpha: hasAlpha });
    const index = applyPalette(data, palette, format);
    const opts = { palette, delay, repeat: loop };
    if (hasAlpha) {
      const ti = palette.findIndex((p) => p[3] === 0);
      if (ti >= 0) { opts.transparent = true; opts.transparentIndex = ti; opts.dispose = 2; }
    }
    gif.writeFrame(index, w, h, opts);
    onProgress && onProgress((i + 1) / frames.length);
    if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: 'image/gif' });
}

/** ICO container holding PNG-encoded images (Vista+ format, supported everywhere today). */
export async function encodeICO(canvases) {
  const pngs = await Promise.all(canvases.map(async (c) => new Uint8Array(await (await canvasToBlob(c, 'image/png')).arrayBuffer())));
  const n = pngs.length;
  const headerSize = 6 + 16 * n;
  const total = headerSize + pngs.reduce((s, p) => s + p.length, 0);
  const buf = new Uint8Array(total);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, 0, true); dv.setUint16(2, 1, true); dv.setUint16(4, n, true);
  let off = headerSize;
  canvases.forEach((c, i) => {
    const e = 6 + 16 * i;
    buf[e] = c.width >= 256 ? 0 : c.width;
    buf[e + 1] = c.height >= 256 ? 0 : c.height;
    buf[e + 2] = 0; buf[e + 3] = 0;
    dv.setUint16(e + 4, 1, true);
    dv.setUint16(e + 6, 32, true);
    dv.setUint32(e + 8, pngs[i].length, true);
    dv.setUint32(e + 12, off, true);
    buf.set(pngs[i], off);
    off += pngs[i].length;
  });
  return new Blob([buf], { type: 'image/x-icon' });
}

/** Output filename helper: "photo.jpg" + "webp" → "photo.webp" (with optional suffix). */
export function outName(file, ext, suffix = '') {
  return `${baseName(file.name || 'image')}${suffix}.${ext}`;
}

/** Fit w×h inside maxW×maxH (either may be 0/null = unbounded), never upscaling. */
export function fitWithin(w, h, maxW, maxH) {
  let s = 1;
  if (maxW && w > maxW) s = Math.min(s, maxW / w);
  if (maxH && h > maxH) s = Math.min(s, maxH / h);
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

/** Describe a file's dimensions for fileList(describe). */
export async function describeDims(file) {
  if (isHeic(file)) return 'HEIC';
  try {
    const d = await decode(file);
    d.close();
    return `${d.width}×${d.height}`;
  } catch { return ''; }
}

/** Copy text to clipboard with a button feedback. */
export async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); } finally { ta.remove(); }
  }
  if (btn) {
    const label = btn.querySelector('.ofa-img-copylabel') || btn;
    const old = label.textContent;
    label.textContent = 'Copied!';
    setTimeout(() => { label.textContent = old; }, 1200);
  }
}

/** Format list for selects, filtered to what the browser can encode. */
export async function availableFormats(keys = Object.keys(FORMATS)) {
  const out = [];
  for (const k of keys) {
    const f = FORMATS[k];
    if ((k === 'webp' || k === 'avif') && !(await canEncode(f.mime))) continue;
    out.push([k, f.label]);
  }
  return out;
}

/** Check for any transparent pixel (sampled). */
export function hasTransparency(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}
