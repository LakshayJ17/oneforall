// Helpers shared by the pdf3 tools (edit, redact, header/footer, OCR, flatten...).
import './_pdf3.css';
import { canEncode, hexToRgb } from './_pdf1-place.js';

export { canEncode, hexToRgb };

/**
 * Coordinate frame of a page *as displayed* (CropBox with /Rotate applied).
 * Visible coordinates: origin bottom-left of the displayed page, units = PDF points.
 * `matrix` is the cm operator that maps visible coordinates → unrotated user space.
 */
export function visibleFrame(page) {
  const box = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const w = box.width;
  const hh = box.height;
  const swap = rot === 90 || rot === 270;
  let m;
  if (rot === 90) m = [0, 1, -1, 0, w, 0];
  else if (rot === 180) m = [-1, 0, 0, -1, w, hh];
  else if (rot === 270) m = [0, -1, 1, 0, 0, hh];
  else m = [1, 0, 0, 1, 0, 0];
  m[4] += box.x;
  m[5] += box.y;
  return { W: swap ? hh : w, H: swap ? w : hh, rot, box, matrix: m };
}

/**
 * Run `draw()` with the page's coordinate system switched to visible coordinates
 * (bottom-left origin of the page as displayed). Everything drawn inside reads upright.
 */
export async function drawInVisibleFrame(lib, page, draw) {
  const { pushGraphicsState, popGraphicsState, concatTransformationMatrix } = lib;
  const f = visibleFrame(page);
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...f.matrix));
  try { return await draw(f); } finally { page.pushOperators(popGraphicsState()); }
}

/** Standard fonts offered by pdf3 tools: key → { std (StandardFonts key), css }. */
export const STD_FONTS = {
  Helvetica: { std: 'Helvetica', css: 'Helvetica, Arial, sans-serif', label: 'Helvetica' },
  HelveticaBold: { std: 'HelveticaBold', css: 'Helvetica, Arial, sans-serif', weight: 'bold', label: 'Helvetica Bold' },
  TimesRoman: { std: 'TimesRoman', css: "'Times New Roman', Times, serif", label: 'Times' },
  TimesRomanBold: { std: 'TimesRomanBold', css: "'Times New Roman', Times, serif", weight: 'bold', label: 'Times Bold' },
  Courier: { std: 'Courier', css: "'Courier New', Courier, monospace", label: 'Courier' },
  CourierBold: { std: 'CourierBold', css: "'Courier New', Courier, monospace", weight: 'bold', label: 'Courier Bold' },
};
export const FONT_OPTIONS = Object.entries(STD_FONTS).map(([k, v]) => [k, v.label]);

/** Embeds standard fonts on demand (one embed per font per document). */
export function fontCache(lib, doc) {
  const cache = new Map();
  return async (key) => {
    const k = STD_FONTS[key] ? key : 'Helvetica';
    if (!cache.has(k)) cache.set(k, doc.embedFont(lib.StandardFonts[STD_FONTS[k].std]));
    return cache.get(k);
  };
}

/** Baseline offset from the top of a text line, as a fraction of the font size (shared by preview and output). */
export const ASCENT = 0.8;
export const LINE_HEIGHT = 1.2;

let measureCtx;
/** Width in points of `text` in a standard font at `size` (canvas measurement, matches the on-screen preview). */
export function measureText(text, fontKey, size) {
  measureCtx ||= document.createElement('canvas').getContext('2d');
  const f = STD_FONTS[fontKey] || STD_FONTS.Helvetica;
  measureCtx.font = `${f.weight || 'normal'} ${size}px ${f.css}`;
  return measureCtx.measureText(text).width;
}

/**
 * Render lines of text to a PNG (for scripts the standard PDF fonts can't encode).
 * Returns { bytes, w, h } where w/h are in points; the first baseline sits at ASCENT*size from the top.
 */
export async function textToPng(lines, { fontKey = 'Helvetica', size = 12, color = '#000000', scale = 4, align = 'left' } = {}) {
  const f = STD_FONTS[fontKey] || STD_FONTS.Helvetica;
  const font = `${f.weight || 'normal'} ${size * scale}px ${f.css}`;
  const c = document.createElement('canvas');
  let ctx = c.getContext('2d');
  ctx.font = font;
  const wPx = Math.max(1, ...lines.map((l) => Math.ceil(ctx.measureText(l).width)));
  const hPx = Math.ceil(size * scale * (LINE_HEIGHT * (lines.length - 1) + 1.05));
  c.width = wPx + 2;
  c.height = hPx;
  ctx = c.getContext('2d');
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  lines.forEach((l, i) => {
    const lw = ctx.measureText(l).width;
    const x = align === 'right' ? wPx - lw : align === 'center' ? (wPx - lw) / 2 : 0;
    ctx.fillText(l, x + 1, size * scale * (ASCENT + i * LINE_HEIGHT));
  });
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width / scale, h: c.height / scale };
}

/**
 * Draw (possibly multi-line) text at visible top-left (x, top) inside a visible frame.
 * Uses real PDF text when the font can encode it, else an embedded PNG.
 * Returns the drawn width in points.
 */
export async function drawTextBlock(lib, doc, page, getFont, { text, x, top, H, size, fontKey = 'Helvetica', color = '#000000', align = 'left', opacity = 1 }) {
  const lines = String(text).split(/\r?\n/);
  const font = await getFont(fontKey);
  if (canEncode(font, lines.join(''))) {
    let maxW = 0;
    const widths = lines.map((l) => font.widthOfTextAtSize(l, size));
    maxW = Math.max(0, ...widths);
    lines.forEach((l, i) => {
      if (!l) return;
      const lw = widths[i];
      const dx = align === 'right' ? -lw : align === 'center' ? -lw / 2 : 0;
      page.drawText(l, { x: x + dx, y: H - (top + size * (ASCENT + i * LINE_HEIGHT)), size, font, color: hexToRgb(lib.rgb, color), opacity });
    });
    return maxW;
  }
  const png = await textToPng(lines, { fontKey, size, color, align });
  const img = await doc.embedPng(png.bytes);
  const dx = align === 'right' ? -png.w : align === 'center' ? -png.w / 2 : 0;
  page.drawImage(img, { x: x + dx, y: H - top - png.h, width: png.w, height: png.h, opacity });
  return png.w;
}

/** Render a pdf.js page to a canvas at `scale`, with optional extra rotation. */
export async function renderPdfjsPage(page, scale) {
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(vp.width));
  c.height = Math.max(1, Math.floor(vp.height));
  const ctx = c.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvas: c, canvasContext: ctx, viewport: vp }).promise;
  return c;
}

/** canvas → Uint8Array of JPEG/PNG bytes */
export async function canvasBytes(canvas, type = 'image/jpeg', quality = 0.92) {
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image.'))), type, quality));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Clone the info dictionary fields we care about. */
export function copyInfo(src, dst) {
  const g = (fn) => { try { return fn(); } catch { return undefined; } };
  const t = g(() => src.getTitle()); if (t) dst.setTitle(t);
  const a = g(() => src.getAuthor()); if (a) dst.setAuthor(a);
  const s = g(() => src.getSubject()); if (s) dst.setSubject(s);
  const k = g(() => src.getKeywords()); if (k) dst.setKeywords([k]);
  const c = g(() => src.getCreator()); if (c) dst.setCreator(c);
}

/** Lightweight pointer drag helper. onMove(dx, dy, e) in client px. */
export function dragPointer(e, onMove, onUp) {
  const sx = e.clientX;
  const sy = e.clientY;
  const target = e.currentTarget;
  try { target.setPointerCapture && target.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  const move = (ev) => { ev.preventDefault(); onMove(ev.clientX - sx, ev.clientY - sy, ev); };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    onUp && onUp(ev);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

/** Drop null/false entries (replaceChildren renders null as text). */
export const nn = (...xs) => xs.flat().filter((x) => x != null && x !== false);
