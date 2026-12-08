import { h, dropzone, createStatus, slider, segmented, button, results, field, errorMessage, makeCanvas, canvasToBlob, baseName } from '../../ui.js';
import { IMAGE_ACCEPT, decode } from './_image-lib.js';
import { pointerPos, group } from './_image2-common.js';
import './_image2.css';

async function toCanvas(file) {
  const d = await decode(file);
  const c = makeCanvas(d.width, d.height);
  c.getContext('2d').drawImage(d.src, 0, 0);
  d.close();
  return c;
}

/**
 * Pixel difference. Returns { canvas (visual diff), changed (0..1), maxDiff, meanDiff, psnr }.
 * threshold: per-pixel max channel difference (0-255) that counts as "changed".
 */
export function diffImages(a, b, threshold = 16) {
  const W = a.width, H = a.height;
  const da = a.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const db = b.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const out = makeCanvas(W, H);
  const octx = out.getContext('2d');
  const img = octx.createImageData(W, H);
  const d = img.data;
  let changed = 0, maxDiff = 0, sum = 0, sq = 0;
  for (let i = 0; i < da.length; i += 4) {
    const dr = Math.abs(da[i] - db[i]), dg = Math.abs(da[i + 1] - db[i + 1]), dbb = Math.abs(da[i + 2] - db[i + 2]), dal = Math.abs(da[i + 3] - db[i + 3]);
    const m = Math.max(dr, dg, dbb, dal);
    sum += (dr + dg + dbb) / 3;
    sq += (dr * dr + dg * dg + dbb * dbb) / 3;
    if (m > maxDiff) maxDiff = m;
    // Dimmed grayscale of A as context; changed pixels in red (intensity by difference).
    const gray = (da[i] * 0.299 + da[i + 1] * 0.587 + da[i + 2] * 0.114) * 0.35 + 160;
    if (m > threshold) {
      changed++;
      d[i] = 255; d[i + 1] = Math.max(0, 60 - m / 4); d[i + 2] = Math.max(0, 60 - m / 4); d[i + 3] = 255;
    } else { d[i] = d[i + 1] = d[i + 2] = gray; d[i + 3] = 255; }
  }
  octx.putImageData(img, 0, 0);
  const n = W * H;
  const mse = sq / n;
  return { canvas: out, changed: changed / n, changedPx: changed, maxDiff, meanDiff: sum / n, psnr: mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse) };
}

export async function mount(root) {
  const status = createStatus();
  const files = { a: null, b: null };
  const canv = { a: null, b: null };
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  const view = h('div', { class: 'stack' });
  const resBox = h('div');

  function slot(key, label) {
    const box = h('div', { class: 'i2-slot' });
    const draw = () => {
      if (!files[key]) {
        box.replaceChildren(h('strong', {}, label), dropzone({ accept: IMAGE_ACCEPT, label: `Choose image ${key.toUpperCase()}`, onFiles: async ([f]) => {
          try { canv[key] = await toCanvas(f); files[key] = f; draw(); update(); } catch (e) { status.error(errorMessage(e)); }
        } }));
      } else {
        const url = URL.createObjectURL(files[key]);
        const thumb = h('img', { src: url, alt: files[key].name, onload: () => URL.revokeObjectURL(url) });
        box.replaceChildren(h('div', { class: 'i2-row', style: { justifyContent: 'space-between' } }, h('strong', {}, label), h('span', { class: 'i2-pill' }, `${canv[key].width}×${canv[key].height}`)),
          thumb,
          h('div', { class: 'i2-row' }, h('span', { class: 'i2-hint i2-grow', title: files[key].name }, files[key].name),
            button('Change', () => { files[key] = null; canv[key] = null; draw(); update(); }, { variant: 'ghost', class: 'btn btn-ghost btn-sm' })));
      }
    };
    draw();
    return box;
  }

  const st = { mode: 'slider', threshold: 16, pos: 0.5 };
  const modeSeg = segmented([['slider', 'Slider'], ['side', 'Side by side'], ['diff', 'Difference']], st.mode, (v) => { st.mode = v; update(); });
  const thrField = field('Difference threshold', slider(st.threshold, { min: 0, max: 128, onChange: (v) => { st.threshold = v; if (st.mode === 'diff') update(); }, format: (v) => `${v}` }), 'Pixels whose channels differ by more than this are marked red. 0 = any change.');

  wrap.append(h('div', { class: 'panel' }, h('div', { class: 'i2-two' }, slot('a', 'Image A (before)'), slot('b', 'Image B (after)'))), view, status.el, resBox);

  function bScaled() {
    const a = canv.a, b = canv.b;
    if (b.width === a.width && b.height === a.height) return b;
    const c = makeCanvas(a.width, a.height);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(b, 0, 0, a.width, a.height);
    return c;
  }

  function update() {
    resBox.replaceChildren();
    status.clear();
    if (!canv.a || !canv.b) { view.replaceChildren(); return; }
    const a = canv.a, b = bScaled();
    const sizeNote = canv.a.width !== canv.b.width || canv.a.height !== canv.b.height
      ? h('p', { class: 'note warn' }, `The images have different sizes (${canv.a.width}×${canv.a.height} vs ${canv.b.width}×${canv.b.height}). B was scaled to A's size for comparison.`) : null;
    const s = Math.min(1, 1200 / Math.max(a.width, a.height));
    const small = (c) => { const o = makeCanvas(a.width * s, a.height * s); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o; };
    let body;
    if (st.mode === 'slider') {
      const bottom = small(a), top = small(b);
      const topWrap = h('div', { class: 'i2-cmp-top' }, top);
      const line = h('div', { class: 'i2-cmp-line' }, h('div', { class: 'i2-cmp-knob' }, '⇔'));
      const cmp = h('div', { class: 'i2-cmp', role: 'slider', tabindex: 0, 'aria-label': 'Comparison position', 'aria-valuemin': 0, 'aria-valuemax': 100 },
        bottom, topWrap, line, h('span', { class: 'i2-cmp-label', style: { left: '8px' } }, 'A'), h('span', { class: 'i2-cmp-label', style: { right: '8px' } }, 'B'));
      // B is shown on the right of the divider.
      const set = (p) => {
        st.pos = Math.min(1, Math.max(0, p));
        topWrap.style.clipPath = `inset(0 0 0 ${st.pos * 100}%)`;
        line.style.left = `calc(${st.pos * 100}% - 1px)`;
        cmp.setAttribute('aria-valuenow', Math.round(st.pos * 100));
      };
      top.style.width = '100%'; top.style.height = '100%';
      let dragging = false;
      cmp.addEventListener('pointerdown', (e) => { dragging = true; cmp.setPointerCapture(e.pointerId); set(pointerPos(cmp, e, 1, 1)[0]); });
      cmp.addEventListener('pointermove', (e) => { if (dragging) set(pointerPos(cmp, e, 1, 1)[0]); });
      cmp.addEventListener('pointerup', () => { dragging = false; });
      cmp.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') set(st.pos - 0.05); if (e.key === 'ArrowRight') set(st.pos + 0.05); });
      set(st.pos);
      body = h('div', { class: 'i2-stage' }, cmp);
    } else if (st.mode === 'side') {
      body = h('div', { class: 'i2-sbs' }, h('figure', {}, small(a), h('figcaption', {}, 'A')), h('figure', {}, small(b), h('figcaption', {}, 'B')));
    } else {
      const r = diffImages(a, b, st.threshold);
      const pct = (r.changed * 100);
      body = h('div', { class: 'stack' },
        h('div', { class: 'stat-grid' },
          stat(pct < 0.01 && r.changedPx ? '<0.01%' : `${pct.toFixed(2)}%`, 'Pixels changed'),
          stat(r.changedPx.toLocaleString(), 'Changed pixels'),
          stat(r.maxDiff, 'Max difference'),
          stat(r.meanDiff.toFixed(2), 'Mean difference'),
          stat(Number.isFinite(r.psnr) ? `${r.psnr.toFixed(1)} dB` : '∞ (identical)', 'PSNR')),
        h('div', { class: 'i2-stage' }, small(r.canvas)),
        h('div', {}, button('Download difference image', async () => {
          const blob = await canvasToBlob(r.canvas, 'image/png');
          resBox.replaceChildren(results([{ name: `${baseName(files.a.name)}-vs-${baseName(files.b.name)}-diff.png`, blob }], {}));
        }, { variant: 'secondary', iconName: 'Download' })));
    }
    view.replaceChildren(h('div', { class: 'panel stack' }, h('div', { class: 'i2-row', style: { justifyContent: 'space-between' } }, modeSeg), sizeNote, body, st.mode === 'diff' ? thrField : null));
  }
}

function stat(v, label) { return h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, String(v)), h('div', { class: 'stat-label' }, label)); }
