import { h, field, slider, select, button, colorInput, dropzone, results, createStatus, errorMessage, makeCanvas, canvasToBlob, input } from '../../ui.js';
import { IMAGE_ACCEPT, copyText } from './_image-lib.js';
import { fileToCanvas, group } from './_image2-common.js';
import { extractPalette, harmony, HARMONIES, describeColor, textOn, fromHex, toHex, encodeASE } from './_image3-core.js';
import { stem, copyButton } from './_image3-common.js';
import './_image3.css';

/** Palette as a labelled PNG swatch strip. */
export function paletteImage(colors, { width = 1600, height = 520 } = {}) {
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  const w = width / colors.length;
  colors.forEach((rgb, i) => {
    ctx.fillStyle = toHex(...rgb);
    ctx.fillRect(Math.round(i * w), 0, Math.ceil(w) + 1, height);
    ctx.fillStyle = textOn(...rgb);
    ctx.font = `600 ${Math.max(14, Math.min(34, w / 6.2))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(toHex(...rgb).toUpperCase(), i * w + w / 2, height - 28);
  });
  return c;
}

export function paletteFiles(colors, name = 'palette') {
  const d = colors.map((rgb) => describeColor(rgb));
  const css = `:root {\n${d.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}\n`;
  const scss = d.map((c, i) => `$color-${i + 1}: ${c.hex};`).join('\n') + '\n';
  const json = JSON.stringify({ name, colors: d.map((c, i) => ({ name: `color-${i + 1}`, hex: c.hex, rgb: colors[i], hsl: c.hsl })) }, null, 2) + '\n';
  return { css, scss, json, ase: encodeASE(colors.map((rgb) => ({ rgb })), name) };
}

export async function mount(root) {
  const status = createStatus();
  const st = { colors: [], shares: null, count: 6, source: null, file: null, base: '#3b82f6', type: 'analogous', name: 'palette' };
  const out = h('div', { class: 'stack' });
  const resBox = h('div', {});
  const preview = h('div', { class: 'i3-pal-src', hidden: true });

  const drop = dropzone({ accept: IMAGE_ACCEPT, label: 'Choose an image', hint: 'The main colours are picked out of the picture.', compact: false,
    onFiles: async ([file]) => {
      status.busy('Reading the image...');
      try {
        const canvas = await fileToCanvas(file, 16e6);
        // Work on a ≤ 400 px copy: plenty for colour statistics.
        const s = Math.min(1, 400 / Math.max(canvas.width, canvas.height));
        const small = makeCanvas(canvas.width * s, canvas.height * s);
        const ctx = small.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, 0, 0, small.width, small.height);
        st.source = ctx.getImageData(0, 0, small.width, small.height).data;
        st.file = file; st.name = stem(file);
        preview.hidden = false;
        preview.replaceChildren(small, h('span', { class: 'i2-hint' }, file.name));
        status.clear();
        fromImage();
      } catch (e) { console.warn(e); status.error(errorMessage(e)); }
    } });

  function fromImage() {
    if (!st.source) return;
    const pal = extractPalette(st.source, st.count);
    if (!pal.length) { status.error('This image is fully transparent, so it has no colours to extract.'); return; }
    st.colors = pal.map((p) => p.rgb); st.shares = pal.map((p) => p.share);
    show(`${pal.length} main colours of ${st.file.name}`);
  }
  function fromBase() {
    if (!fromHex(st.base)) { status.error('Enter a colour like #3b82f6.'); return; }
    status.clear();
    st.colors = harmony(st.base, st.type); st.shares = null; st.name = `${st.type}-${st.base.replace('#', '')}`;
    show(`${HARMONIES[st.type].label} palette for ${st.base.toUpperCase()}`);
  }

  function show(title) {
    resBox.replaceChildren();
    const cards = st.colors.map((rgb, i) => {
      const d = describeColor(rgb);
      const line = (label, value) => { const sp = h('span', {}, value); const b = h('button', { type: 'button', class: 'i3-pal-val', title: `Copy ${value}`, onclick: () => copyText(value, sp) }, sp); return h('div', { class: 'i3-pal-row' }, h('span', { class: 'i3-pal-k' }, label), b); };
      return h('div', { class: 'i3-pal-card' },
        h('button', { type: 'button', class: 'i3-pal-chip', style: { '--sw': d.hex, color: textOn(...rgb) }, title: 'Use as base colour', 'aria-label': `${d.hex}: use as base colour`,
          onclick: () => { st.base = d.hex; baseColor.value = d.hex; baseText.value = d.hex; fromBase(); } },
        st.shares ? `${(st.shares[i] * 100).toFixed(st.shares[i] < 0.1 ? 1 : 0)}%` : ''),
        line('HEX', d.hex.toUpperCase()), line('RGB', d.rgb), line('HSL', d.hsl));
    });
    const all = st.colors.map((c) => toHex(...c).toUpperCase()).join(', ');
    const copyAll = copyButton('Copy all HEX', () => all, 'Copy');
    const cssBtn = copyButton('Copy CSS variables', () => paletteFiles(st.colors, st.name).css, 'Code');
    out.replaceChildren(
      h('h3', { class: 'i3-h' }, title),
      h('div', { class: 'i3-pal-strip', role: 'img', 'aria-label': `Palette: ${all}` }, st.colors.map((rgb, i) => h('span', { style: { '--sw': toHex(...rgb), flexGrow: st.shares ? Math.max(0.04, st.shares[i]) : 1 } }))),
      h('div', { class: 'i3-pal-grid' }, cards),
      h('div', { class: 'i2-row' }, copyAll, cssBtn,
        button('Download palette files', async () => {
          const f = paletteFiles(st.colors, st.name);
          const png = await canvasToBlob(paletteImage(st.colors), 'image/png');
          resBox.replaceChildren(results([
            { name: `${st.name}-palette.png`, blob: png, note: 'Swatch image' },
            { name: `${st.name}-palette.css`, blob: new Blob([f.css], { type: 'text/css' }), note: 'CSS variables' },
            { name: `${st.name}-palette.scss`, blob: new Blob([f.scss], { type: 'text/x-scss' }), note: 'Sass variables' },
            { name: `${st.name}-palette.json`, blob: new Blob([f.json], { type: 'application/json' }), note: 'JSON' },
            { name: `${st.name}-palette.ase`, blob: new Blob([f.ase], { type: 'application/octet-stream' }), note: 'Adobe Swatch Exchange (Photoshop, Illustrator)' },
          ], { zipName: `${st.name}-palette.zip`, title: 'Palette files ready' }));
          resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, { iconName: 'Download' })));
  }

  const baseColor = colorInput(st.base, (v) => { st.base = v; baseText.value = v; fromBase(); });
  const baseText = input({ value: st.base, maxLength: 7, spellcheck: false, 'aria-label': 'Base colour (hex)', class: 'input i3-hex',
    oninput: (e) => { const rgb = fromHex(e.target.value); if (rgb) { st.base = toHex(...rgb); baseColor.value = st.base; fromBase(); } } });

  root.append(h('div', { class: 'tool-work stack' },
    h('div', { class: 'i3-two' },
      h('div', { class: 'panel stack' },
        h('h3', { class: 'i3-h' }, 'From an image'),
        drop, preview,
        field('Number of colours', slider(st.count, { min: 2, max: 12, onChange: (v) => { st.count = v; fromImage(); }, format: (v) => `${v}` }))),
      h('div', { class: 'panel stack' },
        h('h3', { class: 'i3-h' }, 'From a colour'),
        group('Base colour', h('div', { class: 'i2-row' }, baseColor, baseText)),
        field('Colour harmony', select(Object.entries(HARMONIES).map(([k, v]) => [k, v.label]), st.type, (v) => { st.type = v; fromBase(); })),
        button('Random colour', () => {
          st.base = toHex(...[0, 0, 0].map(() => Math.floor(Math.random() * 256))); baseColor.value = st.base; baseText.value = st.base; fromBase();
        }, { variant: 'secondary', iconName: 'Shuffle' }),
        h('p', { class: 'i2-hint' }, 'Tip: click any swatch below to build a harmony around that colour.'))),
    status.el, h('div', { class: 'panel' }, out), resBox));
  fromBase();
}
