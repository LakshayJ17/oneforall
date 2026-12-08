import { h, dropzone, field, select, slider, button, numberInput, createStatus, results, errorMessage, segmented } from '../../ui.js';
import { IMAGE_ACCEPT, decode, encode, outName, formatOf, availableFormats } from './_image-lib.js';

const ASPECTS = [['free', 'Free'], ['orig', 'Original'], ['1:1', '1:1'], ['4:3', '4:3'], ['3:2', '3:2'], ['16:9', '16:9'], ['4:5', '4:5'], ['9:16', '9:16'], ['3:4', '3:4']];
const MIN = 4;

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif']);
  let dec = null;
  let file = null;
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);

  const start = () => {
    if (dec) { dec.close(); dec = null; }
    wrap.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, label: 'Choose an image to crop', onFiles: ([f]) => load(f) }));
  };

  async function load(f) {
    try {
      const d = await decode(f);
      if (dec) dec.close();
      dec = d; file = f;
      editor();
    } catch (e) { start(); wrap.append(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e))); }
  }

  function editor() {
    const W = dec.width, H = dec.height;
    const o = { aspect: 'free', format: formatOf(file) && formats.some(([k]) => k === formatOf(file)) ? formatOf(file) : 'png', quality: 92 };
    let r = { x: Math.round(W * 0.1), y: Math.round(H * 0.1), w: Math.round(W * 0.8), h: Math.round(H * 0.8) };

    // Display canvas (downscaled for speed; crop is taken from the full-res source).
    const s = Math.min(1, 1600 / Math.max(W, H));
    const view = document.createElement('canvas');
    view.width = Math.max(1, Math.round(W * s)); view.height = Math.max(1, Math.round(H * s));
    view.getContext('2d').drawImage(dec.src, 0, 0, view.width, view.height);
    const box = h('div', { class: 'ofa-img-cropbox' }, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((k) => h('span', { class: 'ofa-img-handle', 'data-h': k })));
    const cw = h('div', { class: 'ofa-img-cropwrap' }, view, box);

    const nx = numberInput(0, { min: 0, onChange: () => fromInputs() });
    const ny = numberInput(0, { min: 0, onChange: () => fromInputs() });
    const nw = numberInput(0, { min: MIN, onChange: () => fromInputs('w') });
    const nh = numberInput(0, { min: MIN, onChange: () => fromInputs('h') });
    const sizeOut = h('span', { class: 'pill' });

    const ratio = () => {
      if (o.aspect === 'free') return null;
      if (o.aspect === 'orig') return W / H;
      const [a, b] = o.aspect.split(':').map(Number);
      return a / b;
    };

    function paint() {
      box.style.left = `${(r.x / W) * 100}%`;
      box.style.top = `${(r.y / H) * 100}%`;
      box.style.width = `${(r.w / W) * 100}%`;
      box.style.height = `${(r.h / H) * 100}%`;
      if (document.activeElement !== nx) nx.value = Math.round(r.x);
      if (document.activeElement !== ny) ny.value = Math.round(r.y);
      if (document.activeElement !== nw) nw.value = Math.round(r.w);
      if (document.activeElement !== nh) nh.value = Math.round(r.h);
      sizeOut.textContent = `${Math.round(r.w)} × ${Math.round(r.h)} px`;
    }

    function applyAspect() {
      const k = ratio();
      if (!k) return paint();
      // Largest centered rect of ratio k that fits in 90% of the image.
      let w = W * 0.9, hh = w / k;
      if (hh > H * 0.9) { hh = H * 0.9; w = hh * k; }
      r = { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh };
      paint();
    }

    function fromInputs(changed) {
      const k = ratio();
      let w = Math.max(MIN, nw.valueAsNumber || MIN), hh = Math.max(MIN, nh.valueAsNumber || MIN);
      if (k) { if (changed === 'h') w = hh * k; else hh = w / k; }
      w = Math.min(w, W); hh = Math.min(hh, H);
      if (k) { if (w / hh > k) w = hh * k; else hh = w / k; }
      const x = Math.min(Math.max(0, nx.valueAsNumber || 0), W - w);
      const y = Math.min(Math.max(0, ny.valueAsNumber || 0), H - hh);
      r = { x, y, w, h: hh };
      paint();
    }

    // ---- pointer interaction ----
    let drag = null;
    const toImg = (e) => { const b = cw.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * W, y: ((e.clientY - b.top) / b.height) * H }; };
    cw.addEventListener('pointerdown', (e) => {
      const handle = e.target.dataset && e.target.dataset.h;
      const p = toImg(e);
      let mode = handle || (e.target === box ? 'move' : null);
      if (!mode) {
        // Drag on the image outside the box: draw a new selection from this point.
        r = { x: p.x, y: p.y, w: 0, h: 0 };
        mode = 'se';
      }
      drag = { mode, p0: p, r0: { ...r } };
      cw.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cw.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = toImg(e);
      const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
      const r0 = drag.r0;
      if (drag.mode === 'move') {
        r = { ...r0, x: clamp(r0.x + dx, 0, W - r0.w), y: clamp(r0.y + dy, 0, H - r0.h) };
        return paint();
      }
      const m = drag.mode;
      const left = m.includes('w'), right = m.includes('e'), top = m.includes('n'), bottom = m.includes('s');
      let L = r0.x, R = r0.x + r0.w, T = r0.y, B = r0.y + r0.h;
      if (left) L = clamp(L + dx, 0, R - MIN);
      if (right) R = clamp(R + dx, L + MIN, W);
      if (top) T = clamp(T + dy, 0, B - MIN);
      if (bottom) B = clamp(B + dy, T + MIN, H);
      const k = ratio();
      if (!k) { r = { x: L, y: T, w: R - L, h: B - T }; return paint(); }
      const sx = left ? -1 : right ? 1 : 0;
      const sy = top ? -1 : bottom ? 1 : 0;
      const ax = left ? r0.x + r0.w : right ? r0.x : r0.x + r0.w / 2;
      const ay = top ? r0.y + r0.h : bottom ? r0.y : r0.y + r0.h / 2;
      let w = sx && sy ? Math.max(R - L, (B - T) * k) : sx ? R - L : (B - T) * k;
      const maxW = sx > 0 ? W - ax : sx < 0 ? ax : 2 * Math.min(ax, W - ax);
      const maxH = sy > 0 ? H - ay : sy < 0 ? ay : 2 * Math.min(ay, H - ay);
      w = Math.max(MIN, Math.min(w, maxW, maxH * k));
      const hh = w / k;
      r = {
        x: sx > 0 ? ax : sx < 0 ? ax - w : ax - w / 2,
        y: sy > 0 ? ay : sy < 0 ? ay - hh : ay - hh / 2,
        w, h: hh,
      };
      paint();
    });
    const end = () => {
      if (drag && (r.w < MIN || r.h < MIN)) { r = drag.r0; paint(); }
      drag = null;
    };
    cw.addEventListener('pointerup', end);
    cw.addEventListener('pointercancel', end);

    const qField = field('Quality', slider(o.quality, { min: 10, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
    const syncQ = () => { qField.hidden = o.format === 'png'; };
    syncQ();
    const resBox = h('div');
    const cropBtn = button('Crop image', async () => {
      cropBtn.disabled = true;
      status.busy('Cropping...');
      try {
        const x = Math.round(r.x), y = Math.round(r.y);
        const w = Math.max(1, Math.min(Math.round(r.w), W - x)), hh = Math.max(1, Math.min(Math.round(r.h), H - y));
        const c = document.createElement('canvas');
        c.width = w; c.height = hh;
        c.getContext('2d').drawImage(dec.src, x, y, w, hh, 0, 0, w, hh);
        const blob = await encode(c, o.format, o.quality / 100);
        status.clear();
        resBox.replaceChildren(results([{ name: outName(file, o.format, '-cropped'), blob, note: `${w}×${hh}` }], { onReset: start }));
        resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { status.error(errorMessage(e)); } finally { cropBtn.disabled = false; }
    }, { iconName: 'Crop', class: 'btn btn-primary btn-lg' });

    wrap.replaceChildren(
      h('div', { class: 'ofa-img-layout' },
        h('div', { class: 'card' },
          h('div', { class: 'ofa-img-headrow' }, h('h3', {}, file.name), h('span', { class: 'row', style: { alignItems: 'center' } }, sizeOut, button('Change image', start, { variant: 'ghost', iconName: 'RefreshCw' }))),
          h('div', { class: 'ofa-img-stage' }, cw),
          h('p', { class: 'field-hint', style: { marginTop: '8px' } }, 'Drag the box to move it, drag the handles to resize, or drag on the image to draw a new selection.')),
        h('div', { class: 'ofa-img-side' },
          h('div', { class: 'card stack' },
            field('Aspect ratio', segmented(ASPECTS, o.aspect, (v) => { o.aspect = v; applyAspect(); })),
            h('div', { class: 'grid2' }, field('X (px)', nx), field('Y (px)', ny), field('Width (px)', nw), field('Height (px)', nh)),
            h('div', { class: 'row' },
              button('Select all', () => { o.aspect === 'free' || o.aspect === 'orig' ? (r = { x: 0, y: 0, w: W, h: H }, paint()) : applyAspect(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
              button('Center', () => { r = { ...r, x: (W - r.w) / 2, y: (H - r.h) / 2 }; paint(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' })),
            field('Output format', select(formats, o.format, (v) => { o.format = v; syncQ(); })),
            qField),
          h('div', { class: 'run-row' }, cropBtn),
          status.el)),
      resBox);
    paint();
  }

  start();
  return () => { if (dec) dec.close(); };
}

function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }
