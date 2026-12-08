import { h, field, select, slider, button, segmented, makeCanvas } from '../../ui.js';
import { encode, outName, availableFormats, formatOf } from './_image-lib.js';
import { shell, fileToCanvas, previewCanvas, pointerPos, group, blurCanvas, pixelateCanvas, cropCanvas } from './_image2-common.js';
import { detectFaces } from './_image2-ai.js';

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp']);
  const { cleanup } = shell(root, {
    label: 'Choose a photo',
    hint: 'Faces are detected on your device. You can also draw areas to blur by hand.',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

async function editor(file, api, formats) {
  const src = await fileToCanvas(file, 48e6);
  const W = src.width, H = src.height;
  const view = previewCanvas(src, 1400);
  const k = view.scale;
  const fmt0 = formatOf(file);
  const st = {
    effect: 'blur', strength: 60, shape: 'ellipse', pad: 15, conf: 50, drawMode: false,
    format: formats.some(([f]) => f === fmt0) ? fmt0 : 'jpg',
  };
  /** boxes in full-res pixels: {x,y,w,h,on,manual,score} */
  let boxes = [];

  const out = makeCanvas(view.width, view.height);
  const overlay = h('div', { class: 'i2-overlay' });
  const wrapEl = h('div', { class: 'i2-canvaswrap' }, out, overlay);
  const count = h('span', { class: 'i2-pill' }, 'Detecting...');
  const stage = h('div', { class: 'i2-stage' }, wrapEl);

  /** Expand a box by pad% on each side (more on top for hair/forehead), clamped to the image. */
  function region(b) {
    const px = (b.w * st.pad) / 100, py = (b.h * st.pad) / 100;
    const x = Math.max(0, b.x - px), y = Math.max(0, b.y - py * (b.manual ? 1 : 1.4));
    const x2 = Math.min(W, b.x + b.w + px), y2 = Math.min(H, b.y + b.h + py);
    return { x, y, w: x2 - x, h: y2 - y };
  }

  /** Apply the effect to target (a copy of the image at scale s). */
  function applyEffects(target, s) {
    const ctx = target.getContext('2d');
    for (const b of boxes) {
      if (!b.on) continue;
      const r = region(b);
      const rx = r.x * s, ry = r.y * s, rw = Math.max(1, r.w * s), rh = Math.max(1, r.h * s);
      const minSide = Math.min(rw, rh);
      let piece;
      if (st.effect === 'blur') {
        const radius = Math.max(2, minSide * (st.strength / 100) * 0.22);
        const pad = Math.ceil(radius * 2);
        const x0 = Math.max(0, Math.floor(rx - pad)), y0 = Math.max(0, Math.floor(ry - pad));
        const x1 = Math.min(target.width, Math.ceil(rx + rw + pad)), y1 = Math.min(target.height, Math.ceil(ry + rh + pad));
        piece = { c: blurCanvas(cropCanvas(target, x0, y0, x1 - x0, y1 - y0), radius), x: x0, y: y0 };
      } else if (st.effect === 'pixelate') {
        const size = Math.max(3, minSide * (st.strength / 100) * 0.16);
        piece = { c: pixelateCanvas(cropCanvas(target, Math.floor(rx), Math.floor(ry), Math.ceil(rw), Math.ceil(rh)), size), x: Math.floor(rx), y: Math.floor(ry) };
      } else {
        piece = null;
      }
      ctx.save();
      ctx.beginPath();
      if (st.shape === 'ellipse') ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      else ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      if (piece) ctx.drawImage(piece.c, piece.x, piece.y);
      else { ctx.fillStyle = '#000'; ctx.fillRect(rx, ry, rw, rh); }
      ctx.restore();
    }
  }

  function render() {
    const c = out.getContext('2d');
    c.drawImage(view, 0, 0);
    applyEffects(out, k);
    drawBoxes();
    const on = boxes.filter((b) => b.on).length;
    count.textContent = `${boxes.filter((b) => !b.manual).length} face${boxes.filter((b) => !b.manual).length === 1 ? '' : 's'} found · ${on} area${on === 1 ? '' : 's'} hidden`;
  }

  function drawBoxes() {
    overlay.replaceChildren(...boxes.map((b, i) => {
      const r = region(b);
      const el = h('div', {
        class: 'i2-box' + (b.on ? '' : ' off') + (b.manual ? ' manual' : ''),
        title: b.on ? 'Click to keep this area visible' : 'Click to hide this area',
        style: { left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%`, pointerEvents: st.drawMode ? 'none' : 'auto' },
        onclick: (e) => { if (e.target.closest('.i2-boxx')) return; b.on = !b.on; render(); },
      }, b.manual ? h('button', { type: 'button', class: 'i2-boxx', title: 'Remove area', onclick: () => { boxes.splice(i, 1); render(); } }, '×') : null);
      return el;
    }));
  }

  // Manual drawing of areas.
  let drag = null;
  wrapEl.addEventListener('pointerdown', (e) => {
    if (!st.drawMode) return;
    const [x, y] = pointerPos(out, e);
    drag = { x0: x / k, y0: y / k, el: h('div', { class: 'i2-drawrect' }) };
    overlay.append(drag.el);
    wrapEl.setPointerCapture(e.pointerId);
  });
  wrapEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [x, y] = pointerPos(out, e);
    drag.x1 = Math.min(W, Math.max(0, x / k)); drag.y1 = Math.min(H, Math.max(0, y / k));
    const l = Math.min(drag.x0, drag.x1), t = Math.min(drag.y0, drag.y1);
    Object.assign(drag.el.style, { left: `${(l / W) * 100}%`, top: `${(t / H) * 100}%`, width: `${(Math.abs(drag.x1 - drag.x0) / W) * 100}%`, height: `${(Math.abs(drag.y1 - drag.y0) / H) * 100}%` });
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.x1 != null && Math.abs(d.x1 - d.x0) > 4 / k && Math.abs(d.y1 - d.y0) > 4 / k) {
      boxes.push({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1), w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0), on: true, manual: true });
    }
    render();
  };
  wrapEl.addEventListener('pointerup', endDrag);
  wrapEl.addEventListener('pointercancel', endDrag);

  async function detect() {
    api.status.busy('Looking for faces...');
    try {
      const found = await detectFaces(src, { minConfidence: st.conf / 100, onStatus: (t) => api.status.busy(t) });
      boxes = [...found.map((f) => ({ ...f, on: true, manual: false })), ...boxes.filter((b) => b.manual)];
      api.status.clear();
      if (!found.length) api.status.info('No faces found. Lower the sensitivity, or draw areas by hand with "Draw area".');
    } catch (e) {
      console.warn(e);
      api.status.error(`Face detection failed: ${e.message || e}. You can still draw areas by hand.`);
    }
    render();
  }

  const drawBtn = button('Draw area', () => {
    st.drawMode = !st.drawMode;
    drawBtn.classList.toggle('btn-primary', st.drawMode);
    drawBtn.classList.toggle('btn-secondary', !st.drawMode);
    wrapEl.classList.toggle('i2-cross', st.drawMode);
    drawBoxes();
  }, { variant: 'secondary', iconName: 'SquareDashed' });

  api.layout(h('div', {},
    h('div', { class: 'i2-row', style: { marginBottom: '10px', justifyContent: 'space-between' } }, count,
      h('div', { class: 'i2-row' }, drawBtn,
        button('All', () => { boxes.forEach((b) => { b.on = true; }); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }),
        button('None', () => { boxes.forEach((b) => { b.on = false; }); render(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' }))),
    stage,
    h('p', { class: 'i2-hint', style: { marginTop: '8px' } }, 'Click a box to switch it on or off. Use "Draw area" to drag out extra areas (license plates, names, screens).')),
  [
    h('div', { class: 'panel stack' },
      group('Effect', segmented([['blur', 'Blur'], ['pixelate', 'Pixelate'], ['black', 'Black box']], st.effect, (v) => { st.effect = v; render(); })),
      field('Strength', slider(st.strength, { min: 10, max: 100, onChange: (v) => { st.strength = v; render(); }, format: (v) => `${v}%` })),
      group('Shape', segmented([['ellipse', 'Oval'], ['rect', 'Rectangle']], st.shape, (v) => { st.shape = v; render(); })),
      field('Extra margin', slider(st.pad, { min: 0, max: 60, onChange: (v) => { st.pad = v; render(); }, format: (v) => `${v}%` })),
      field('Detection sensitivity', slider(100 - st.conf, { min: 10, max: 80, onChange: (v) => { st.conf = 100 - v; }, format: (v) => `${v}%` }), 'Higher finds more (and smaller) faces but may add false matches.'),
      button('Detect again', detect, { variant: 'secondary', iconName: 'ScanFace' })),
    h('div', { class: 'panel stack' },
      field('Format', select(formats, st.format, (v) => { st.format = v; })),
      button('Download image', () => api.run(async () => {
        if (!boxes.some((b) => b.on)) throw new Error('Nothing to blur: no areas are switched on.');
        const c = makeCanvas(W, H);
        c.getContext('2d').drawImage(src, 0, 0);
        applyEffects(c, 1);
        const blob = await encode(c, st.format, 0.92);
        return [{ name: outName(file, st.format, '-blurred'), blob, note: `${boxes.filter((b) => b.on).length} areas hidden` }];
      }, 'Rendering full resolution...'), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });

  render();
  await detect();
}
