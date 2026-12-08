// Small UI pieces shared by the pdf5 tools (digital signature, verify, bookmarks, PDF/A).
import './_pdf5.css';
import { h, icon, makeCanvas, canvasToBlob } from '../../ui.js';
import { renderPdfjsPage, dragPointer } from './_pdf3-common.js';
import { contentBounds } from './_pdf2-common.js';

export { dragPointer };

/** Titled panel. */
export function card(title, ...children) {
  return h('section', { class: 'p5-card' }, title ? h('h4', { class: 'p5-card-title' }, title) : null, ...children);
}

/** Coloured status pill. kind: ok | bad | warn | info */
export function badge(kind, text, iconName) {
  const ic = iconName || { ok: 'CircleCheck', bad: 'CircleX', warn: 'TriangleAlert', info: 'Info' }[kind];
  return h('span', { class: `p5-badge p5-${kind}` }, ic ? icon(ic, 15) : null, text);
}

/** Two-column key/value list; rows with empty values are skipped. */
export function kv(rows) {
  const dl = h('dl', { class: 'p5-kv' });
  for (const [k, v] of rows) {
    if (v == null || v === '' || v === false) continue;
    dl.append(h('dt', {}, k), h('dd', {}, v));
  }
  return dl;
}

export const fmtDate = (d) => (d instanceof Date && !isNaN(d) ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

/**
 * Page preview with pager. onRender(stage, pageIndex, scale) is called after each page is drawn,
 * so callers can add overlays. Returns { el, show(i), get index(), get scale(), refresh() }.
 */
export function pagePreview(pdfjsDoc, { maxWidth = 620, onRender } = {}) {
  const n = pdfjsDoc.numPages;
  let idx = 0;
  let scale = 1;
  let token = 0;
  const stage = h('div', { class: 'p2-stage' });
  const label = h('span', {}, '');
  const prev = h('button', { type: 'button', class: 'btn btn-ghost', 'aria-label': 'Previous page', onclick: () => show(idx - 1) }, icon('ChevronLeft', 18));
  const next = h('button', { type: 'button', class: 'btn btn-ghost', 'aria-label': 'Next page', onclick: () => show(idx + 1) }, icon('ChevronRight', 18));
  const pager = h('div', { class: 'p2-pager' }, prev, label, next);
  const el = h('div', { class: 'p2-viewer' }, n > 1 ? pager : null, stage);

  async function show(i) {
    idx = Math.max(0, Math.min(n - 1, i));
    const my = ++token;
    label.textContent = `Page ${idx + 1} of ${n}`;
    prev.disabled = idx === 0;
    next.disabled = idx === n - 1;
    const page = await pdfjsDoc.getPage(idx + 1);
    const vp1 = page.getViewport({ scale: 1 });
    const avail = Math.min(maxWidth, (stage.parentElement && stage.parentElement.clientWidth - 28) || maxWidth);
    scale = Math.max(0.2, avail / vp1.width);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const canvas = await renderPdfjsPage(page, scale * dpr);
    if (my !== token) return;
    canvas.style.width = `${vp1.width * scale}px`;
    stage.style.width = `${vp1.width * scale}px`;
    stage.replaceChildren(canvas);
    if (onRender) onRender(stage, idx, scale, { w: vp1.width, h: vp1.height });
  }
  return { el, show, refresh: () => show(idx), get index() { return idx; }, get scale() { return scale; } };
}

/** Freehand drawing pad. Returns { el, clear(), hasInk(), toPng() → {bytes,w,h,url}|null }. */
export function drawPad({ color = '#111111', width = 3 } = {}) {
  const pad = h('canvas', { class: 'p2-pad' });
  let ink = false;
  let last = null;
  const fit = () => {
    const r = pad.getBoundingClientRect();
    if (!r.width) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr);
    const hh = Math.round(r.height * dpr);
    if (pad.width !== w || pad.height !== hh) { pad.width = w; pad.height = hh; ink = false; }
  };
  const ro = new ResizeObserver(fit);
  ro.observe(pad);
  const pos = (e) => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) }; };
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    fit();
    pad.setPointerCapture(e.pointerId);
    last = pos(e);
    const g = pad.getContext('2d');
    const k = pad.width / pad.getBoundingClientRect().width;
    g.fillStyle = color;
    g.beginPath(); g.arc(last.x, last.y, (width * k) / 2, 0, Math.PI * 2); g.fill();
    ink = true;
  });
  pad.addEventListener('pointermove', (e) => {
    if (!last) return;
    const g = pad.getContext('2d');
    const k = pad.width / pad.getBoundingClientRect().width;
    g.strokeStyle = color; g.lineWidth = width * k; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) {
      const p = pos(ev);
      g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke();
      last = p;
    }
  });
  const end = () => { last = null; };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  const el = h('div', { class: 'p2-pad-wrap' }, pad, h('div', { class: 'p2-pad-line' }));
  return {
    el,
    destroy: () => ro.disconnect(),
    clear: () => { pad.getContext('2d').clearRect(0, 0, pad.width, pad.height); ink = false; },
    hasInk: () => ink,
    async toPng() {
      if (!ink) return null;
      const b = contentBounds(pad, { alphaOnly: true });
      if (!b) return null;
      const m = 6;
      const x = Math.max(0, b.x - m);
      const y = Math.max(0, b.y - m);
      const w = Math.min(pad.width - x, b.w + 2 * m);
      const hh = Math.min(pad.height - y, b.h + 2 * m);
      const c = makeCanvas(w, hh);
      c.getContext('2d').drawImage(pad, x, y, w, hh, 0, 0, w, hh);
      const blob = await canvasToBlob(c, 'image/png');
      return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h: hh, url: URL.createObjectURL(blob) };
    },
  };
}

/** Convert any browser-decodable image file to PNG or keep JPEG/PNG bytes. → {bytes,type,w,h,url} */
export async function imageFileToEmbeddable(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => { throw new Error('This image could not be read.'); });
  const type = /jpe?g$/i.test(file.type) ? 'jpg' : /png$/i.test(file.type) ? 'png' : null;
  if (type) return { bytes: new Uint8Array(await file.arrayBuffer()), type, w: img.naturalWidth, h: img.naturalHeight, url };
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  c.getContext('2d').drawImage(img, 0, 0);
  const blob = await canvasToBlob(c, 'image/png');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'png', w: c.width, h: c.height, url };
}
