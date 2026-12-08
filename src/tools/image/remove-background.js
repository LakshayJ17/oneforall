import { h, field, select, slider, button, segmented, checkbox, colorInput, dropzone, makeCanvas, canvasToBlob } from '../../ui.js';
import { encode, outName, availableFormats } from './_image-lib.js';
import { shell, fileToCanvas, previewCanvas, pointerPos, group, tbtn, hexColor, parseHex } from './_image2-common.js';
import { u2netMask, personMask, refineMask } from './_image2-ai.js';

const MAX_PIXELS = 36e6;

export async function mount(root) {
  const formats = await availableFormats(['png', 'webp', 'jpg']);
  const { cleanup } = shell(root, {
    label: 'Choose an image',
    hint: 'JPG, PNG, WEBP, HEIC... The AI runs on your device; nothing is uploaded.',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

async function editor(file, api, formats) {
  const src = await fileToCanvas(file, MAX_PIXELS);
  const W = src.width, H = src.height;
  const view = previewCanvas(src, 1400);
  const scale = view.scale;
  const st = {
    mode: 'ai', refine: 55, feather: 1,
    color: guessBgColor(src), tol: 18, soft: 10, contiguous: true,
    brush: 'none', size: Math.max(8, Math.round(Math.max(W, H) / 40)),
    bg: 'transparent', bgColor: '#ffffff', bgImage: null,
    show: 'result', format: 'png', withMask: false,
  };
  const cache = {};
  let base = null; // full-res mask before brush strokes
  let mask = null; // base + strokes
  let strokes = [];
  // Touch-up history: each entry is the stroke list before a change (a stroke, or clearing them all).
  const undoStack = [];
  const redoStack = [];
  let busy = false;

  const out = makeCanvas(view.width, view.height);
  const octx = out.getContext('2d');
  const brushCursor = h('div', { class: 'i2-brush', hidden: true });
  const wrapEl = h('div', { class: 'i2-canvaswrap' }, out, brushCursor);
  const stage = h('div', { class: 'i2-stage' }, wrapEl);
  const viewSeg = segmented([['result', 'Result'], ['original', 'Original'], ['mask', 'Mask']], st.show, (v) => { st.show = v; render(); });
  const undo = () => { if (!undoStack.length) return; redoStack.push(strokes); strokes = undoStack.pop(); rebuildMask(); };
  const redo = () => { if (!redoStack.length) return; undoStack.push(strokes); strokes = redoStack.pop(); rebuildMask(); };
  const clearStrokes = () => { if (!strokes.length) return; undoStack.push(strokes); redoStack.length = 0; strokes = []; rebuildMask(); };
  const undoBtn = button('Undo', undo, { variant: 'ghost', iconName: 'Undo2', class: 'btn btn-ghost btn-sm', disabled: true, title: 'Undo (Ctrl+Z)' });
  const redoBtn = button('Redo', redo, { variant: 'ghost', iconName: 'Redo2', class: 'btn btn-ghost btn-sm', disabled: true, title: 'Redo (Ctrl+Shift+Z)' });
  const clearBtn = button('Clear touch-ups', clearStrokes, { variant: 'ghost', iconName: 'Eraser', class: 'btn btn-ghost btn-sm', disabled: true });
  const syncHistory = () => { undoBtn.disabled = !undoStack.length; redoBtn.disabled = !redoStack.length; clearBtn.disabled = !strokes.length; };
  const onKey = (e) => {
    if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  };
  document.addEventListener('keydown', onKey);
  api.onCleanup(() => document.removeEventListener('keydown', onKey));

  function render() {
    octx.clearRect(0, 0, out.width, out.height);
    if (st.show === 'original' || !mask) { octx.drawImage(view, 0, 0); return; }
    if (st.show === 'mask') {
      octx.fillStyle = '#000'; octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(mask, 0, 0, out.width, out.height);
      return;
    }
    paintBackground(octx, out.width, out.height);
    const cut = makeCanvas(out.width, out.height);
    const c = cut.getContext('2d');
    c.drawImage(view, 0, 0);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(mask, 0, 0, out.width, out.height);
    octx.drawImage(cut, 0, 0);
  }

  function paintBackground(ctx, w, hh) {
    if (st.bg === 'color') { ctx.fillStyle = st.bgColor; ctx.fillRect(0, 0, w, hh); }
    else if (st.bg === 'image' && st.bgImage) {
      const b = st.bgImage, s = Math.max(w / b.width, hh / b.height);
      ctx.drawImage(b, (w - b.width * s) / 2, (hh - b.height * s) / 2, b.width * s, b.height * s);
    }
  }

  async function compute() {
    if (busy) return;
    busy = true;
    api.status.busy('Working...');
    try {
      if (st.mode === 'color') base = chromaMask(src, parseHex(st.color), st.tol, st.soft, st.contiguous);
      else {
        const key = st.mode;
        if (!cache[key]) cache[key] = st.mode === 'ai' ? await u2netMask(src, (t) => api.status.busy(t)) : await personMask(src, (t) => api.status.busy(t));
        base = refineMask(cache[key], W, H, { refine: st.refine, feather: st.feather * Math.max(1, Math.max(W, H) / 1500) });
      }
      rebuildMask();
      api.status.clear();
    } catch (e) {
      console.warn(e);
      api.status.error(e.message || String(e));
    } finally { busy = false; }
  }

  function rebuildMask() {
    if (!base) return;
    mask = makeCanvas(W, H);
    const m = mask.getContext('2d');
    m.drawImage(base, 0, 0);
    for (const s of strokes) drawStroke(m, s);
    syncHistory();
    render();
  }

  function drawStroke(m, s) {
    m.save();
    m.globalCompositeOperation = s.mode === 'erase' ? 'destination-out' : 'source-over';
    m.strokeStyle = '#fff'; m.fillStyle = '#fff';
    m.lineWidth = s.size; m.lineCap = 'round'; m.lineJoin = 'round';
    m.beginPath();
    const [x0, y0] = s.pts[0];
    m.moveTo(x0, y0);
    if (s.pts.length === 1) m.lineTo(x0 + 0.01, y0);
    for (let i = 1; i < s.pts.length; i++) m.lineTo(s.pts[i][0], s.pts[i][1]);
    m.stroke();
    m.restore();
  }

  // Pointer: brush strokes, or click-to-pick color in color mode.
  let cur = null;
  out.addEventListener('pointerdown', (e) => {
    const [px, py] = pointerPos(out, e);
    const fx = px / scale, fy = py / scale;
    if (st.mode === 'color' && st.brush === 'none') {
      const d = view.getContext('2d').getImageData(Math.min(view.width - 1, Math.floor(px)), Math.min(view.height - 1, Math.floor(py)), 1, 1).data;
      st.color = hexColor(d[0], d[1], d[2]);
      colorEl.value = st.color;
      compute();
      return;
    }
    if (st.brush === 'none' || !mask) return;
    out.setPointerCapture(e.pointerId);
    cur = { mode: st.brush, size: st.size, pts: [[fx, fy]] };
    undoStack.push(strokes); redoStack.length = 0;
    strokes = [...strokes, cur];
    drawStroke(mask.getContext('2d'), cur);
    render();
  });
  out.addEventListener('pointermove', (e) => {
    const [px, py] = pointerPos(out, e);
    if (st.brush !== 'none') {
      const r = out.getBoundingClientRect();
      const k = r.width / out.width;
      brushCursor.hidden = false;
      brushCursor.style.left = `${px * k}px`; brushCursor.style.top = `${py * k}px`;
      brushCursor.style.width = brushCursor.style.height = `${st.size * scale * k}px`;
    }
    if (!cur) return;
    const p = [px / scale, py / scale];
    const m = mask.getContext('2d');
    drawStroke(m, { ...cur, pts: [cur.pts[cur.pts.length - 1], p] });
    cur.pts.push(p);
    render();
  });
  const end = () => { if (cur) { cur = null; syncHistory(); } };
  out.addEventListener('pointerup', end);
  out.addEventListener('pointercancel', end);
  out.addEventListener('pointerleave', () => { brushCursor.hidden = true; });

  // ---- Controls ----
  const colorEl = colorInput(st.color, (v) => { st.color = v; debounce(compute); });
  const aiOpts = h('div', { class: 'stack' },
    field('Edge sharpness', slider(st.refine, { min: 0, max: 100, onChange: (v) => { st.refine = v; debounce(compute, 120); }, format: (v) => `${v}` }), 'Higher = crisper cut-out; lower = softer edges (hair, fur).'),
    field('Feather', slider(st.feather, { min: 0, max: 10, step: 0.5, onChange: (v) => { st.feather = v; debounce(compute, 120); }, format: (v) => `${v}px` })));
  const colorOpts = h('div', { class: 'stack' },
    group('Color to remove', h('div', { class: 'i2-row' }, colorEl, h('span', { class: 'i2-hint' }, 'or click the image to pick'))),
    field('Tolerance', slider(st.tol, { min: 0, max: 100, onChange: (v) => { st.tol = v; debounce(compute, 150); }, format: (v) => `${v}%` })),
    field('Edge softness', slider(st.soft, { min: 0, max: 50, onChange: (v) => { st.soft = v; debounce(compute, 150); }, format: (v) => `${v}%` })),
    checkbox('Only remove areas connected to the edges', st.contiguous, (v) => { st.contiguous = v; compute(); }));
  const modeNote = h('p', { class: 'i2-hint' });
  const syncMode = () => {
    aiOpts.hidden = st.mode === 'color';
    colorOpts.hidden = st.mode !== 'color';
    modeNote.textContent = st.mode === 'ai' ? 'General AI cut-out (U²-Net). Works for people, products, animals and objects.'
      : st.mode === 'people' ? 'Tuned for people: keeps hair, skin, clothes and accessories.'
        : 'Removes one background color, e.g. a white studio or green screen.';
  };
  syncMode();

  const bgImgDrop = dropzone({ accept: 'image/*', compact: true, label: 'Choose background image', onFiles: async ([f]) => { st.bgImage = await fileToCanvas(f, 24e6); render(); } });
  bgImgDrop.hidden = true;
  const bgColorEl = colorInput(st.bgColor, (v) => { st.bgColor = v; render(); });
  bgColorEl.hidden = true;

  const brushSeg = segmented([['none', 'Off'], ['erase', 'Erase'], ['restore', 'Restore']], st.brush, (v) => {
    st.brush = v; out.classList.toggle('i2-cross', v !== 'none'); brushCursor.hidden = v === 'none';
  });

  const formatSel = select(formats, st.format, (v) => { st.format = v; });

  api.layout(h('div', {},
    h('div', { class: 'i2-row', style: { marginBottom: '10px', justifyContent: 'space-between' } }, viewSeg, h('span', { class: 'i2-pill' }, `${W}×${H}`)),
    stage),
  [
    h('div', { class: 'panel stack' },
      group('Method', segmented([['ai', 'AI (any subject)'], ['people', 'AI (people)'], ['color', 'Remove a color']], st.mode, (v) => { st.mode = v; syncMode(); compute(); })),
      modeNote, aiOpts, colorOpts),
    h('div', { class: 'panel stack' },
      group('Touch up', brushSeg),
      field('Brush size', slider(st.size, { min: 2, max: Math.max(50, Math.round(Math.max(W, H) / 6)), onChange: (v) => { st.size = v; }, format: (v) => `${v}px` })),
      h('div', { class: 'i2-row' }, undoBtn, redoBtn, clearBtn),
      h('p', { class: 'i2-hint' }, 'Erase removes leftovers; Restore brings back parts of the subject. The Original view shows the image before any changes.')),
    h('div', { class: 'panel stack' },
      group('New background', segmented([['transparent', 'Transparent'], ['color', 'Color'], ['image', 'Image']], st.bg, (v) => {
        st.bg = v; bgColorEl.hidden = v !== 'color'; bgImgDrop.hidden = v !== 'image';
        render();
      })),
      bgColorEl, bgImgDrop,
      field('Format', formatSel),
      checkbox('Also download the mask', st.withMask, (v) => { st.withMask = v; }),
      button('Download image', () => api.run(exportAll, 'Rendering full resolution...'), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });

  async function exportAll() {
    if (!mask) throw new Error('Wait for the cut-out to finish first.');
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    paintBackground(ctx, W, H);
    const cut = makeCanvas(W, H);
    const cc = cut.getContext('2d');
    cc.drawImage(src, 0, 0);
    cc.globalCompositeOperation = 'destination-in';
    cc.drawImage(mask, 0, 0);
    ctx.drawImage(cut, 0, 0);
    const fmt = st.format;
    const blob = await encode(c, fmt, 0.92, { background: '#ffffff' });
    const items = [{ name: outName(file, fmt === 'jpg' ? 'jpg' : fmt, st.bg === 'transparent' ? '-no-bg' : '-new-bg'), blob,
      note: fmt === 'jpg' && st.bg === 'transparent' ? 'JPG has no transparency: white background' : `${W}×${H}` }];
    if (st.withMask) {
      const mc = makeCanvas(W, H);
      const m = mc.getContext('2d');
      m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
      m.drawImage(mask, 0, 0);
      items.push({ name: outName(file, 'png', '-mask'), blob: await canvasToBlob(mc, 'image/png') });
    }
    return items;
  }

  render();
  compute();
}

let tmr = null;
function debounce(fn, ms = 200) { clearTimeout(tmr); tmr = setTimeout(fn, ms); }

/** Most common color among the four corner regions (a good default background color). */
function guessBgColor(src) {
  const ctx = src.getContext('2d');
  const s = Math.max(1, Math.min(8, Math.floor(Math.min(src.width, src.height) / 20)));
  const pts = [[0, 0], [src.width - s, 0], [0, src.height - s], [src.width - s, src.height - s]];
  const counts = new Map();
  for (const [x, y] of pts) {
    const d = ctx.getImageData(x, y, s, s).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    const key = hexColor(Math.round(r / n), Math.round(g / n), Math.round(b / n));
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Chroma-key mask: alpha 0 where the pixel is within `tol`% of `rgb`, ramping to 255 over `soft`%.
 * contiguous: only remove matching pixels connected to the image border (flood fill).
 */
export function chromaMask(src, [r0, g0, b0], tol, soft, contiguous) {
  const W = src.width, H = src.height;
  const data = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const MAXD = 441.673;
  const t = (tol / 100) * MAXD, s = Math.max(1e-6, (soft / 100) * MAXD);
  const n = W * H;
  const alpha = new Uint8ClampedArray(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const dr = data[i] - r0, dg = data[i + 1] - g0, db = data[i + 2] - b0;
    const d = Math.sqrt(dr * dr + dg * dg + db * db);
    alpha[p] = d <= t ? 0 : d >= t + s ? 255 : Math.round(((d - t) / s) * 255);
    if (data[i + 3] < 255) alpha[p] = Math.min(alpha[p], data[i + 3]);
  }
  if (contiguous) {
    const reach = new Uint8Array(n);
    const q = new Int32Array(n);
    let qh = 0, qt = 0;
    const push = (p) => { if (!reach[p] && alpha[p] < 255) { reach[p] = 1; q[qt++] = p; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (qh < qt) {
      const p = q[qh++];
      const x = p % W;
      if (x > 0) push(p - 1);
      if (x < W - 1) push(p + 1);
      if (p >= W) push(p - W);
      if (p < n - W) push(p + W);
    }
    for (let p = 0; p < n; p++) if (!reach[p]) alpha[p] = 255;
  }
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;
  for (let p = 0, i = 0; p < n; p++, i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = alpha[p]; }
  ctx.putImageData(img, 0, 0);
  return c;
}

