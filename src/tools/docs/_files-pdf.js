// PDF output for the files batch. The shared htmlToPdf writes real (selectable) text with the standard PDF fonts, which
// only cover Western European characters. For anything else (Cyrillic, Greek, CJK, Arabic, emoji, rendered math) this
// renders the page with the browser's own fonts into images instead, breaking pages on blank lines.
import { yieldUI } from './_files-common.js';

const PAGES = { a4: [595.28, 841.89], letter: [612, 792], a5: [419.53, 595.28], legal: [612, 1008] };

/**
 * Render HTML into an image-based PDF.
 * html: body markup (trusted / already sanitised). css: extra stylesheet scoped by the caller.
 * Returns { blob, pages }.
 */
export async function rasterPdf(html, { css = '', page = 'a4', title = 'Document', marginPt = 40, scale = 2, onProgress, signal } = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const [pw, ph] = PAGES[page] || PAGES.a4;
  const cssW = Math.round(((pw - marginPt * 2) / 72) * 96); // content width in CSS px at 96 dpi
  const host = document.createElement('div');
  Object.assign(host.style, { position: 'fixed', left: '-20000px', top: '0', width: `${cssW}px`, background: '#fff', color: '#111', colorScheme: 'light', zIndex: '-1', pointerEvents: 'none' });
  host.className = 'fx-raster';
  host.innerHTML = `<style>.fx-raster,.fx-raster-body{background:#fff;color:#111}.fx-raster{font:14px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif;overflow-wrap:anywhere}.fx-raster img,.fx-raster svg,.fx-raster video{max-width:100%;height:auto}.fx-raster table{border-collapse:collapse;max-width:100%}.fx-raster td,.fx-raster th{vertical-align:top}.fx-raster pre{white-space:pre-wrap;overflow-wrap:anywhere}${css}</style><div class="fx-raster-body">${html}</div>`;
  document.body.append(host);
  try {
    await Promise.all([...host.querySelectorAll('img')].map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const total = host.scrollHeight;
    const pagePx = Math.floor(((ph - marginPt * 2) / (pw - marginPt * 2)) * cssW); // page content height in CSS px
    const pdf = new jsPDF({ unit: 'pt', format: [pw, ph], compress: true });
    pdf.setProperties({ title });
    let y = 0; let pages = 0;
    while (y < total - 1) {
      if (signal && signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const h = Math.min(total - y, pagePx * 4);
      const canvas = await html2canvas(host, { scale, backgroundColor: '#ffffff', logging: false, useCORS: false, y, height: h, windowWidth: cssW + 40, width: cssW, x: 0, scrollX: 0, scrollY: 0 });
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const k = canvas.height / h; // canvas px per CSS px
      let top = 0;
      while (top < h - 1) {
        let cut;
        if (total - (y + top) <= pagePx + 0.5) cut = h; // last page of the document
        else if (top + pagePx > h) break; // continue in the next render window
        else cut = Math.max(top + pagePx * 0.6, findBreak(ctx, canvas.width, Math.round(top * k), Math.round((top + pagePx) * k), k) / k);
        const sliceH = Math.round((cut - top) * k);
        const part = document.createElement('canvas'); part.width = canvas.width; part.height = Math.max(1, sliceH);
        part.getContext('2d').drawImage(canvas, 0, Math.round(top * k), canvas.width, sliceH, 0, 0, canvas.width, sliceH);
        if (pages) pdf.addPage([pw, ph]);
        pdf.addImage(part.toDataURL('image/jpeg', 0.88), 'JPEG', marginPt, marginPt, pw - marginPt * 2, ((cut - top) / cssW) * (pw - marginPt * 2), undefined, 'FAST');
        pages++; top = cut;
      }
      y += top;
      if (onProgress) onProgress(Math.min(1, y / total));
      await yieldUI();
      if (!top) break;
    }
    return { blob: pdf.output('blob'), pages: Math.max(pages, 1) };
  } finally { host.remove(); }
}

/** Find a canvas row close above `end` (between start and end) that is blank, so a page does not cut through a line of text. */
function findBreak(ctx, width, start, end, k) {
  const look = Math.min(end - start - 1, Math.round(220 * k));
  const data = ctx.getImageData(0, end - look, width, look).data;
  let run = 0;
  for (let r = look - 1; r >= 0; r--) {
    let blank = true;
    for (let x = 0, o = r * width * 4; x < width; x += 2, o += 8) { if (data[o] < 235 || data[o + 1] < 235 || data[o + 2] < 235) { blank = false; break; } }
    if (blank) { run++; if (run >= Math.max(2, Math.round(2 * k))) return end - look + r + run - 1; } else run = 0;
  }
  return end;
}

const CP1252_EXTRA = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ']);
const fitsStandardFonts = (ch) => { const c = ch.codePointAt(0); return c < 0x100 || CP1252_EXTRA.has(ch); };

/** Does this HTML hold letters or digits that the standard PDF fonts cannot draw (Cyrillic, Greek, CJK...)? A stray emoji or symbol does not count. */
export function needsRaster(html) {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  tpl.content.querySelectorAll('style,script').forEach((e) => e.remove());
  const text = tpl.content.textContent || '';
  let symbols = 0;
  for (const ch of text) {
    if (fitsStandardFonts(ch)) continue;
    if (/[\p{L}\p{N}]/u.test(ch)) return true;
    if (!/\s/u.test(ch) && ++symbols > 12) return true;
  }
  return false;
}

/** Text-based PDF (selectable) unless characters would be lost, then the image-based PDF. */
export async function bestPdf(html, { title, page = 'a4', css = '', force = false, onProgress, fontSizePt = 10.5, marginMm = 16 } = {}) {
  if (!force && !needsRaster(html)) {
    const { htmlToPdf, sanitize, PAGE_SIZES } = await import('./_docs-htmlpdf.js');
    const r = await htmlToPdf(sanitize(html), { page: PAGE_SIZES[page] || PAGE_SIZES.a4, marginMm, fontSizePt, title, onProgress });
    return { ...r, raster: false };
  }
  const r = await rasterPdf(html, { css, page, title, marginPt: (marginMm / 25.4) * 72, onProgress });
  return { ...r, raster: true, unsupported: 0 };
}
