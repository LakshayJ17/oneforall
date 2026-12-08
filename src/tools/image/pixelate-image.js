import { h, field, slider, button, segmented, colorInput, icon, makeCanvas } from '../../ui.js';
import { shell, fileToCanvas, group, tbtn, pointerPos, blurCanvas, pixelateCanvas } from './_image2-common.js';
import { encodeOut, extOf, stem, formatControls, rafThrottle, drag } from './_image3-common.js';

/** Strength 1..10 → block size / blur radius in px for an image whose shorter side is `minSide`. */
export const blockSize = (strength, minSide) => Math.max(4, Math.round(minSide * (0.006 + 0.006 * strength)));
export const blurRadius = (strength, minSide) => Math.max(3, minSide * (0.006 + 0.005 * strength));

function shapeBounds(s, W, H, pad = 0) {
  let x0, y0, x1, y1;
  if (s.type === 'free') {
    const r = s.width / 2;
    x0 = Math.min(...s.points.map((p) => p[0])) - r; y0 = Math.min(...s.points.map((p) => p[1])) - r;
    x1 = Math.max(...s.points.map((p) => p[0])) + r; y1 = Math.max(...s.points.map((p) => p[1])) + r;
  } else { x0 = Math.min(s.x0, s.x1); y0 = Math.min(s.y0, s.y1); x1 = Math.max(s.x0, s.x1); y1 = Math.max(s.y0, s.y1); }
  x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad));
  x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function shapePath(ctx, s, ox = 0, oy = 0) {
  ctx.beginPath();
  if (s.type === 'rect') ctx.rect(Math.min(s.x0, s.x1) - ox, Math.min(s.y0, s.y1) - oy, Math.abs(s.x1 - s.x0), Math.abs(s.y1 - s.y0));
  else if (s.type === 'ellipse') ctx.ellipse((s.x0 + s.x1) / 2 - ox, (s.y0 + s.y1) / 2 - oy, Math.abs(s.x1 - s.x0) / 2, Math.abs(s.y1 - s.y0) / 2, 0, 0, Math.PI * 2);
}

/**
 * Burn the shapes into `canvas` (in place, in order). Shapes are in the coordinate space of a `scale`-times larger image
 * (scale = 1 for export; < 1 for the on-screen preview). Each effect replaces the pixels: nothing of the original is kept
 * underneath, and the exported file contains only the result.
 */
export function applyShapes(canvas, shapes, scale = 1) {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d');
  const minSide = Math.min(W, H);
  for (const raw of shapes) {
    const s = scale === 1 ? raw : raw.type === 'free'
      ? { ...raw, width: raw.width * scale, points: raw.points.map(([x, y]) => [x * scale, y * scale]) }
      : { ...raw, x0: raw.x0 * scale, y0: raw.y0 * scale, x1: raw.x1 * scale, y1: raw.y1 * scale };
    const block = blockSize(s.strength, minSide), rad = blurRadius(s.strength, minSide);
    const pad = s.effect === 'blur' ? Math.ceil(rad * 3) : s.effect === 'pixelate' ? block : 0;
    const inner = shapeBounds(s, W, H, 1);
    if (inner.w < 1 || inner.h < 1) continue;
    const b = shapeBounds(s, W, H, pad);
    // Effect layer for the padded region.
    let fx;
    if (s.effect === 'solid') { fx = makeCanvas(b.w, b.h); const f = fx.getContext('2d'); f.fillStyle = s.color; f.fillRect(0, 0, b.w, b.h); }
    else {
      // Snap the region to the block grid so neighbouring shapes line up and no partial block leaks detail.
      const gx = s.effect === 'pixelate' ? Math.floor(b.x / block) * block : b.x, gy = s.effect === 'pixelate' ? Math.floor(b.y / block) * block : b.y;
      const gw = Math.min(W, b.x + b.w) - gx, gh = Math.min(H, b.y + b.h) - gy;
      const region = makeCanvas(gw, gh);
      region.getContext('2d').drawImage(canvas, gx, gy, gw, gh, 0, 0, gw, gh);
      const done = s.effect === 'pixelate' ? pixelateCanvas(region, block) : blurCanvas(region, rad);
      fx = makeCanvas(b.w, b.h);
      fx.getContext('2d').drawImage(done, b.x - gx, b.y - gy, b.w, b.h, 0, 0, b.w, b.h);
    }
    // Mask the effect layer to the shape, then stamp it with 'copy' semantics inside the shape (so even
    // transparent source pixels are replaced).
    const layer = makeCanvas(b.w, b.h);
    const l = layer.getContext('2d');
    if (s.type === 'free') {
      l.lineCap = 'round'; l.lineJoin = 'round'; l.lineWidth = s.width; l.strokeStyle = '#000'; l.fillStyle = '#000';
      l.beginPath();
      s.points.forEach(([x, y], i) => (i ? l.lineTo(x - b.x, y - b.y) : l.moveTo(x - b.x, y - b.y)));
      if (s.points.length === 1) { l.arc(s.points[0][0] - b.x, s.points[0][1] - b.y, s.width / 2, 0, Math.PI * 2); l.fill(); } else l.stroke();
    } else { shapePath(l, s, b.x, b.y); l.fillStyle = '#000'; l.fill(); }
    // Harden the mask edge: fully opaque wherever the shape covers at all, so no faint original shows through.
    const m = l.getImageData(0, 0, b.w, b.h);
    for (let i = 3; i < m.data.length; i += 4) m.data[i] = m.data[i] > 0 ? 255 : 0;
    l.putImageData(m, 0, 0);
    const mask = makeCanvas(b.w, b.h);
    mask.getContext('2d').drawImage(layer, 0, 0);
    l.globalCompositeOperation = 'source-in';
    l.drawImage(fx, 0, 0);
    // Erase the original pixels under the mask, then draw the effect.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, b.x, b.y);
    ctx.restore();
    ctx.drawImage(layer, b.x, b.y);
  }
  return canvas;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose an image',
    hint: 'Then drag over faces, names, number plates or anything else you want to hide.',
    onFiles: ([file], api) => editor(file, api),
  });
  return cleanup;
}

async function editor(file, api) {
  const img = await fileToCanvas(file, 50e6);
  const W = img.width, H = img.height;
  const scale = Math.min(1, 1400 / Math.max(W, H));
  const base = makeCanvas(W * scale, H * scale);
  { const c = base.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, base.width, base.height); }
  const view = makeCanvas(base.width, base.height);
  const vctx = view.getContext('2d');
  const st = { tool: 'rect', effect: 'pixelate', strength: 5, color: '#000000', brush: 6, format: 'png', quality: 0.92 };
  const shapes = [];
  const redo = [];
  let draft = null;

  const render = rafThrottle(() => {
    vctx.clearRect(0, 0, view.width, view.height);
    vctx.drawImage(base, 0, 0);
    applyShapes(view, draft ? [...shapes, draft] : shapes, scale);
    undoBtn.disabled = !shapes.length; redoBtn.disabled = !redo.length; clearBtn.disabled = !shapes.length;
    count.textContent = shapes.length ? `${shapes.length} area${shapes.length > 1 ? 's' : ''} hidden` : 'Nothing hidden yet: drag on the image';
  });

  const wrap = h('div', { class: 'i2-canvaswrap i2-cross', tabindex: 0, 'aria-label': 'Image: drag to hide an area' }, view);
  const brushPx = () => Math.max(6, Math.min(W, H) * (0.01 + st.brush * 0.008));
  const off = drag(wrap, {
    down: (e) => {
      const [x, y] = pointerPos(view, e, W, H);
      draft = st.tool === 'free' ? { type: 'free', points: [[x, y]], width: brushPx() } : { type: st.tool, x0: x, y0: y, x1: x, y1: y };
      Object.assign(draft, { effect: st.effect, strength: st.strength, color: st.color });
    },
    move: (e) => {
      const [x, y] = pointerPos(view, e, W, H);
      if (draft.type === 'free') { const last = draft.points[draft.points.length - 1]; if (Math.hypot(x - last[0], y - last[1]) > brushPx() / 6) draft.points.push([x, y]); }
      else { draft.x1 = Math.min(W, Math.max(0, x)); draft.y1 = Math.min(H, Math.max(0, y)); }
      render();
    },
    up: () => {
      const d = draft; draft = null;
      const big = d.type === 'free' || (Math.abs(d.x1 - d.x0) >= 3 && Math.abs(d.y1 - d.y0) >= 3);
      if (big) { shapes.push(d); redo.length = 0; }
      render();
    },
  });
  api.onCleanup(off);
  const onKey = (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || /input|textarea|select/i.test(e.target.tagName)) return;
    e.preventDefault();
    if (e.shiftKey) doRedo(); else doUndo();
  };
  document.addEventListener('keydown', onKey);
  api.onCleanup(() => document.removeEventListener('keydown', onKey));

  const doUndo = () => { if (shapes.length) { redo.push(shapes.pop()); render(); } };
  const doRedo = () => { if (redo.length) { shapes.push(redo.pop()); render(); } };
  const undoBtn = tbtn('Undo', icon('Undo2', 16), doUndo);
  const redoBtn = tbtn('Redo', icon('Redo2', 16), doRedo);
  const clearBtn = tbtn('Clear all', icon('Trash2', 16), () => { redo.length = 0; shapes.length = 0; render(); });
  const count = h('span', { class: 'i2-hint i3-count' });
  const colorField = group('Colour', colorInput(st.color, (v) => { st.color = v; }));
  const strengthField = field('Strength', slider(st.strength, { min: 1, max: 10, onChange: (v) => { st.strength = v; }, format: (v) => `${v}` }));
  const brushField = field('Brush size', slider(st.brush, { min: 1, max: 10, onChange: (v) => { st.brush = v; }, format: (v) => `${v}` }));
  const hint = h('p', { class: 'note' });
  const sync = () => {
    colorField.hidden = st.effect !== 'solid'; strengthField.hidden = st.effect === 'solid'; brushField.hidden = st.tool !== 'free';
    hint.textContent = st.effect === 'blur'
      ? 'Blur looks soft but is the weakest way to hide text. For passwords, numbers or names, use Solid.'
      : st.effect === 'pixelate' ? 'Pixelation hides faces well. For text, numbers or codes, Solid is the safest.'
        : 'Solid fully replaces the area. Nothing of the original remains in the saved file.';
  };
  sync();
  const [fmtField, qField] = await formatControls(st, {});

  api.layout(h('div', {}, h('div', { class: 'i2-toolbar' }, undoBtn, redoBtn, clearBtn, count), h('div', { class: 'i2-stage' }, wrap)), [
    h('div', { class: 'panel stack' },
      group('Draw', segmented([['rect', 'Rectangle'], ['ellipse', 'Ellipse'], ['free', 'Freehand']], st.tool, (v) => { st.tool = v; sync(); })),
      group('Hide with', segmented([['pixelate', 'Pixelate'], ['blur', 'Blur'], ['solid', 'Solid']], st.effect, (v) => { st.effect = v; sync(); })),
      strengthField, colorField, brushField, hint),
    h('div', { class: 'panel stack' },
      fmtField, qField,
      h('p', { class: 'i2-hint' }, 'The download is a new image: hidden areas are replaced for good and all metadata (location, camera, thumbnails) is removed.'),
      button('Download image', () => api.run(async () => {
        if (!shapes.length) throw new Error('Drag over the image first to mark at least one area to hide.');
        const out = makeCanvas(W, H);
        out.getContext('2d').drawImage(img, 0, 0);
        applyShapes(out, shapes, 1);
        return [{ name: `${stem(file)}-censored.${extOf(st.format)}`, blob: await encodeOut(out, st.format, st.quality), note: `${W}×${H} · ${shapes.length} area${shapes.length > 1 ? 's' : ''} hidden` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  render();
}
