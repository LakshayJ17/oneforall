import { simpleTool, h, field, slider, colorInput, checkbox, input, icon, canvasToBlob } from '../../ui.js';
import { IMAGE_ACCEPT, decode, decodeSvg, isSvg, encodeICO, copyText } from './_image-lib.js';

/** Draw the source centered in a size×size square with padding/background/rounded corners. */
function square(dec, size, { bg, transparent, padding, radius }) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const r = (radius / 100) * size * 0.5;
  if (!transparent) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, size, size, r); else ctx.rect(0, 0, size, size);
    ctx.fill();
  }
  const inner = size * (1 - (2 * padding) / 100);
  const s = Math.min(inner / dec.width, inner / dec.height);
  const w = dec.width * s, hh = dec.height * s;
  ctx.save();
  if (r > 0) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(0, 0, size, size, r); else ctx.rect(0, 0, size, size); ctx.clip(); }
  // Multi-step downscale for crisp small icons.
  let src = dec.src, sw = dec.width, sh = dec.height;
  while (sw / 2 > w && sh / 2 > hh) {
    const t = document.createElement('canvas');
    t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
    const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high';
    tc.drawImage(src, 0, 0, sw, sh, 0, 0, t.width, t.height);
    src = t; sw = t.width; sh = t.height;
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, sw, sh, (size - w) / 2, (size - hh) / 2, w, hh);
  ctx.restore();
  return c;
}

export async function mount(root) {
  let src = null;
  const previewRow = h('div', { class: 'row', style: { alignItems: 'flex-end', gap: '16px' } });
  async function getSrc(f) {
    if (src && src.file === f) return src.dec;
    const dec = isSvg(f) ? await decodeSvg(f, 1024) : await decode(f);
    src = { file: f, dec };
    return dec;
  }
  async function preview(state) {
    if (!state.files[0]) return;
    try {
      const dec = await getSrc(state.files[0]);
      const o = state.opts;
      previewRow.replaceChildren(...[16, 32, 48, 180].map((sz) => {
        const c = square(dec, sz, sz === 180 ? { ...o, transparent: false } : o);
        c.style.width = `${Math.min(sz, 96)}px`; c.style.height = c.style.width;
        c.style.imageRendering = sz < 48 ? 'pixelated' : 'auto';
        return h('div', { class: 'stack', style: { alignItems: 'center', gap: '4px' } }, c, h('span', { class: 'muted small' }, `${sz}px`));
      }));
    } catch (e) { previewRow.replaceChildren(h('p', { class: 'muted' }, e.message)); }
  }

  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    dropLabel: 'Choose a logo or image',
    dropHint: 'Square PNG or SVG at least 512×512 gives the best results.',
    actionLabel: 'Generate favicons',
    defaults: { bg: '#ffffff', transparent: true, padding: 0, radius: 0, name: 'My Website', short: 'Website', theme: '#4f46e5' },
    options: (state) => {
      const o = state.opts;
      const re = () => preview(state);
      const bgField = field('Background color', colorInput(o.bg, (v) => { o.bg = v; re(); }), 'The Apple touch icon always gets a solid background (iOS shows transparency as black).');
      setTimeout(re, 0);
      return h('div', {},
        h('div', { class: 'ofa-img-stage', style: { minHeight: '140px' } }, previewRow),
        checkbox('Transparent background', o.transparent, (v) => { o.transparent = v; re(); }),
        bgField,
        h('div', { class: 'grid2' },
          field('Padding', slider(o.padding, { min: 0, max: 30, onChange: (v) => { o.padding = v; re(); }, format: (v) => `${v}%` })),
          field('Corner radius', slider(o.radius, { min: 0, max: 100, onChange: (v) => { o.radius = v; re(); }, format: (v) => `${v}%` }))),
        h('hr', { class: 'sep' }),
        h('div', { class: 'grid2' },
          field('App name', input({ value: o.name, oninput: (e) => { o.name = e.target.value; } })),
          field('Short name', input({ value: o.short, oninput: (e) => { o.short = e.target.value; } }))),
        field('Theme color', colorInput(o.theme, (v) => { o.theme = v; })));
    },
    async run(state, status) {
      const o = state.opts;
      status.busy('Rendering icons...');
      const dec = await getSrc(state.files[0]);
      const png = async (size, opts = o) => canvasToBlob(square(dec, size, opts), 'image/png');
      const ico = await encodeICO([16, 32, 48].map((sz) => square(dec, sz, o)));
      const solid = { ...o, transparent: false };
      const manifest = {
        name: o.name, short_name: o.short,
        icons: [
          { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
        theme_color: o.theme, background_color: o.transparent ? '#ffffff' : o.bg, display: 'standalone',
      };
      const snippet = [
        '<link rel="icon" href="/favicon.ico" sizes="48x48">',
        '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
        '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
        '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
        '<link rel="manifest" href="/site.webmanifest">',
        `<meta name="theme-color" content="${o.theme}">`,
      ].join('\n');
      const items = [
        { name: 'favicon.ico', blob: ico, note: '16, 32, 48 px', preview: false },
        { name: 'favicon-16x16.png', blob: await png(16) },
        { name: 'favicon-32x32.png', blob: await png(32) },
        { name: 'apple-touch-icon.png', blob: await png(180, solid) },
        { name: 'android-chrome-192x192.png', blob: await png(192) },
        { name: 'android-chrome-512x512.png', blob: await png(512) },
        { name: 'site.webmanifest', blob: new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/manifest+json' }), preview: false },
        { name: 'favicon-snippet.html', blob: new Blob([snippet + '\n'], { type: 'text/html' }), preview: false },
      ];
      // Show the HTML snippet with a copy button under the results.
      setTimeout(() => {
        const res = root.querySelector('.results');
        if (!res || res.querySelector('.ofa-img-snip')) return;
        const btn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => copyText(snippet, btn) }, icon('Copy', 14), h('span', { class: 'ofa-img-copylabel' }, 'Copy'));
        res.querySelector('.res-actions').before(h('div', { class: 'ofa-img-snip', style: { marginTop: '14px' } },
          h('div', { class: 'ofa-img-snip-head' }, h('strong', {}, 'Paste into your <head>'), btn),
          h('textarea', { class: 'textarea', readonly: true, rows: 6 }, snippet)));
      }, 0);
      return { items, zipName: 'favicons.zip', title: 'Favicon package ready' };
    },
  });
  return () => { if (src) src.dec.close(); };
}
