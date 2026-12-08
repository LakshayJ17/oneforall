// Helpers shared by the pdf2 tools (sign, crop, text, etc.).
import './_pdf2.css';
import { h, dropzone, button, createStatus, errorMessage } from '../../ui.js';

/**
 * Single-file workflow with a custom work area.
 * opts: { accept, dropLabel, dropHint, onFile: async (file, area, { reset, status }) => cleanup? }
 */
export function singleFileFlow(root, { accept = '.pdf,application/pdf', dropLabel = 'Choose a PDF file', dropHint, onFile }) {
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  let cleanup = null;
  const status = createStatus();

  function reset() {
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    status.clear();
    wrap.replaceChildren(dropzone({ accept, multiple: false, label: dropLabel, hint: dropHint, onFiles: ([f]) => start(f) }));
  }

  async function start(file) {
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    const area = h('div', { class: 'p2-area' });
    const head = h('div', { class: 'p2-filebar' },
      h('span', { class: 'p2-fname', title: file.name }, file.name),
      button('Change file', reset, { variant: 'ghost', iconName: 'RefreshCw' }));
    wrap.replaceChildren(head, status.el, area);
    status.busy('Opening file...');
    try {
      const c = await onFile(file, area, { reset, status });
      if (typeof c === 'function') cleanup = c;
      if (status.el.dataset.kind === 'busy') status.clear();
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    }
  }

  reset();
  return () => { if (cleanup) cleanup(); };
}

/** Copy Info-dictionary metadata between pdf-lib documents. */
export function copyMetadata(src, dst) {
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const title = safe(() => src.getTitle());
  const author = safe(() => src.getAuthor());
  const subject = safe(() => src.getSubject());
  const keywords = safe(() => src.getKeywords());
  const creator = safe(() => src.getCreator());
  const producer = safe(() => src.getProducer());
  const created = safe(() => src.getCreationDate());
  const modified = safe(() => src.getModificationDate());
  if (title) dst.setTitle(title);
  if (author) dst.setAuthor(author);
  if (subject) dst.setSubject(subject);
  if (keywords) dst.setKeywords([keywords]);
  if (creator) dst.setCreator(creator);
  if (producer) dst.setProducer(producer);
  if (created) dst.setCreationDate(created);
  if (modified) dst.setModificationDate(modified);
}

/** Find the bounding box of non-background pixels in a canvas. Returns {x,y,w,h} in px or null. */
export function contentBounds(canvas, { threshold = 245, alphaOnly = false } = {}) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width: W, height: H } = canvas;
  const d = ctx.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const ink = alphaOnly ? d[i + 3] > 8 : d[i + 3] > 8 && (d[i] < threshold || d[i + 1] < threshold || d[i + 2] < threshold);
      if (ink) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Normalised page rotation (0, 90, 180, 270) of a pdf-lib page. */
export function pageRotation(page) {
  return (((page.getRotation().angle % 360) + 360) % 360);
}

/**
 * Map a point given in *visible* page coordinates (origin top-left, as displayed with /Rotate applied,
 * units = PDF points) to unrotated PDF user space for a page whose CropBox is `box`.
 */
export function visibleToUser(u, v, box, rot) {
  const { x: cx, y: cy, width: cw, height: ch } = box;
  let xp, yp;
  switch (rot) {
    case 90: xp = v; yp = u; break;
    case 180: xp = cw - u; yp = v; break;
    case 270: xp = cw - v; yp = ch - u; break;
    default: xp = u; yp = ch - v;
  }
  return { x: cx + xp, y: cy + yp };
}

/** Visible size of a page (CropBox with rotation applied). */
export function visibleSize(box, rot) {
  return rot % 180 ? { w: box.height, h: box.width } : { w: box.width, h: box.height };
}
