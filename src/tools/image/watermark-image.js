import { simpleTool, h, field, slider, select, colorInput, segmented, checkbox, dropzone } from '../../ui.js';
import { IMAGE_ACCEPT, RASTER_ACCEPT, decode, encode, outName, formatOf, describeDims, availableFormats } from './_image-lib.js';

const POSITIONS = [['tl', 'Top left'], ['tc', 'Top center'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Center'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom center'], ['br', 'Bottom right']];
const FONTS = [['Inter, system-ui, sans-serif', 'Sans-serif'], ['Georgia, "Times New Roman", serif', 'Serif'], ['"Courier New", monospace', 'Monospace'], ['Impact, "Arial Black", sans-serif', 'Impact']];

/** Draw the watermark onto ctx for an image of size W×H. o = options, logo = decoded logo or null. */
function drawMark(ctx, W, H, o, logo) {
  const base = Math.min(W, H);
  const margin = (o.margin / 100) * base;
  let mw, mh, paint;
  if (o.type === 'text') {
    const size = Math.max(6, (o.size / 100) * base);
    ctx.font = `${o.bold ? '700' : '400'} ${size}px ${o.font}`;
    const lines = (o.text || ' ').split('\n');
    const lh = size * 1.2;
    mw = Math.max(...lines.map((l) => ctx.measureText(l).width));
    mh = lh * lines.length;
    paint = (x, y) => {
      ctx.fillStyle = o.color;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = size * 0.15; ctx.shadowOffsetY = size * 0.04; }
      lines.forEach((l, i) => ctx.fillText(l, x, y - mh / 2 + lh * (i + 0.5)));
      ctx.shadowColor = 'transparent';
    };
  } else {
    if (!logo) return;
    mw = Math.max(1, (o.logoScale / 100) * W);
    mh = mw * (logo.height / logo.width);
    paint = (x, y) => ctx.drawImage(logo.src, x - mw / 2, y - mh / 2, mw, mh);
  }
  ctx.save();
  ctx.globalAlpha = o.opacity / 100;
  const rad = (o.rotation * Math.PI) / 180;
  const place = (cx, cy) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(rad); paint(0, 0); ctx.restore(); };
  if (o.tile) {
    const gapX = mw * 1.6 + margin, gapY = mh * 3 + margin;
    for (let y = -gapY; y < H + gapY; y += gapY) {
      const shift = (Math.round(y / gapY) % 2) * (gapX / 2);
      for (let x = -gapX; x < W + gapX; x += gapX) place(x + shift, y);
    }
  } else {
    const p = o.pos;
    // Account for rotation in the bounding box used for positioning.
    const bw = Math.abs(mw * Math.cos(rad)) + Math.abs(mh * Math.sin(rad));
    const bh = Math.abs(mw * Math.sin(rad)) + Math.abs(mh * Math.cos(rad));
    const cx = p[1] === 'l' ? margin + bw / 2 : p[1] === 'r' ? W - margin - bw / 2 : W / 2;
    const cy = p[0] === 't' ? margin + bh / 2 : p[0] === 'b' ? H - margin - bh / 2 : H / 2;
    place(cx, cy);
  }
  ctx.restore();
}

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif']);
  let logo = null;
  let prev = null;
  const stage = h('div', { class: 'ofa-img-stage' });
  let raf = 0;

  async function renderPreview(state) {
    const f = state.files[0];
    if (!f) return;
    if (!prev || prev.file !== f) {
      if (prev) prev.dec.close();
      try { prev = { file: f, dec: await decode(f) }; } catch { return; }
    }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const { dec } = prev;
      const s = Math.min(1, 900 / Math.max(dec.width, dec.height));
      const c = document.createElement('canvas');
      c.width = Math.round(dec.width * s); c.height = Math.round(dec.height * s);
      const ctx = c.getContext('2d');
      ctx.drawImage(dec.src, 0, 0, c.width, c.height);
      drawMark(ctx, c.width, c.height, state.opts, logo);
      stage.replaceChildren(c);
    });
  }

  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images',
    describe: describeDims,
    actionLabel: 'Add watermark',
    defaults: { type: 'text', text: '© Your Name', font: FONTS[0][0], bold: true, size: 6, color: '#ffffff', opacity: 60, rotation: 0, pos: 'br', margin: 3, tile: false, shadow: true, logoScale: 20, format: 'same', quality: 92 },
    options: (state) => {
      const o = state.opts;
      const re = () => renderPreview(state);
      const textBox = h('div', { class: 'stack' },
        field('Text', h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, oninput: (e) => { o.text = e.target.value; re(); } }, o.text)),
        h('div', { class: 'grid2' },
          field('Font', select(FONTS, o.font, (v) => { o.font = v; re(); })),
          field('Color', colorInput(o.color, (v) => { o.color = v; re(); }))),
        field('Size', slider(o.size, { min: 1, max: 30, step: 0.5, onChange: (v) => { o.size = v; re(); }, format: (v) => `${v}%` })),
        h('div', { class: 'row' }, checkbox('Bold', o.bold, (v) => { o.bold = v; re(); }), checkbox('Shadow', o.shadow, (v) => { o.shadow = v; re(); })));
      const logoInfo = h('div', { class: 'muted small' }, logo ? `Logo: ${logo.name} (${logo.width}×${logo.height})` : 'No logo chosen yet.');
      const logoBox = h('div', { class: 'stack' },
        dropzone({ accept: RASTER_ACCEPT + ',.svg', compact: true, label: logo ? 'Replace logo' : 'Choose logo image (PNG with transparency works best)', onFiles: async ([f]) => {
          try { if (logo) logo.close(); logo = { ...(await decode(f)), name: f.name }; logoInfo.textContent = `Logo: ${f.name} (${logo.width}×${logo.height})`; re(); }
          catch (e) { logoInfo.textContent = e.message; }
        } }),
        logoInfo,
        field('Logo width', slider(o.logoScale, { min: 2, max: 100, onChange: (v) => { o.logoScale = v; re(); }, format: (v) => `${v}%` })));
      const sync = () => { textBox.hidden = o.type !== 'text'; logoBox.hidden = o.type !== 'logo'; };
      sync();
      const posSel = field('Position', select(POSITIONS, o.pos, (v) => { o.pos = v; re(); }));
      posSel.hidden = o.tile;
      setTimeout(re, 0);
      return h('div', {},
        stage,
        segmented([['text', 'Text'], ['logo', 'Image / logo']], o.type, (v) => { o.type = v; sync(); re(); }),
        textBox, logoBox,
        checkbox('Repeat across the whole image (tile)', o.tile, (v) => { o.tile = v; posSel.hidden = v; re(); }),
        posSel,
        h('div', { class: 'grid2' },
          field('Opacity', slider(o.opacity, { min: 5, max: 100, onChange: (v) => { o.opacity = v; re(); }, format: (v) => `${v}%` })),
          field('Rotation', slider(o.rotation, { min: -90, max: 90, onChange: (v) => { o.rotation = v; re(); }, format: (v) => `${v}°` }))),
        field('Margin', slider(o.margin, { min: 0, max: 20, step: 0.5, onChange: (v) => { o.margin = v; re(); }, format: (v) => `${v}%` })),
        field('Output format', select([['same', 'Same as input'], ...formats], o.format, (v) => { o.format = v; })));
    },
    async run(state, status) {
      const o = state.opts;
      if (o.type === 'logo' && !logo) throw new Error('Choose a logo image first.');
      if (o.type === 'text' && !o.text.trim()) throw new Error('Enter watermark text.');
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Watermarking ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const dec = await decode(f);
        try {
          const c = document.createElement('canvas');
          c.width = dec.width; c.height = dec.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(dec.src, 0, 0);
          drawMark(ctx, c.width, c.height, o, logo);
          let fmt = o.format === 'same' ? formatOf(f) : o.format;
          if (!formats.some(([k]) => k === fmt)) fmt = 'png';
          items.push({ name: outName(f, fmt, '-watermarked'), blob: await encode(c, fmt, o.quality / 100) });
        } finally { dec.close(); }
      }
      return { items, zipName: 'watermarked-images.zip' };
    },
  });
  return () => { if (prev) prev.dec.close(); if (logo) logo.close(); cancelAnimationFrame(raf); };
}
