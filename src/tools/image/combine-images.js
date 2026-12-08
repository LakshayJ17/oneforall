import { simpleTool, h, field, slider, select, colorInput, checkbox, segmented, numberInput } from '../../ui.js';
import { IMAGE_ACCEPT, decode, encode, describeDims, availableFormats } from './_image-lib.js';

const MAX_SIDE = 16000; // browsers cap canvas dimensions around 16-32k px

/** Compute layout and draw. decs: decoded images. previewMax: fit the result in this many px (previews). */
function compose(decs, o, previewMax = 0) {
  const gap = o.spacing;
  const n = decs.length;
  let placements = []; // {d, x, y, w, h}
  let W = 0, H = 0;
  if (o.layout === 'h') {
    const th = o.match ? Math.min(...decs.map((d) => d.height)) : Math.max(...decs.map((d) => d.height));
    let x = gap;
    for (const d of decs) {
      const w = o.match ? (d.width * th) / d.height : d.width;
      const hh = o.match ? th : d.height;
      const y = gap + (o.align === 'start' ? 0 : o.align === 'end' ? th - hh : (th - hh) / 2);
      placements.push({ d, x, y, w, h: hh });
      x += w + gap;
    }
    W = x; H = th + 2 * gap;
  } else if (o.layout === 'v') {
    const tw = o.match ? Math.min(...decs.map((d) => d.width)) : Math.max(...decs.map((d) => d.width));
    let y = gap;
    for (const d of decs) {
      const hh = o.match ? (d.height * tw) / d.width : d.height;
      const w = o.match ? tw : d.width;
      const x = gap + (o.align === 'start' ? 0 : o.align === 'end' ? tw - w : (tw - w) / 2);
      placements.push({ d, x, y, w, h: hh });
      y += hh + gap;
    }
    W = tw + 2 * gap; H = y;
  } else {
    const cols = Math.max(1, Math.min(n, o.cols));
    const rows = Math.ceil(n / cols);
    // Cell = median-ish size: use the smallest width/height so nothing is upscaled heavily.
    const cw = o.cell || Math.min(...decs.map((d) => d.width));
    const ch = o.cell ? o.cell : Math.round(cw * (Math.min(...decs.map((d) => d.height / d.width))));
    const cellH = o.square ? cw : Math.max(1, ch);
    decs.forEach((d, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const s = o.fill ? Math.max(cw / d.width, cellH / d.height) : Math.min(cw / d.width, cellH / d.height);
      const w = d.width * s, hh = d.height * s;
      placements.push({ d, x: gap + c * (cw + gap) + (cw - w) / 2, y: gap + r * (cellH + gap) + (cellH - hh) / 2, w, h: hh, clip: o.fill ? { x: gap + c * (cw + gap), y: gap + r * (cellH + gap), w: cw, h: cellH } : null });
    });
    W = gap + cols * (cw + gap); H = gap + rows * (cellH + gap);
  }
  // Keep within browser canvas limits.
  const scale = previewMax ? Math.min(1, previewMax / Math.max(W, H)) : 1;
  let k = scale;
  if (Math.max(W, H) * k > MAX_SIDE) k = MAX_SIDE / Math.max(W, H);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
  const ctx = c.getContext('2d');
  if (!o.transparent) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.imageSmoothingQuality = 'high';
  for (const p of placements) {
    ctx.save();
    if (p.clip) { ctx.beginPath(); ctx.rect(p.clip.x * k, p.clip.y * k, p.clip.w * k, p.clip.h * k); ctx.clip(); }
    ctx.drawImage(p.d.src, p.x * k, p.y * k, p.w * k, p.h * k);
    ctx.restore();
  }
  c.downscaled = k < scale;
  return c;
}

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp']);
  const cache = new Map();
  const getDec = async (f) => { if (!cache.has(f)) cache.set(f, await decode(f)); return cache.get(f); };
  const stage = h('div', { class: 'ofa-img-stage' });
  let tok = 0;
  async function preview(state) {
    const t = ++tok;
    if (state.files.length < 2) { stage.replaceChildren(h('p', { class: 'muted' }, 'Add at least 2 images to see a preview.')); return; }
    try {
      const decs = await Promise.all(state.files.map(getDec));
      if (t !== tok) return;
      stage.replaceChildren(compose(decs, state.opts, 700));
    } catch (e) { stage.replaceChildren(h('p', { class: 'muted' }, e.message)); }
  }

  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose images to combine',
    dropHint: 'Drag to set the order.',
    describe: describeDims,
    actionLabel: 'Combine images',
    defaults: { layout: 'h', spacing: 0, bg: '#ffffff', transparent: false, match: true, align: 'center', cols: 2, cell: 0, square: false, fill: false, format: 'jpg', quality: 92 },
    options: (state) => {
      const o = state.opts;
      const re = () => preview(state);
      const lineBox = h('div', { class: 'stack' },
        checkbox('Scale images to the same height/width', o.match, (v) => { o.match = v; re(); }),
        field('Align', select([['start', 'Start (top/left)'], ['center', 'Center'], ['end', 'End (bottom/right)']], o.align, (v) => { o.align = v; re(); })));
      const gridBox = h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('Columns', numberInput(o.cols, { min: 1, max: 20, onChange: (v) => { if (v >= 1) { o.cols = Math.round(v); re(); } } })),
          field('Cell width (px)', numberInput(o.cell || '', { min: 16, max: 8000, placeholder: 'auto', onChange: (v) => { o.cell = v > 0 ? v : 0; re(); } }))),
        checkbox('Square cells', o.square, (v) => { o.square = v; re(); }),
        checkbox('Fill cells (crop to fit)', o.fill, (v) => { o.fill = v; re(); }));
      const bgField = field('Background', colorInput(o.bg, (v) => { o.bg = v; re(); }));
      const sync = () => { lineBox.hidden = o.layout === 'grid'; gridBox.hidden = o.layout !== 'grid'; bgField.hidden = o.transparent; };
      sync();
      setTimeout(re, 0);
      return h('div', {},
        stage,
        field('Layout', segmented([['h', 'Side by side'], ['v', 'Stacked'], ['grid', 'Grid']], o.layout, (v) => { o.layout = v; sync(); re(); })),
        lineBox, gridBox,
        field('Spacing', slider(o.spacing, { min: 0, max: 200, onChange: (v) => { o.spacing = v; re(); }, format: (v) => `${v}px` })),
        checkbox('Transparent background (PNG/WEBP)', o.transparent, (v) => { o.transparent = v; sync(); re(); }),
        bgField,
        field('Output format', select(formats, o.format, (v) => { o.format = v; })));
    },
    async run(state, status) {
      status.busy('Loading images...');
      const decs = [];
      for (const f of state.files) decs.push(await getDec(f));
      status.busy('Combining...');
      const c = compose(decs, state.opts);
      const fmt = state.opts.transparent && state.opts.format === 'jpg' ? 'png' : state.opts.format;
      const blob = await encode(c, fmt, state.opts.quality / 100, { background: state.opts.bg });
      return [{ name: `combined.${fmt}`, blob, note: `${c.width}×${c.height}${c.downscaled ? ' (scaled to fit browser limits)' : ''}` }];
    },
  });
  return () => { for (const d of cache.values()) d.close(); };
}
