import { simpleTool, h, field, slider, colorInput, checkbox, button, select } from '../../ui.js';
import { IMAGE_ACCEPT, decode, encode, outName, formatOf, describeDims, availableFormats } from './_image-lib.js';

/** Rotate (any angle, canvas expanded to fit) and flip. */
export function transform(dec, { angle = 0, flipH = false, flipV = false, bg = null }) {
  const rad = (angle * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad)), cos = Math.abs(Math.cos(rad));
  const right = angle % 90 === 0;
  const W = dec.width, H = dec.height;
  const w = right ? ((angle / 90) % 2 ? H : W) : Math.round(W * cos + H * sin);
  const hh = right ? ((angle / 90) % 2 ? W : H) : Math.round(W * sin + H * cos);
  const c = document.createElement('canvas');
  c.width = w; c.height = hh;
  const ctx = c.getContext('2d');
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, hh); }
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(w / 2, hh / 2);
  ctx.rotate(rad);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(dec.src, -W / 2, -H / 2);
  return c;
}

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif', 'bmp']);
  let preview = null; // { dec, file }
  const previewCanvasHolder = h('div', { class: 'ofa-img-stage', style: { minHeight: '200px' } });

  async function updatePreview(state) {
    const f = state.files[0];
    if (!f) return;
    if (!preview || preview.file !== f) {
      if (preview) preview.dec.close();
      try { preview = { file: f, dec: await decode(f) }; } catch { previewCanvasHolder.replaceChildren(h('p', { class: 'muted' }, 'Preview unavailable')); return; }
    }
    const o = state.opts;
    const s = Math.min(1, 480 / Math.max(preview.dec.width, preview.dec.height));
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(preview.dec.width * s)); small.height = Math.max(1, Math.round(preview.dec.height * s));
    small.getContext('2d').drawImage(preview.dec.src, 0, 0, small.width, small.height);
    const out = transform({ src: small, width: small.width, height: small.height }, { angle: o.angle, flipH: o.flipH, flipV: o.flipV, bg: o.angle % 90 ? (o.transparent ? null : o.bg) : null });
    previewCanvasHolder.replaceChildren(out);
  }

  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images',
    describe: describeDims,
    actionLabel: 'Rotate & save',
    defaults: { angle: 90, flipH: false, flipV: false, bg: '#ffffff', transparent: true, format: 'same', quality: 92 },
    options: (state) => {
      const o = state.opts;
      const refresh = () => updatePreview(state);
      const norm = (a) => ((Math.round(a) % 360) + 360) % 360;
      const angleSlider = slider(o.angle, { min: 0, max: 359, onChange: (v) => { o.angle = v; refresh(); syncBg(); }, format: (v) => `${v}°` });
      const setAngle = (a) => {
        o.angle = norm(a);
        const r = angleSlider.querySelector('input'); r.value = o.angle; r.dispatchEvent(new Event('input'));
      };
      const bgRow = h('div', { class: 'stack' },
        checkbox('Transparent corners (PNG/WEBP)', o.transparent, (v) => { o.transparent = v; refresh(); }),
        field('Corner fill color', colorInput(o.bg, (v) => { o.bg = v; refresh(); })));
      const syncBg = () => { bgRow.hidden = o.angle % 90 === 0; };
      syncBg();
      setTimeout(refresh, 0);
      return h('div', {},
        state.files.length === 1 ? previewCanvasHolder : h('p', { class: 'note' }, `The same rotation will be applied to all ${state.files.length} images. Preview shows the first.`),
        state.files.length > 1 ? previewCanvasHolder : null,
        h('div', { class: 'row' },
          button('Left 90°', () => setAngle(o.angle - 90), { variant: 'secondary', iconName: 'RotateCcw' }),
          button('Right 90°', () => setAngle(o.angle + 90), { variant: 'secondary', iconName: 'RotateCw' }),
          button('180°', () => setAngle(o.angle + 180), { variant: 'secondary' })),
        field('Angle', angleSlider),
        h('div', { class: 'row' },
          checkbox('Flip horizontal', o.flipH, (v) => { o.flipH = v; refresh(); }),
          checkbox('Flip vertical', o.flipV, (v) => { o.flipV = v; refresh(); })),
        bgRow,
        field('Format', select([['same', 'Same as input'], ...formats], o.format, (v) => { o.format = v; })));
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Processing ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const dec = await decode(f);
        try {
          let fmt = o.format === 'same' ? (formatOf(f) || 'png') : o.format;
          if (!formats.some(([k]) => k === fmt)) fmt = 'png';
          const bg = o.angle % 90 && (!o.transparent || fmt === 'jpg' || fmt === 'bmp') ? o.bg : null;
          const canvas = transform(dec, { angle: o.angle, flipH: o.flipH, flipV: o.flipV, bg });
          const blob = await encode(canvas, fmt, o.quality / 100, { background: o.bg });
          items.push({ name: outName(f, fmt, '-rotated'), blob, note: `${canvas.width}×${canvas.height}` });
        } finally { dec.close(); }
      }
      return { items, zipName: 'rotated-images.zip' };
    },
  });
  return () => { if (preview) preview.dec.close(); };
}
