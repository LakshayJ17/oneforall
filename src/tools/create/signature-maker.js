// Signature Maker: draw (pressure-like smoothing) or type a signature → transparent PNG + SVG, trimmed to its bounds.
import { h, button, results, segmented, errorMessage } from '../../ui.js';
import { loadFonts, cssName, outlineText, FONT_LABELS } from './_create-doc.js';
import { draft, section, field, color as colorIn, debounce } from './_create-ui.js';

const TYPE_FONTS = ['great-vibes', 'dancing-script', 'sacramento', 'homemade-apple', 'caveat', 'shadows-into-light', 'kalam'];
const INKS = ['#111318', '#14245c', '#1f3fae', '#7a1d1d'];

/**
 * Turn raw pointer samples into smooth, variable-width segments.
 * points: [{x, y, t, p?}]  →  [{ x0,y0, cx,cy, x1,y1, w }]  (quadratic curves between midpoints)
 */
export function strokeSegments(points, base) {
  const pts = points;
  if (!pts.length) return [];
  if (pts.length === 1) return [{ x0: pts[0].x, y0: pts[0].y, cx: pts[0].x, cy: pts[0].y, x1: pts[0].x + 0.01, y1: pts[0].y + 0.01, w: base * 1.15 }];
  const segs = [];
  let w = base; let prevMid = { x: pts[0].x, y: pts[0].y };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]; const b = pts[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y); const dt = Math.max(1, b.t - a.t);
    const v = dist / dt; // px per ms
    const target = b.p && b.p !== 0.5 ? base * (0.45 + b.p * 1.2) : base * Math.max(0.42, Math.min(1.45, 1.5 - v * 0.55));
    w = w * 0.72 + target * 0.28;
    const mid = i === pts.length - 1 ? { x: b.x, y: b.y } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    segs.push({ x0: prevMid.x, y0: prevMid.y, cx: a.x, cy: a.y, x1: mid.x, y1: mid.y, w });
    prevMid = mid;
  }
  return segs;
}
export function segmentBounds(all) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const s of all) for (const [x, y] of [[s.x0, s.y0], [s.cx, s.cy], [s.x1, s.y1]]) { x0 = Math.min(x0, x - s.w); y0 = Math.min(y0, y - s.w); x1 = Math.max(x1, x + s.w); y1 = Math.max(y1, y + s.w); }
  return Number.isFinite(x0) ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
const f2 = (n) => Math.round(n * 100) / 100;

function drawSegs(ctx, segs, color) {
  ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of segs) { ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(s.x0, s.y0); ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1); ctx.stroke(); }
}

export async function mount(root) {
  const d = draft('signature', { mode: 'draw', color: INKS[0], thickness: 3, text: '', font: 'great-vibes', slant: 0 });
  const s = d.data;
  const out = h('div', { class: 'cr-out' });
  const err = h('div', { class: 'dz-error', hidden: true });
  const strokes = []; // each: array of points
  const redo = [];
  let current = null;

  // ---------- draw pad ----------
  const canvas = h('canvas', { class: 'cr-sig-canvas', 'aria-label': 'Signature drawing area', role: 'img', tabindex: 0 });
  const pad = h('div', { class: 'cr-canvas-wrap cr-sig-pad' }, canvas, h('div', { class: 'cr-sig-line' }));
  const ctx = canvas.getContext('2d');
  let cw = 0; let chh = 0;
  const allSegs = () => strokes.flatMap((st) => strokeSegments(st, s.thickness));
  function redraw() {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, cw, chh);
    drawSegs(ctx, allSegs(), s.color);
    if (current) drawSegs(ctx, strokeSegments(current, s.thickness), s.color);
  }
  function resize() {
    const r = pad.getBoundingClientRect(); if (!r.width) return;
    const dpr = window.devicePixelRatio || 1; cw = r.width; chh = r.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(chh * dpr); canvas.style.height = `${chh}px`;
    redraw();
  }
  const ro = new ResizeObserver(resize); ro.observe(pad);
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, p: e.pointerType === 'pen' ? e.pressure : 0 }; };
  canvas.addEventListener('pointerdown', (e) => { if (e.button !== 0 && e.pointerType === 'mouse') return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); current = [pos(e)]; redraw(); });
  canvas.addEventListener('pointermove', (e) => { if (!current) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of evs.length ? evs : [e]) { const p = pos(ev); const l = current.at(-1); if (Math.hypot(p.x - l.x, p.y - l.y) >= 1.2) current.push(p); } redraw(); });
  const end = () => { if (!current) return; strokes.push(current); redo.length = 0; current = null; redraw(); syncBtns(); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  const undoBtn = button('Undo', () => { if (strokes.length) redo.push(strokes.pop()); redraw(); syncBtns(); }, { variant: 'secondary', iconName: 'Undo2' });
  const redoBtn = button('Redo', () => { if (redo.length) strokes.push(redo.pop()); redraw(); syncBtns(); }, { variant: 'secondary', iconName: 'Redo2' });
  const clearBtn = button('Clear', () => { strokes.length = 0; redo.length = 0; redraw(); syncBtns(); out.replaceChildren(); }, { variant: 'ghost', iconName: 'Eraser' });
  function syncBtns() { undoBtn.disabled = !strokes.length; redoBtn.disabled = !redo.length; clearBtn.disabled = !strokes.length; }

  // ---------- typed ----------
  const typedPreview = h('div', { class: 'cr-sig-typed', 'aria-live': 'polite' });
  const fontGrid = h('div', { class: 'cr-sig-fonts', role: 'radiogroup', 'aria-label': 'Signature style' });
  const fontsReady = loadFonts(TYPE_FONTS);
  function drawTyped() {
    const text = s.text.trim() || 'Your Name';
    fontGrid.replaceChildren(...TYPE_FONTS.map((f) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(s.font === f), 'aria-label': FONT_LABELS[f], class: `cr-sig-font${s.font === f ? ' active' : ''}`, style: { fontFamily: `'${cssName(f)}', '${cssName('noto-sans-devanagari')}'`, color: s.color }, onclick: () => { s.font = f; d.save(); drawTyped(); } }, text)));
    typedPreview.replaceChildren(h('span', { style: { fontFamily: `'${cssName(s.font)}', '${cssName('noto-sans-devanagari')}'`, color: s.color, display: 'inline-block', transform: `skewX(${-s.slant}deg)` } }, text));
  }

  // ---------- export ----------
  function buildSvg() {
    if (s.mode === 'draw') {
      const segs = allSegs(); const b = segmentBounds(segs);
      if (!b) throw new Error('Draw your signature first.');
      const pd = 6; const W = b.w + pd * 2; const H = b.h + pd * 2;
      const body = segs.map((g) => `<path d="M${f2(g.x0 - b.x + pd)} ${f2(g.y0 - b.y + pd)}Q${f2(g.cx - b.x + pd)} ${f2(g.cy - b.y + pd)} ${f2(g.x1 - b.x + pd)} ${f2(g.y1 - b.y + pd)}" stroke-width="${f2(g.w)}"/>`).join('');
      return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}" height="${f2(H)}" viewBox="0 0 ${f2(W)} ${f2(H)}"><g fill="none" stroke="${s.color}" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`, w: W, h: H };
    }
    const text = s.text.trim();
    if (!text) throw new Error('Type your name first.');
    const size = 120;
    const o = outlineText([s.font], text, size);
    const pd = 14; const skew = Math.tan((s.slant * Math.PI) / 180);
    const extra = Math.abs(skew) * (o.ascent + o.descent);
    const W = o.width + pd * 2 + extra + size * 0.25; const H = o.ascent + o.descent + pd * 2;
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}" height="${f2(H)}" viewBox="0 0 ${f2(W)} ${f2(H)}"><path fill="${s.color}" transform="translate(${f2(pd + (skew > 0 ? extra : 0) + size * 0.06)} ${f2(pd + o.ascent)}) skewX(${-s.slant})" d="${o.d}"/></svg>`, w: W, h: H };
  }
  /** Rasterize, then trim fully transparent borders. */
  async function svgToTrimmedPng(svg, w, hh, scale) {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try { await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('The signature could not be drawn.')); img.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(hh * scale);
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    const data = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width; let y0 = c.height; let x1 = -1; let y1 = -1;
    for (let yy = 0; yy < c.height; yy++) for (let xx = 0; xx < c.width; xx++) if (data[(yy * c.width + xx) * 4 + 3] > 8) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    if (x1 < 0) throw new Error('The signature is empty.');
    const m = Math.round(8 * scale / 3);
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
    const t = document.createElement('canvas'); t.width = x1 - x0 + 1; t.height = y1 - y0 + 1;
    t.getContext('2d').drawImage(c, x0, y0, t.width, t.height, 0, 0, t.width, t.height);
    return { blob: await new Promise((r) => t.toBlob(r, 'image/png')), w: t.width, h: t.height };
  }
  const exportBtn = button('Create signature files', async () => {
    err.hidden = true; exportBtn.disabled = true;
    try {
      if (s.mode === 'type') await fontsReady;
      const { svg, w, h: hh } = buildSvg();
      const scale = s.mode === 'draw' ? 4 : 3;
      const png = await svgToTrimmedPng(svg, w, hh, scale);
      out.replaceChildren(results([{ name: 'signature.png', blob: png.blob, note: `transparent · ${png.w} × ${png.h} px` }, { name: 'signature.svg', blob: new Blob([svg], { type: 'image/svg+xml' }), note: 'vector' }], { zipName: 'signature.zip', title: 'Your signature is ready' }));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { err.textContent = errorMessage(e); err.hidden = false; } finally { exportBtn.disabled = false; }
  }, { iconName: 'Download' });

  const drawPane = h('div', { class: 'cr-form' }, pad, h('div', { class: 'cr-row' }, undoBtn, redoBtn, clearBtn, h('span', { class: 'cr-meta grow' }, 'Sign with your mouse, finger or stylus.')));
  const typePane = h('div', { class: 'cr-form' }, field('Your name', h('input', { class: 'input', value: s.text, placeholder: 'Your Name', autocomplete: 'name', oninput: (e) => { s.text = e.target.value; d.save(); drawTyped(); } })), fontGrid,
    field('Slant', h('input', { type: 'range', class: 'slider', min: -10, max: 25, step: 1, value: s.slant, 'aria-label': 'Slant', oninput: (e) => { s.slant = e.target.valueAsNumber; d.save(); drawTyped(); } })), typedPreview);
  const panes = h('div', {});
  const show = () => { panes.replaceChildren(s.mode === 'draw' ? drawPane : typePane); if (s.mode === 'draw') requestAnimationFrame(resize); else fontsReady.then(drawTyped, () => {}); thick.hidden = s.mode !== 'draw'; };
  const swatches = h('div', { class: 'cr-swatches' });
  const setColor = (c) => { s.color = c; d.save(); drawSw(); redraw(); if (s.mode === 'type') drawTyped(); };
  const custom = colorIn(s, 'color', () => setColor(s.color));
  function drawSw() { swatches.replaceChildren(...INKS.map((c) => h('button', { type: 'button', class: `cr-swatch${s.color === c ? ' active' : ''}`, style: { background: c }, 'aria-label': `Ink ${c}`, onclick: () => setColor(c) })), custom); }
  const thick = field('Pen thickness', h('input', { type: 'range', class: 'slider', min: 1.5, max: 7, step: 0.5, value: s.thickness, 'aria-label': 'Pen thickness', oninput: (e) => { s.thickness = e.target.valueAsNumber; d.save(); redraw(); } }));
  drawSw(); syncBtns();
  root.append(h('div', { class: 'tool-work' },
    section('Signature', [field('How do you want to sign?', segmented([['draw', 'Draw'], ['type', 'Type']], s.mode, (v) => { s.mode = v; d.save(); show(); })), panes,
      h('div', { class: 'cr-row' }, field('Ink colour', swatches), thick)]),
    h('div', { class: 'run-row' }, exportBtn), err, out,
    h('p', { class: 'field-hint' }, 'The files have a transparent background, ready to place on documents — for example with Sign PDF. Nothing leaves your device.')));
  show();
  const debResize = debounce(resize, 100); window.addEventListener('resize', debResize);
  return () => { ro.disconnect(); window.removeEventListener('resize', debResize); };
}
