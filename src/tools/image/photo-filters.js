import { h, field, slider, button, colorInput, makeCanvas, tick } from '../../ui.js';
import { shell, group } from './_image2-common.js';
import { FILTERS, applyFilter, fromHex } from './_image3-core.js';
import { loadAll, scaleCanvas, encodeOut, extOf, stem, formatControls, rafThrottle } from './_image3-common.js';

/** Filtered copy of a canvas (full resolution). */
export function filterCanvas(src, id, opts) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  applyFilter(img.data, c.width, c.height, id, opts);
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    multiple: true,
    label: 'Choose photos',
    hint: 'Pick a look, fine-tune it, and apply it to one photo or a whole batch.',
    onFiles: (files, api) => editor(files, api),
  });
  return cleanup;
}

async function editor(files, api) {
  const imgs = await loadAll(files, { maxPixels: 40e6 });
  const st = { filter: 'vintage', intensity: 100, vignette: 0, grain: 0, duoA: '#1b1464', duoB: '#ffcd50', index: 0, compare: false, format: 'jpg', quality: 0.92 };
  const opts = () => ({ intensity: st.intensity / 100, vignette: st.vignette / 100, grain: st.grain / 100, duo: [fromHex(st.duoA) || [0, 0, 0], fromHex(st.duoB) || [255, 255, 255]] });
  let preview, thumbSrc;
  const view = h('div', { class: 'i2-stage' });
  const setImage = (i) => {
    st.index = i;
    const src = imgs[i].canvas;
    const s = Math.min(1, 1100 / Math.max(src.width, src.height));
    preview = s < 1 ? scaleCanvas(src, src.width * s, src.height * s) : src;
    const t = Math.min(1, 150 / Math.max(src.width, src.height));
    thumbSrc = scaleCanvas(preview, Math.max(1, src.width * t), Math.max(1, src.height * t));
    buildGrid();
    render();
  };
  const render = rafThrottle(() => {
    const c = st.compare ? preview : filterCanvas(preview, st.filter, opts());
    view.replaceChildren(c, h('span', { class: 'i2-cmp-label i3-tag' }, st.compare ? 'Original' : FILTERS.find((f) => f.id === st.filter).label));
  });

  const grid = h('div', { class: 'i3-filters', role: 'radiogroup', 'aria-label': 'Filter' });
  function buildGrid() {
    grid.replaceChildren(...FILTERS.map((f) => {
      const c = filterCanvas(thumbSrc, f.id, { duo: opts().duo });
      const b = h('button', { type: 'button', class: 'i3-filter' + (f.id === st.filter ? ' active' : ''), role: 'radio', 'aria-checked': String(f.id === st.filter), 'data-id': f.id,
        onclick: () => { st.filter = f.id; grid.querySelectorAll('.i3-filter').forEach((x) => { const on = x.dataset.id === f.id; x.classList.toggle('active', on); x.setAttribute('aria-checked', String(on)); }); sync(); render(); } }, c, h('span', {}, f.label));
      return b;
    }));
  }
  const duoField = group('Duotone colours', h('div', { class: 'i2-row' },
    colorInput(st.duoA, (v) => { st.duoA = v; render(); }), h('span', { class: 'i2-hint' }, 'shadows'),
    colorInput(st.duoB, (v) => { st.duoB = v; render(); }), h('span', { class: 'i2-hint' }, 'highlights')));
  const intensityField = field('Intensity', slider(st.intensity, { min: 0, max: 100, onChange: (v) => { st.intensity = v; render(); }, format: (v) => `${v}%` }));
  const sync = () => { duoField.hidden = st.filter !== 'duotone'; intensityField.hidden = st.filter === 'none'; };
  sync();

  const cmp = button('Hold to see original', () => {}, { variant: 'secondary', iconName: 'Eye' });
  const on = (e) => { e.preventDefault(); st.compare = true; render(); };
  const off = () => { if (st.compare) { st.compare = false; render(); } };
  cmp.addEventListener('pointerdown', on); cmp.addEventListener('pointerup', off); cmp.addEventListener('pointerleave', off); cmp.addEventListener('pointercancel', off);
  cmp.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') on(e); });
  cmp.addEventListener('keyup', off); cmp.addEventListener('blur', off);

  const picker = imgs.length > 1 ? h('div', { class: 'i3-thumbs' }, imgs.map((im, i) => {
    const t = makeCanvas(56, 56); const s = Math.max(56 / im.canvas.width, 56 / im.canvas.height);
    t.getContext('2d').drawImage(im.canvas, (56 - im.canvas.width * s) / 2, (56 - im.canvas.height * s) / 2, im.canvas.width * s, im.canvas.height * s);
    const b = h('button', { type: 'button', class: 'i3-thumb' + (i === 0 ? ' active' : ''), title: im.file.name, 'aria-label': `Preview ${im.file.name}`, onclick: () => {
      picker.querySelectorAll('.i3-thumb').forEach((x) => x.classList.remove('active')); b.classList.add('active'); setImage(i);
    } }, t);
    return b;
  })) : null;
  const [fmtField, qField] = await formatControls(st, { keys: ['jpg', 'png', 'webp'] });

  api.layout(h('div', { class: 'stack' }, view, h('div', { class: 'i2-row' }, cmp), picker, grid), [
    h('div', { class: 'panel stack' },
      intensityField, duoField,
      field('Extra vignette', slider(st.vignette, { min: 0, max: 100, onChange: (v) => { st.vignette = v; render(); }, format: (v) => (v ? `${v}%` : 'Off') })),
      field('Extra film grain', slider(st.grain, { min: 0, max: 100, onChange: (v) => { st.grain = v; render(); }, format: (v) => (v ? `${v}%` : 'Off') }))),
    h('div', { class: 'panel stack' },
      fmtField, qField,
      imgs.failed.length ? h('p', { class: 'note warn' }, `Skipped (could not be read): ${imgs.failed.join(', ')}`) : null,
      h('p', { class: 'i2-hint' }, 'Saved at full resolution.'),
      button(imgs.length > 1 ? `Apply to ${imgs.length} photos` : 'Download photo', () => api.run(async () => {
        if (st.filter === 'none' && !st.vignette && !st.grain) throw new Error('Pick a filter first.');
        const items = [];
        for (let i = 0; i < imgs.length; i++) {
          api.status.busy(`Applying filter ${i + 1} of ${imgs.length}...`, i / imgs.length);
          await tick(); await new Promise((r) => requestAnimationFrame(r));
          const c = filterCanvas(imgs[i].canvas, st.filter, opts());
          items.push({ name: `${stem(imgs[i].file)}-${st.filter}.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality), note: `${c.width}×${c.height}` });
        }
        return { items, zipName: 'filtered-photos.zip' };
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  setImage(0);
}
