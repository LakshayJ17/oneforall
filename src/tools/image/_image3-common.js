// Shared DOM helpers for the third image batch (prefix .i3-).
import { h, icon, select, slider, field, canvasToBlob, makeCanvas, baseName } from '../../ui.js';
import { FORMATS, encode, availableFormats, copyText } from './_image-lib.js';
import { fileToCanvas } from './_image2-common.js';
import { encodeJpeg } from './_compress-codecs.js';
import './_image3.css';

/** Decode many files into canvases, reporting progress. Files that fail are reported, not fatal (unless all fail). */
export async function loadAll(files, { maxPixels = 40e6, onProgress } = {}) {
  const out = [], failed = [];
  for (let i = 0; i < files.length; i++) {
    onProgress && onProgress(i, files.length, files[i]);
    try { out.push({ file: files[i], canvas: await fileToCanvas(files[i], maxPixels) }); } catch (e) { failed.push(files[i].name); console.warn(e); }
  }
  if (!out.length) throw new Error(failed.length ? `Could not read ${failed.join(', ')}. Use JPG, PNG, WebP, GIF, BMP, AVIF or HEIC images.` : 'No images.');
  out.failed = failed;
  return out;
}

/** Rounded-rectangle path. r: number or [tl, tr, br, bl]. */
export function rrect(ctx, x, y, w, hh, r = 0) {
  let [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  const lim = Math.min(w, hh) / 2;
  tl = Math.min(Math.max(0, tl), lim); tr = Math.min(Math.max(0, tr), lim); br = Math.min(Math.max(0, br), lim); bl = Math.min(Math.max(0, bl), lim);
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y); ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + hh - br); ctx.arcTo(x + w, y + hh, x + w - br, y + hh, br);
  ctx.lineTo(x + bl, y + hh); ctx.arcTo(x, y + hh, x, y + hh - bl, bl);
  ctx.lineTo(x, y + tl); ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

/** Draw `src` to cover the w×h box at (x,y) (centre-cropped; fx/fy 0..1 choose the focal point, zoom ≥ 1). */
export function drawCover(ctx, src, x, y, w, hh, { fx = 0.5, fy = 0.5, zoom = 1 } = {}) {
  const s = Math.max(w / src.width, hh / src.height) * zoom;
  const sw = w / s, sh = hh / s;
  const sx = Math.min(Math.max(0, src.width * fx - sw / 2), src.width - sw), sy = Math.min(Math.max(0, src.height * fy - sh / 2), src.height - sh);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, sx, sy, sw, sh, x, y, w, hh);
}
export function drawContain(ctx, src, x, y, w, hh) {
  const s = Math.min(w / src.width, hh / src.height);
  const dw = src.width * s, dh = src.height * s;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, x + (w - dw) / 2, y + (hh - dh) / 2, dw, dh);
}

/** High-quality downscale (halving steps) of a canvas to w×h. */
export function scaleCanvas(src, w, hh) {
  w = Math.max(1, Math.round(w)); hh = Math.max(1, Math.round(hh));
  let cur = src;
  while (cur.width / 2 > w && cur.height / 2 > hh) {
    const t = makeCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2));
    const c = t.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, t.width, t.height);
    cur = t;
  }
  const out = makeCanvas(w, hh);
  const ctx = out.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, w, hh);
  return out;
}

/** Output encoder shared by the batch: MozJPEG for JPG, browser PNG, browser WebP. */
export async function encodeOut(canvas, fmt, quality = 0.92, background = '#ffffff') {
  if (fmt === 'jpg') return encodeJpeg(canvas, quality, background);
  return encode(canvas, fmt, quality, { background });
}
export const extOf = (fmt) => FORMATS[fmt].ext;
export const stem = (file) => baseName(file.name || 'image');

/** Format (+ quality) controls bound to st.format / st.quality. Returns [formatField, qualityField]. */
export async function formatControls(st, { keys = ['png', 'jpg', 'webp'], onChange } = {}) {
  const formats = await availableFormats(keys);
  if (!formats.some(([k]) => k === st.format)) st.format = formats[0][0];
  const q = field('Quality', slider(Math.round((st.quality ?? 0.92) * 100), { min: 40, max: 100, onChange: (v) => { st.quality = v / 100; onChange && onChange(); }, format: (v) => `${v}%` }));
  const sync = () => { q.hidden = !FORMATS[st.format].lossy; };
  const f = field('Format', select(formats, st.format, (v) => { st.format = v; sync(); onChange && onChange(); }));
  sync();
  return [f, q];
}

/** Run at most once per animation frame. */
export function rafThrottle(fn) {
  let queued = false;
  return (...a) => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fn(...a); }); };
}

/** A clickable colour swatch button. */
export function swatch(color, { title, onclick, active = false, size = 28 } = {}) {
  return h('button', { type: 'button', class: 'i3-swatch' + (active ? ' active' : ''), title: title || color, 'aria-label': title || color, onclick,
    style: { '--sw': color, width: `${size}px`, height: `${size}px` } });
}

export async function canvasPng(canvas) { return canvasToBlob(canvas, 'image/png'); }

/** Pointer drag helper with capture. handlers: { down(e) → truthy to start, move(e), up(e) } */
export function drag(el, { down, move, up }) {
  let active = false;
  const onDown = (e) => { if (e.button > 0) return; if (down(e) === false) return; active = true; try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } e.preventDefault(); };
  const onMove = (e) => { if (active) move && move(e); };
  const onUp = (e) => { if (!active) return; active = false; try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ } up && up(e); };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointermove', onMove); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointercancel', onUp); };
}

/** Secondary button that copies getText() and briefly shows "Copied!". */
export function copyButton(label, getText, iconName = 'Copy') {
  const sp = h('span', {}, label);
  return h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => copyText(getText(), sp) }, icon(iconName, 18), sp);
}
