import { h, simpleTool, field, select, slider, segmented, makeCanvas } from '../../ui.js';
import { RASTER_ACCEPT, decode, encode, outName, formatOf, availableFormats, describeDims } from './_image-lib.js';
import { group } from './_image2-common.js';

const MAX_SIDE = 16384;
const MAX_PIXELS = 40e6;

/** Run the Lanczos worker on a canvas → new canvas dw×dh. */
export function lanczosResize(canvas, dw, dh, { sharpen = 0, radius = 1, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./_image2-lanczos.worker.js', import.meta.url), { type: 'module' });
    const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.progress != null) { onProgress && onProgress(m.progress); return; }
      worker.terminate();
      if (m.error) return reject(new Error(m.error));
      const out = makeCanvas(m.w, m.h);
      out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.data), m.w, m.h), 0, 0);
      resolve(out);
    };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'The resampling worker failed (the image may be too large for memory).')); };
    worker.postMessage({ id: 1, data: img.data.buffer, w: canvas.width, h: canvas.height, dw, dh, sharpen, radius }, [img.data.buffer]);
  });
}

/** Clamp a target size to browser-safe limits, keeping aspect. */
export function capSize(w, h, factor) {
  let dw = Math.round(w * factor), dh = Math.round(h * factor);
  let s = 1;
  if (dw > MAX_SIDE || dh > MAX_SIDE) s = Math.min(s, MAX_SIDE / Math.max(dw, dh));
  if (dw * dh * s * s > MAX_PIXELS) s = Math.min(s, Math.sqrt(MAX_PIXELS / (dw * dh)));
  return { dw: Math.max(1, Math.floor(dw * s)), dh: Math.max(1, Math.floor(dh * s)), capped: s < 1 };
}

export async function mount(root) {
  const formats = await availableFormats(['png', 'jpg', 'webp']);
  simpleTool(root, {
    accept: RASTER_ACCEPT + ',.heic,.heif',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images to upscale',
    dropHint: 'Enlarges with Lanczos-3 resampling plus optional sharpening. Output is capped at 40 megapixels.',
    describe: describeDims,
    defaults: { factor: 2, sharpen: 40, format: 'auto' },
    actionLabel: 'Upscale',
    options: (state) => h('div', {},
      group('Scale', segmented([[2, '2×'], [3, '3×'], [4, '4×']], state.opts.factor, (v) => { state.opts.factor = v; })),
      field('Sharpening', slider(state.opts.sharpen, { min: 0, max: 150, onChange: (v) => { state.opts.sharpen = v; }, format: (v) => (v ? `${v}%` : 'Off') }), 'Restores crispness lost when enlarging. Too much creates halos.'),
      field('Format', select([['auto', 'Same as original'], ...formats], state.opts.format, (v) => { state.opts.format = v; })),
      h('p', { class: 'note' }, 'This is classic high-quality resampling, not AI: it makes images bigger and smoother, but it can\'t invent detail that isn\'t there.')),
    async run(state, status) {
      const items = [];
      const n = state.files.length;
      for (let i = 0; i < n; i++) {
        const f = state.files[i];
        const tag = n > 1 ? ` (${i + 1}/${n})` : '';
        status.busy(`Reading ${f.name}${tag}...`, i / n);
        const dec = await decode(f);
        const c = makeCanvas(dec.width, dec.height);
        c.getContext('2d').drawImage(dec.src, 0, 0);
        dec.close();
        const { dw, dh, capped } = capSize(c.width, c.height, state.opts.factor);
        if (dw <= c.width && dh <= c.height) throw new Error(`${f.name} is already at the maximum output size (${c.width}×${c.height}).`);
        const out = await lanczosResize(c, dw, dh, {
          sharpen: state.opts.sharpen, radius: Math.max(1, (dw / c.width) * 0.6),
          onProgress: (p) => status.progress((i + p) / n, `Upscaling ${f.name}${tag}... ${Math.round(p * 100)}%`),
        });
        const fmt = state.opts.format === 'auto' ? (formats.some(([k]) => k === formatOf(f)) ? formatOf(f) : 'png') : state.opts.format;
        status.busy(`Encoding ${f.name}${tag}...`, (i + 0.98) / n);
        const blob = await encode(out, fmt, 0.93);
        items.push({ name: outName(f, fmt, `-${state.opts.factor}x`), blob, note: `${c.width}×${c.height} → ${dw}×${dh}${capped ? ' (capped)' : ''}` });
      }
      return items;
    },
  });
}
