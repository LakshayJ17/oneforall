import { simpleTool, h, field, select, numberInput, checkbox, segmented, slider } from '../../ui.js';
import { IMAGE_ACCEPT, decode, drawScaled, encode, outName, formatOf, describeDims, availableFormats } from './_image-lib.js';

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif', 'bmp', 'gif']);
  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images',
    dropHint: 'Resize one image or a whole batch.',
    describe: describeDims,
    actionLabel: 'Resize images',
    defaults: { mode: 'px', width: 1280, height: 720, keep: true, percent: 50, fit: 'contain', format: 'same', quality: 90, upscale: true },
    async onFiles(state) {
      // Seed width/height from the first image so the inputs start sensible.
      if (state.files[0] && state.files[0] !== state.seedFile) {
        try { const d = await decode(state.files[0]); state.opts.width = d.width; state.opts.height = d.height; state.firstRatio = d.width / d.height; d.close(); state.seedFile = state.files[0]; } catch { /* ignore */ }
      }
    },
    options: (state) => {
      const o = state.opts;
      const ratio = state.firstRatio || 16 / 9;
      const pxBox = h('div', { class: 'stack' });
      const pctBox = h('div', { class: 'stack' });
      const wIn = numberInput(o.width, { min: 1, max: 20000, onChange: (v) => { o.width = v; if (o.keep && state.files.length === 1 && v) { o.height = Math.round(v / ratio); hIn.value = o.height; } } });
      const hIn = numberInput(o.height, { min: 1, max: 20000, onChange: (v) => { o.height = v; if (o.keep && state.files.length === 1 && v) { o.width = Math.round(v * ratio); wIn.value = o.width; } } });
      const fitSel = field('When aspect ratio differs', select([
        ['contain', 'Fit inside box (keep ratio)'],
        ['cover', 'Fill box and crop edges'],
        ['stretch', 'Stretch to exact size'],
      ], o.fit, (v) => { o.fit = v; }));
      const syncKeep = () => { fitSel.hidden = !!o.keep && state.files.length === 1; };
      pxBox.append(
        h('div', { class: 'grid2' }, field('Width (px)', wIn), field('Height (px)', hIn)),
        checkbox('Lock aspect ratio', o.keep, (v) => { o.keep = v; syncKeep(); }),
        fitSel,
        checkbox('Allow enlarging smaller images', o.upscale, (v) => { o.upscale = v; }));
      syncKeep();
      pctBox.append(field('Scale', slider(o.percent, { min: 1, max: 400, onChange: (v) => { o.percent = v; }, format: (v) => `${v}%` })));
      const show = () => { pxBox.hidden = o.mode !== 'px'; pctBox.hidden = o.mode !== 'pct'; };
      show();
      return h('div', {},
        segmented([['px', 'By pixels'], ['pct', 'By percentage']], o.mode, (v) => { o.mode = v; show(); }),
        pxBox, pctBox,
        h('div', { class: 'grid2' },
          field('Format', select([['same', 'Same as input'], ...formats], o.format, (v) => { o.format = v; })),
          field('Quality', slider(o.quality, { min: 10, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }))),
        state.files.length > 1 && o.keep ? h('p', { class: 'note' }, 'With several images and the ratio locked, each image is fitted inside the width × height box.') : null);
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Resizing ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const dec = await decode(f);
        try {
          const canvas = resizeCanvas(dec, o, state.files.length === 1);
          let fmt = o.format === 'same' ? (formatOf(f) || 'png') : o.format;
          if (fmt === 'ico' || (fmt === 'avif' && !formats.some(([k]) => k === 'avif')) || (fmt === 'webp' && !formats.some(([k]) => k === 'webp'))) fmt = 'png';
          const blob = await encode(canvas, fmt, o.quality / 100);
          items.push({ name: outName(f, fmt, `-${canvas.width}x${canvas.height}`), blob, note: `${dec.width}×${dec.height} → ${canvas.width}×${canvas.height}` });
        } finally { dec.close(); }
      }
      return { items, zipName: 'resized-images.zip' };
    },
  });
}

function resizeCanvas(dec, o, single) {
  const W = dec.width, H = dec.height;
  if (o.mode === 'pct') {
    const s = (o.percent || 100) / 100;
    return drawScaled(dec, Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)));
  }
  const bw = Math.max(1, Math.round(o.width || W));
  const bh = Math.max(1, Math.round(o.height || H));
  // Single image with lock: inputs are already ratio-consistent; draw exactly.
  const fit = o.keep ? (single ? 'exact' : 'contain') : o.fit;
  if (fit === 'exact' || fit === 'stretch') {
    let [w, hh] = [bw, bh];
    if (!o.upscale && (w > W || hh > H)) { const s = Math.min(W / w, H / hh); w = Math.round(w * s); hh = Math.round(hh * s); }
    return drawScaled(dec, w, hh);
  }
  if (fit === 'contain') {
    let s = Math.min(bw / W, bh / H);
    if (!o.upscale) s = Math.min(1, s);
    return drawScaled(dec, Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)));
  }
  // cover: scale to fill, center-crop to the box
  let s = Math.max(bw / W, bh / H);
  let tw = bw, th = bh;
  if (!o.upscale && s > 1) { s = 1; tw = Math.min(bw, W); th = Math.min(bh, H); }
  const sw = tw / s, sh = th / s;
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(dec.src, (W - sw) / 2, (H - sh) / 2, sw, sh, 0, 0, tw, th);
  return c;
}
