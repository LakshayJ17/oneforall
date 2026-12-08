// Helpers shared by the pdf4 tools (pdf-to-excel, pdf-to-html, extract images, n-up, resize, mix, blank pages, repair, tiff).
import './_pdf4.css';
import { getPdfjs, openPdfjs } from '../../lib/pdf.js';

export const MM = 72 / 25.4; // points per millimetre

/** Paper sizes in points, portrait. */
export const SIZES = [
  ['A3', 'A3 (297 × 420 mm)', 841.89, 1190.55],
  ['A4', 'A4 (210 × 297 mm)', 595.28, 841.89],
  ['A5', 'A5 (148 × 210 mm)', 419.53, 595.28],
  ['B5', 'B5 (176 × 250 mm)', 498.9, 708.66],
  ['Letter', 'US Letter (8.5 × 11 in)', 612, 792],
  ['Legal', 'US Legal (8.5 × 14 in)', 612, 1008],
  ['Tabloid', 'Tabloid (11 × 17 in)', 792, 1224],
];
export const sizeByKey = Object.fromEntries(SIZES.map(([k, , w, hh]) => [k, [w, hh]]));

/**
 * Open a PDF with pdf.js exposing real font names (fontExtraProperties) — used for bold/italic detection.
 * Falls back to the shared opener (which throws friendly errors for passwords / invalid files).
 */
export async function openPdfjsExtra(file) {
  const pdfjs = await getPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    const task = pdfjs.getDocument({ data, fontExtraProperties: true, isEvalSupported: false });
    const doc = await task.promise;
    if (typeof doc.destroy !== 'function') doc.destroy = () => task.destroy();
    return doc;
  } catch {
    return openPdfjs(file);
  }
}

/** Visual (displayed) size of a pdf-lib page: CropBox with /Rotate applied. */
export function visualBox(page) {
  const box = page.getCropBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  return { box, rot, w: swap ? box.height : box.width, h: swap ? box.width : box.height };
}

/** Bounding box object for embedPage() from a pdf-lib rectangle. */
export const bboxOf = (box) => ({ left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height });

/**
 * Draw an embedded page so that it *appears* upright (honouring the source page's /Rotate)
 * with its visual bottom-left corner at (X, Y), scaled by sx/sy (visual axes).
 * emb: PDFEmbeddedPage (embedded with the CropBox), rot: 0/90/180/270, degrees: pdf-lib degrees().
 */
export function drawVisual(target, emb, rot, X, Y, sx, sy, degrees) {
  const w = emb.width;
  const hh = emb.height;
  // Content is drawn rotated clockwise by `rot` (that's what /Rotate means for viewers).
  // For 90/270 the visual x axis maps onto the content's height and vice versa.
  if (rot === 90) target.drawPage(emb, { x: X, y: Y + w * sx, xScale: sx, yScale: sy, rotate: degrees(-90) });
  else if (rot === 180) target.drawPage(emb, { x: X + w * sx, y: Y + hh * sy, xScale: sx, yScale: sy, rotate: degrees(-180) });
  else if (rot === 270) target.drawPage(emb, { x: X + hh * sy, y: Y, xScale: sx, yScale: sy, rotate: degrees(-270) });
  else target.drawPage(emb, { x: X, y: Y, xScale: sx, yScale: sy });
}
// Note on scales for rotated pages: for rot 90/270 pass (sx, sy) in *content* axes, i.e. the caller swaps
// them; see fitInto() which returns both.

/**
 * Compute scale + placement for a page of visual size (vw, vh) into a box (bx, by, bw, bh).
 * mode: 'fit' (uniform, inside), 'fill' (uniform, cover — caller should clip), 'stretch', 'none' (scale 1).
 * Returns { X, Y, svx, svy } — visual-axis scales and the visual bottom-left.
 */
export function fitInto(vw, vh, bx, by, bw, bh, mode = 'fit') {
  let svx, svy;
  if (mode === 'stretch') { svx = bw / vw; svy = bh / vh; } else if (mode === 'none') { svx = svy = 1; } else {
    const s = mode === 'fill' ? Math.max(bw / vw, bh / vh) : Math.min(bw / vw, bh / vh);
    svx = svy = s;
  }
  const X = bx + (bw - vw * svx) / 2;
  const Y = by + (bh - vh * svy) / 2;
  return { X, Y, svx, svy };
}

/** drawVisual with visual-axis scales (handles the axis swap for rotated pages). */
export function drawPlaced(target, emb, rot, X, Y, svx, svy, degrees) {
  const swap = rot === 90 || rot === 270;
  drawVisual(target, emb, rot, X, Y, swap ? svy : svx, swap ? svx : svy, degrees);
}

/** Resolve a pdf.js image object (XObject id) from a page after getOperatorList(). */
export function getImageObj(page, id, timeout = 15000) {
  const store = id.startsWith('g_') ? page.commonObjs : page.objs;
  return new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, timeout);
    try {
      store.get(id, (data) => { if (!done) { done = true; clearTimeout(t); resolve(data); } }, () => { if (!done) { done = true; clearTimeout(t); resolve(null); } });
    } catch { clearTimeout(t); resolve(null); }
  });
}

/** Convert pdf.js image data ({bitmap} or {data, kind, width, height}) into a canvas. */
export function imageDataToCanvas(img) {
  const { width, height } = img;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (img.bitmap) { ctx.drawImage(img.bitmap, 0, 0); return c; }
  const src = img.data;
  if (!src) return null;
  const id = ctx.createImageData(width, height);
  const d = id.data;
  if (img.kind === 3) d.set(src.subarray(0, width * height * 4));
  else if (img.kind === 2) {
    for (let i = 0, j = 0, n = width * height; i < n; i++) { d[j++] = src[i * 3]; d[j++] = src[i * 3 + 1]; d[j++] = src[i * 3 + 2]; d[j++] = 255; }
  } else if (img.kind === 1) {
    const rowBytes = (width + 7) >> 3;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const bit = (src[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0; // pdf.js: set bit = white
        const k = (y * width + x) * 4;
        d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
      }
    }
  } else return null;
  ctx.putImageData(id, 0, 0);
  return c;
}

/** Escape text for HTML. */
export const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** pdf.js Util (matrix helpers). */
export async function pdfUtil() {
  const { Util, OPS } = await getPdfjs();
  return { Util, OPS };
}
