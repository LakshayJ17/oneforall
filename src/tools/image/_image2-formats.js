// Decoders for TIFF (UTIF), PSD (ag-psd) and TGA (own), plus a multi-page TIFF encoder (own).
import { makeCanvas } from '../../ui.js';

const ascii = (u8, o, n) => String.fromCharCode(...u8.subarray(o, o + n));
export const isTiff = (u8) => (u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42 && u8[3] === 0) || (u8[0] === 0x4d && u8[1] === 0x4d && u8[2] === 0 && u8[3] === 42);
export const isPsd = (u8) => ascii(u8, 0, 4) === '8BPS';
export const isTga = (name) => /\.(tga|icb|vda|vst)$/i.test(name || '');

export function rgbaToCanvas(rgba, w, h) {
  const c = makeCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h), 0, 0);
  return c;
}

/** Decode every page of a TIFF. Returns [{ canvas, w, h, note }]. */
export async function decodeTiff(buf) {
  const mod = await import('utif');
  const UTIF = mod.default || mod;
  const ifds = UTIF.decode(buf);
  const pages = [];
  for (const ifd of ifds) {
    try {
      UTIF.decodeImage(buf, ifd, ifds);
      if (!ifd.width || !ifd.height) continue;
      const rgba = UTIF.toRGBA8(ifd);
      const reduced = ifd.t254 && (ifd.t254[0] & 1);
      pages.push({ canvas: rgbaToCanvas(rgba, ifd.width, ifd.height), w: ifd.width, h: ifd.height, note: reduced ? 'reduced-resolution copy' : '' });
    } catch (e) {
      pages.push({ error: e.message || String(e) });
    }
  }
  const ok = pages.filter((p) => p.canvas);
  if (!ok.length) throw new Error(pages.length ? `Could not decode this TIFF: ${pages[0].error || 'unsupported compression'}.` : 'No images found in this TIFF.');
  return ok;
}

const BLEND = { normal: 'source-over', 'pass through': 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten',
  'color dodge': 'color-dodge', 'color burn': 'color-burn', 'hard light': 'hard-light', 'soft light': 'soft-light', difference: 'difference', exclusion: 'exclusion',
  hue: 'hue', saturation: 'saturation', color: 'color', luminosity: 'luminosity' };

/** Decode a PSD. Returns { composite (canvas), w, h, layers: [{ name, canvas, left, top, hidden }], composedFromLayers }. */
export async function decodePsd(buf) {
  const { readPsd } = await import('ag-psd');
  let psd;
  try { psd = readPsd(buf, { skipThumbnail: true, useImageData: false }); } catch (e) { throw new Error(`Could not read this PSD: ${e.message || e}`); }
  const W = psd.width, H = psd.height;
  const layers = [];
  const walk = (nodes, hiddenParent) => {
    for (const n of nodes || []) {
      if (n.children) walk(n.children, hiddenParent || n.hidden);
      else if (n.canvas) layers.push({ name: n.name || 'Layer', canvas: n.canvas, left: n.left || 0, top: n.top || 0, hidden: !!(hiddenParent || n.hidden), opacity: n.opacity ?? 1, blend: n.blendMode || 'normal' });
    }
  };
  walk(psd.children, false);
  let composite = psd.canvas || null;
  let composedFromLayers = false;
  if (!composite || isBlank(composite) || (layers.length && isUniform(composite))) {
    composite = makeCanvas(W, H);
    const ctx = composite.getContext('2d');
    const draw = (nodes, hiddenParent, groupOpacity) => {
      for (const n of nodes || []) {
        if (hiddenParent || n.hidden) continue;
        if (n.children) { draw(n.children, false, groupOpacity * (n.opacity ?? 1)); continue; }
        if (!n.canvas) continue;
        ctx.globalAlpha = groupOpacity * (n.opacity ?? 1);
        ctx.globalCompositeOperation = BLEND[n.blendMode] || 'source-over';
        ctx.drawImage(n.canvas, n.left || 0, n.top || 0);
      }
    };
    draw(psd.children, false, 1);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    composedFromLayers = true;
  }
  return { composite, w: W, h: H, layers, composedFromLayers };
}

/** True if every sampled pixel is identical (e.g. the solid black/white placeholder some apps save instead of a composite). */
function isUniform(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 4; i < d.length; i += 4 * 89) if (d[i] !== d[0] || d[i + 1] !== d[1] || d[i + 2] !== d[2] || d[i + 3] !== d[3]) return false;
  return true;
}

function isBlank(c) {
  if (!c.width || !c.height) return true;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4 * 97) if (d[i] !== 0) return false;
  return true;
}

/** Decode a TGA (types 1,2,3 uncompressed and 9,10,11 RLE; 8/15/16/24/32 bit). Returns { canvas, w, h }. */
export function decodeTga(u8) {
  if (u8.length < 18) throw new Error('This TGA file is too small.');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const idLen = u8[0], cmapType = u8[1], type = u8[2];
  const cmapStart = dv.getUint16(3, true), cmapLen = dv.getUint16(5, true), cmapDepth = u8[7];
  const w = dv.getUint16(12, true), h = dv.getUint16(14, true), bpp = u8[16], desc = u8[17];
  if (![1, 2, 3, 9, 10, 11].includes(type)) throw new Error(`Unsupported TGA image type ${type}.`);
  if (!w || !h) throw new Error('This TGA has no image data.');
  const rle = type >= 9;
  const base = type & 7; // 1 = color-mapped, 2 = truecolor, 3 = grayscale
  let p = 18 + idLen;
  let cmap = null;
  if (cmapType === 1) {
    const eb = Math.ceil(cmapDepth / 8);
    cmap = [];
    for (let i = 0; i < cmapLen; i++) { cmap.push(readPixel(u8, p, cmapDepth)); p += eb; }
  }
  const bytes = Math.ceil(bpp / 8);
  const n = w * h;
  const px = new Uint8ClampedArray(n * 4);
  const put = (i, src) => {
    let c;
    if (base === 1) c = (cmap && cmap[readIndex(u8, src, bytes) - cmapStart]) || [0, 0, 0, 255];
    else if (base === 3) { const g = u8[src]; c = [g, g, g, bytes === 2 ? u8[src + 1] : 255]; }
    else c = readPixel(u8, src, bpp);
    px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = c[3];
  };
  let i = 0;
  if (!rle) {
    if (p + n * bytes > u8.length) throw new Error('This TGA file is truncated.');
    for (; i < n; i++, p += bytes) put(i, p);
  } else {
    while (i < n && p < u8.length) {
      const hdr = u8[p++];
      const count = (hdr & 0x7f) + 1;
      if (hdr & 0x80) { for (let k = 0; k < count && i < n; k++) put(i++, p); p += bytes; }
      else { for (let k = 0; k < count && i < n; k++, p += bytes) put(i++, p); }
    }
    if (i < n) throw new Error('This TGA file is truncated.');
  }
  // Alpha: if the descriptor declares no alpha bits for 32-bit, treat as opaque.
  const alphaBits = desc & 0x0f;
  if ((bpp === 32 && alphaBits === 0) || (bpp === 16 && alphaBits === 0)) for (let k = 3; k < px.length; k += 4) px[k] = 255;
  // Orientation: bit 5 = top-to-bottom, bit 4 = right-to-left. Default TGA is bottom-up.
  const topDown = !!(desc & 0x20), rtl = !!(desc & 0x10);
  let out = px;
  if (!topDown || rtl) {
    out = new Uint8ClampedArray(px.length);
    for (let y = 0; y < h; y++) {
      const sy = topDown ? y : h - 1 - y;
      for (let x = 0; x < w; x++) {
        const sx = rtl ? w - 1 - x : x;
        const s = (sy * w + sx) * 4, d = (y * w + x) * 4;
        out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2]; out[d + 3] = px[s + 3];
      }
    }
  }
  return { canvas: rgbaToCanvas(new Uint8Array(out.buffer), w, h), w, h };
}
function readIndex(u8, p, bytes) { return bytes === 1 ? u8[p] : u8[p] | (u8[p + 1] << 8); }
function readPixel(u8, p, depth) {
  if (depth === 32) return [u8[p + 2], u8[p + 1], u8[p], u8[p + 3]];
  if (depth === 24) return [u8[p + 2], u8[p + 1], u8[p], 255];
  if (depth === 15 || depth === 16) {
    const v = u8[p] | (u8[p + 1] << 8);
    const r = (v >> 10) & 31, g = (v >> 5) & 31, b = v & 31;
    return [(r << 3) | (r >> 2), (g << 3) | (g >> 2), (b << 3) | (b >> 2), depth === 16 ? (v & 0x8000 ? 255 : 0) : 255];
  }
  const g = u8[p];
  return [g, g, g, 255];
}

/**
 * Encode canvases as one (multi-page) baseline TIFF, RGB or RGBA (unassociated alpha), 8-bit, single strip.
 * compression: 'none' | 'deflate' (zlib, TIFF compression 8 — lossless).
 */
export async function encodeTiff(canvases, { compression = 'deflate', dpi = 72 } = {}) {
  const pages = [];
  for (const c of canvases) {
    const w = c.width, h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let alpha = false;
    for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) { alpha = true; break; }
    const spp = alpha ? 4 : 3;
    let raw = new Uint8Array(w * h * spp);
    if (alpha) raw.set(d);
    else for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { raw[j] = d[i]; raw[j + 1] = d[i + 1]; raw[j + 2] = d[i + 2]; }
    let comp = 1;
    if (compression === 'deflate' && typeof CompressionStream !== 'undefined') {
      raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      comp = 8;
    }
    pages.push({ w, h, spp, data: raw, comp });
  }
  // Layout: header | for each page: data, bps[], xres, yres, software, IFD.
  const software = 'OneForAll\0';
  const chunks = [];
  let offset = 8;
  const header = new Uint8Array(8);
  const hdv = new DataView(header.buffer);
  header[0] = 0x49; header[1] = 0x49; hdv.setUint16(2, 42, true);
  chunks.push(header);
  const ifdOffsets = [];
  const ifdPatches = [];
  const pad = () => { if (offset & 1) { chunks.push(new Uint8Array(1)); offset++; } };
  for (const pg of pages) {
    const dataOff = offset; chunks.push(pg.data); offset += pg.data.length; pad();
    const bpsOff = offset; const bps = new Uint8Array(pg.spp * 2); const bdv = new DataView(bps.buffer); for (let i = 0; i < pg.spp; i++) bdv.setUint16(i * 2, 8, true); chunks.push(bps); offset += bps.length;
    const resOff = offset; const res = new Uint8Array(16); const rdv = new DataView(res.buffer); rdv.setUint32(0, dpi, true); rdv.setUint32(4, 1, true); rdv.setUint32(8, dpi, true); rdv.setUint32(12, 1, true); chunks.push(res); offset += 16;
    const swOff = offset; const sw = new TextEncoder().encode(software); chunks.push(sw); offset += sw.length; pad();
    const entries = [
      [256, 4, 1, pg.w], [257, 4, 1, pg.h], [258, 3, pg.spp, bpsOff], [259, 3, 1, pg.comp], [262, 3, 1, 2],
      [273, 4, 1, dataOff], [277, 3, 1, pg.spp], [278, 4, 1, pg.h], [279, 4, 1, pg.data.length],
      [282, 5, 1, resOff], [283, 5, 1, resOff + 8], [284, 3, 1, 1], [296, 3, 1, 2], [305, 2, sw.length, swOff],
    ];
    if (pg.spp === 4) entries.push([338, 3, 1, 2]);
    const ifd = new Uint8Array(2 + entries.length * 12 + 4);
    const idv = new DataView(ifd.buffer);
    idv.setUint16(0, entries.length, true);
    entries.forEach(([tag, type, count, val], i) => {
      const o = 2 + i * 12;
      idv.setUint16(o, tag, true); idv.setUint16(o + 2, type, true); idv.setUint32(o + 4, count, true);
      const inline = (type === 3 && count <= 2) || (type === 4 && count === 1);
      if (type === 3 && inline && count === 1) idv.setUint16(o + 8, val, true);
      else if (type === 3 && count === 2 && tag !== 258) idv.setUint16(o + 8, val, true);
      else if (tag === 258 && count <= 2) { idv.setUint16(o + 8, 8, true); if (count === 2) idv.setUint16(o + 10, 8, true); }
      else idv.setUint32(o + 8, val, true);
    });
    ifdOffsets.push(offset);
    ifdPatches.push({ view: idv, at: 2 + entries.length * 12 });
    chunks.push(ifd); offset += ifd.length; pad();
  }
  hdv.setUint32(4, ifdOffsets[0], true);
  ifdPatches.forEach((p, i) => p.view.setUint32(p.at, ifdOffsets[i + 1] || 0, true));
  return new Blob(chunks, { type: 'image/tiff' });
}
