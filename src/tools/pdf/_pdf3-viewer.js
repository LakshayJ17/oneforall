// Stacked PDF page viewer with a per-page SVG overlay whose viewBox is in PDF points
// (visible page coordinates, origin top-left, /Rotate applied). Pages render lazily.
import { h } from '../../ui.js';
import { renderPdfjsPage } from './_pdf3-common.js';

const SVGNS = 'http://www.w3.org/2000/svg';
export const svg = (tag, attrs = {}) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v);
  return el;
};

/** Pointer position in the SVG's viewBox coordinates (points). */
export function svgPoint(svgEl, e) {
  const ctm = svgEl.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

/**
 * createViewer(container, doc, { maxWidth }) → { pages: [{ index, W, H, el, svg }], destroy() }
 * `doc` is a pdf.js PDFDocumentProxy.
 */
export async function createViewer(container, doc, { maxWidth = 860, label = true } = {}) {
  const pages = [];
  const holder = h('div', { class: 'p3-pages' });
  container.replaceChildren(holder);
  let destroyed = false;
  const avail = () => Math.max(240, Math.min(maxWidth, (holder.clientWidth || maxWidth) - 32));

  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    const W = vp.width;
    const H = vp.height;
    const el = h('div', { class: 'p3-page', 'data-index': i - 1 });
    const ov = svg('svg', { class: 'p3-ovl', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    el.append(ov);
    const entry = { index: i - 1, W, H, el, svg: ov, pdfPage: p, rendered: false };
    pages.push(entry);
    if (label) holder.append(h('div', { class: 'p3-page-label' }, `Page ${i} of ${doc.numPages}`));
    holder.append(el);
  }

  const size = () => {
    const w = avail();
    for (const pg of pages) {
      const dw = Math.min(w, pg.W * 1.6);
      pg.el.style.width = `${dw}px`;
      pg.el.style.height = `${(dw * pg.H) / pg.W}px`;
    }
  };
  size();

  const render = async (pg) => {
    if (pg.rendered || destroyed) return;
    pg.rendered = true;
    const dw = parseFloat(pg.el.style.width) || pg.W;
    const scale = Math.min(4, (dw / pg.W) * Math.min(2, window.devicePixelRatio || 1) * 1.25);
    try {
      const c = await renderPdfjsPage(pg.pdfPage, scale);
      if (destroyed) return;
      pg.el.prepend(c);
    } catch (e) {
      console.warn('render failed', e);
      pg.rendered = false;
    }
  };

  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) render(pages[+en.target.dataset.index]);
  }, { rootMargin: '600px 0px' });
  pages.forEach((pg) => io.observe(pg.el));
  const ro = new ResizeObserver(() => size());
  ro.observe(holder);

  return {
    pages,
    holder,
    destroy() { destroyed = true; io.disconnect(); ro.disconnect(); },
  };
}
