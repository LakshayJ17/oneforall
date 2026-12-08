import { h, field, slider, button, segmented, colorInput, checkbox, numberInput, makeCanvas, tick } from '../../ui.js';
import { shell, group } from './_image2-common.js';
import { loadAll, rrect, encodeOut, extOf, stem, formatControls, rafThrottle } from './_image3-common.js';

/**
 * Round the corners of a canvas.
 * o: { shape: 'rounded'|'circle', unit: '%'|'px', radius: [tl,tr,br,bl], bg: null (transparent) | '#rrggbb' }
 * In % mode 100 = half of the shorter side (a pill / circle). Circle crops the centre square first.
 */
export function roundImage(img, o) {
  let w = img.width, hh = img.height, sx = 0, sy = 0;
  if (o.shape === 'circle') { const s = Math.min(w, hh); sx = Math.floor((w - s) / 2); sy = Math.floor((hh - s) / 2); w = hh = s; }
  const c = makeCanvas(w, hh);
  const ctx = c.getContext('2d');
  if (o.bg) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, w, hh); }
  const half = Math.min(w, hh) / 2;
  const radii = o.shape === 'circle' ? [half, half, half, half] : o.radius.map((r) => (o.unit === '%' ? (r / 100) * half : r));
  ctx.save();
  rrect(ctx, 0, 0, w, hh, radii);
  ctx.clip();
  ctx.drawImage(img, sx, sy, w, hh, 0, 0, w, hh);
  ctx.restore();
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    multiple: true,
    label: 'Choose images',
    hint: 'Round the corners or cut into a circle. Add several images to process them all at once.',
    onFiles: (files, api) => editor(files, api),
  });
  return cleanup;
}

async function editor(files, api) {
  const imgs = await loadAll(files, { maxPixels: 40e6 });
  const st = { shape: 'rounded', unit: '%', radius: [20, 20, 20, 20], linked: true, bgMode: 'transparent', bgColor: '#ffffff', format: 'png', quality: 0.92, index: 0 };
  const view = h('div', { class: 'i2-stage' });
  const opts = () => ({ shape: st.shape, unit: st.unit, radius: st.radius, bg: st.bgMode === 'color' || st.format === 'jpg' ? st.bgColor : null });
  const render = rafThrottle(() => {
    const src = imgs[st.index].canvas;
    const s = Math.min(1, 1000 / Math.max(src.width, src.height));
    let prev = src;
    if (s < 1) { prev = makeCanvas(src.width * s, src.height * s); const c = prev.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, prev.width, prev.height); }
    const o = opts();
    view.replaceChildren(roundImage(prev, st.unit === 'px' ? { ...o, radius: o.radius.map((r) => r * s) } : o));
    note.textContent = st.format === 'jpg' ? 'JPG has no transparency: the cut-away corners use the background colour.' : '';
    note.hidden = !note.textContent;
  });

  const maxPx = () => Math.round(Math.min(...imgs.map((i) => Math.min(i.canvas.width, i.canvas.height))) / 2);
  const radiusBox = h('div', { class: 'stack' });
  const buildRadius = () => {
    const max = st.unit === '%' ? 100 : Math.max(1, maxPx());
    st.radius = st.radius.map((r) => Math.min(r, max));
    const fmt = (v) => (st.unit === '%' ? `${v}%` : `${v} px`);
    const names = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
    radiusBox.replaceChildren(...(st.linked
      ? [field('Corner radius', slider(st.radius[0], { min: 0, max, onChange: (v) => { st.radius = [v, v, v, v]; render(); }, format: fmt }))]
      : names.map((n, i) => field(n, slider(st.radius[i], { min: 0, max, onChange: (v) => { st.radius[i] = v; render(); }, format: fmt })))));
  };
  buildRadius();
  const roundedOnly = h('div', { class: 'stack' },
    group('Radius in', segmented([['%', 'Percent'], ['px', 'Pixels']], st.unit, (v) => {
      // Convert the current value so the look stays the same.
      const half = maxPx();
      st.radius = st.radius.map((r) => (v === 'px' ? Math.round((r / 100) * half) : Math.min(100, Math.round((r / half) * 100))));
      st.unit = v; buildRadius(); render();
    })),
    radiusBox,
    checkbox('Same radius on all corners', st.linked, (v) => { st.linked = v; if (v) st.radius = [st.radius[0], st.radius[0], st.radius[0], st.radius[0]]; buildRadius(); render(); }));
  const bgColorEl = colorInput(st.bgColor, (v) => { st.bgColor = v; render(); });
  const syncBg = () => { bgColorEl.hidden = !(st.bgMode === 'color' || st.format === 'jpg'); };
  const note = h('p', { class: 'i2-hint', hidden: true });
  const [fmtField, qField] = await formatControls(st, { onChange: () => { syncBg(); render(); } });
  syncBg();

  const picker = imgs.length > 1 ? h('div', { class: 'i3-thumbs' }, imgs.map((im, i) => {
    const t = makeCanvas(56, 56); const s = Math.max(56 / im.canvas.width, 56 / im.canvas.height);
    t.getContext('2d').drawImage(im.canvas, (56 - im.canvas.width * s) / 2, (56 - im.canvas.height * s) / 2, im.canvas.width * s, im.canvas.height * s);
    const b = h('button', { type: 'button', class: 'i3-thumb' + (i === 0 ? ' active' : ''), title: im.file.name, 'aria-label': `Preview ${im.file.name}`, onclick: () => {
      st.index = i; picker.querySelectorAll('.i3-thumb').forEach((x) => x.classList.remove('active')); b.classList.add('active'); render();
    } }, t);
    return b;
  })) : null;

  api.layout(h('div', { class: 'stack' }, view, picker), [
    h('div', { class: 'panel stack' },
      group('Shape', segmented([['rounded', 'Rounded corners'], ['circle', 'Circle']], st.shape, (v) => { st.shape = v; roundedOnly.hidden = v === 'circle'; render(); })),
      roundedOnly,
      group('Background', h('div', { class: 'i2-row' }, segmented([['transparent', 'Transparent'], ['color', 'Colour']], st.bgMode, (v) => { st.bgMode = v; syncBg(); render(); }), bgColorEl))),
    h('div', { class: 'panel stack' },
      fmtField, qField, note,
      imgs.failed.length ? h('p', { class: 'note warn' }, `Skipped (could not be read): ${imgs.failed.join(', ')}`) : null,
      button(imgs.length > 1 ? `Round ${imgs.length} images` : 'Download image', () => api.run(async () => {
        const items = [];
        for (let i = 0; i < imgs.length; i++) {
          api.status.busy(`Processing ${i + 1} of ${imgs.length}...`, i / imgs.length);
          await tick();
          const c = roundImage(imgs[i].canvas, opts());
          items.push({ name: `${stem(imgs[i].file)}-${st.shape === 'circle' ? 'circle' : 'rounded'}.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality, st.bgColor), note: `${c.width}×${c.height}` });
        }
        return { items, zipName: 'rounded-images.zip' };
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ]);
  render();
}
