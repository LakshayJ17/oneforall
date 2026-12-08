import { h, field, select, numberInput, checkbox, button, colorInput, slider, segmented, input, download, canvasToBlob, loadImage } from '../../ui.js';
import { textInput, card, debounce } from './_text-common.js';
import { wrapText, fitFontSize, isRtl } from './_text-image.js';
import playfairUrl from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?url';
import loraUrl from '@fontsource/lora/files/lora-latin-500-normal.woff2?url';
import caveatUrl from '@fontsource/caveat/files/caveat-latin-600-normal.woff2?url';
import bebasUrl from '@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url';

// Self-hosted fonts are SIL Open Font License 1.1 (Latin subset). Other scripts fall back to the device's fonts.
const FONTS = [
  { id: 'sans', name: 'Clean sans', css: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', weight: 700 },
  { id: 'serif', name: 'Classic serif', css: 'Georgia, "Times New Roman", serif', weight: 400 },
  { id: 'playfair', name: 'Playfair Display', css: '"OFA Playfair", Georgia, serif', weight: 700, url: playfairUrl, family: 'OFA Playfair' },
  { id: 'lora', name: 'Lora', css: '"OFA Lora", Georgia, serif', weight: 500, url: loraUrl, family: 'OFA Lora' },
  { id: 'caveat', name: 'Caveat (handwriting)', css: '"OFA Caveat", "Comic Sans MS", cursive', weight: 600, url: caveatUrl, family: 'OFA Caveat' },
  { id: 'bebas', name: 'Bebas Neue (poster)', css: '"OFA Bebas", Impact, sans-serif', weight: 400, url: bebasUrl, family: 'OFA Bebas' },
  { id: 'mono', name: 'Monospace', css: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', weight: 500 },
];
const SIZES = [['1080x1080', 'Square post · 1080 × 1080'], ['1080x1350', 'Portrait post · 1080 × 1350'], ['1080x1920', 'Story / Reel · 1080 × 1920'], ['1200x630', 'Link preview · 1200 × 630'], ['1600x900', 'Wide 16:9 · 1600 × 900'], ['1500x500', 'Header · 1500 × 500'], ['custom', 'Custom size']];
const loaded = new Map();
async function ensureFont(f) {
  if (!f.url) return;
  if (!loaded.has(f.id)) loaded.set(f.id, (async () => { const face = new FontFace(f.family, `url(${f.url}) format("woff2")`, { weight: String(f.weight) }); await face.load(); document.fonts.add(face); })());
  try { await loaded.get(f.id); } catch { loaded.delete(f.id); }
}

export async function mount(root) {
  const o = { size: '1080x1080', w: 1080, h: 1080, font: 'playfair', auto: true, fontSize: 72, color: '#ffffff', align: 'center', valign: 'middle', padding: 9, lineHeight: 1.3,
    bg: 'gradient', bg1: '#4f46e5', bg2: '#c026d3', angle: 135, overlay: 35, attribution: '', scale: 1, format: 'png' };
  let bgImage = null; let bgUrl = null;
  const canvas = h('canvas', { 'aria-label': 'Image preview', role: 'img' });
  const info = h('div', { class: 'dv-muted' });

  async function draw(target = canvas, scale = 1) {
    const f = FONTS.find((x) => x.id === o.font);
    await ensureFont(f);
    const W = Math.round(o.w * scale), H = Math.round(o.h * scale);
    target.width = W; target.height = H;
    const ctx = target.getContext('2d');
    // Background
    if (o.bg === 'solid') { ctx.fillStyle = o.bg1; ctx.fillRect(0, 0, W, H); }
    else if (o.bg === 'gradient') {
      const a = (o.angle * Math.PI) / 180; const cx = W / 2, cy = H / 2; const r = (Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a))) / 2;
      const g = ctx.createLinearGradient(cx - Math.sin(a) * r, cy + Math.cos(a) * r, cx + Math.sin(a) * r, cy - Math.cos(a) * r);
      g.addColorStop(0, o.bg1); g.addColorStop(1, o.bg2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (o.bg === 'image' && bgImage) {
      const s = Math.max(W / bgImage.naturalWidth, H / bgImage.naturalHeight); const dw = bgImage.naturalWidth * s, dh = bgImage.naturalHeight * s;
      ctx.drawImage(bgImage, (W - dw) / 2, (H - dh) / 2, dw, dh);
      if (o.overlay) { ctx.fillStyle = `rgba(0,0,0,${o.overlay / 100})`; ctx.fillRect(0, 0, W, H); }
    } else if (o.bg === 'image') { ctx.fillStyle = o.bg1; ctx.fillRect(0, 0, W, H); }
    else ctx.clearRect(0, 0, W, H);
    // Text
    const text = inp.value;
    const pad = (Math.min(W, H) * o.padding) / 100;
    const boxW = W - pad * 2;
    const attr = o.attribution.trim();
    const fontAt = (px) => `${f.weight} ${px}px ${f.css}`;
    const measureAt = (px) => { ctx.font = fontAt(px); return (s) => ctx.measureText(s).width; };
    let size = o.fontSize * scale;
    const attrSizeOf = (px) => Math.max(14 * scale, px * 0.45);
    if (o.auto) {
      const reserve = attr ? 0.14 : 0;
      size = fitFontSize(measureAt, text || ' ', boxW, (H - pad * 2) * (1 - reserve), o.lineHeight, { min: Math.round(12 * scale), max: Math.round(Math.min(W, H) * 0.4) });
    }
    const lines = wrapText(measureAt(size), text, boxW);
    const lh = size * o.lineHeight;
    const attrSize = attrSizeOf(size);
    const blockH = lines.length * lh + (attr ? attrSize * 2.2 : 0);
    let y = o.valign === 'top' ? pad : o.valign === 'bottom' ? H - pad - blockH : (H - blockH) / 2;
    ctx.fillStyle = o.color; ctx.textBaseline = 'middle';
    const rtl = isRtl(text);
    ctx.direction = rtl ? 'rtl' : 'ltr';
    const align = o.align === 'start' ? (rtl ? 'right' : 'left') : o.align;
    ctx.textAlign = align;
    const x = align === 'left' ? pad : align === 'right' ? W - pad : W / 2;
    ctx.font = fontAt(size);
    for (const line of lines) { ctx.fillText(line, x, y + lh / 2); y += lh; }
    if (attr) { ctx.font = `${Math.min(f.weight, 500)} ${attrSize}px ${f.css}`; ctx.globalAlpha = 0.85; ctx.fillText(attr, x, y + attrSize * 1.4); ctx.globalAlpha = 1; }
    const overflow = blockH > H - pad * 2 + 1;
    if (target === canvas) info.textContent = `${o.w} × ${o.h} px · ${lines.length} line${lines.length === 1 ? '' : 's'} · ${Math.round(size / scale)} px text${overflow ? ' · the text does not fit: use a smaller size or less text' : ''}`;
    return { lines, size, overflow };
  }
  const redraw = debounce(() => draw().catch((e) => { info.textContent = e.message; }), 60);
  const inp = textInput({ label: 'Your text', prose: true, short: true, stats: false, onChange: redraw, value: 'The best way to predict the future is to invent it.' });
  const set = (k) => (v) => { o[k] = v; redraw(); };
  const num = (k, min, max, step = 1) => numberInput(o[k], { min, max, step, onChange: (v) => { if (Number.isFinite(v)) set(k)(Math.min(max, Math.max(min, v))); } });
  const customSize = h('div', { class: 'dv-opts', hidden: true }, field('Width (px)', num('w', 100, 6000)), field('Height (px)', num('h', 100, 6000)));
  const fontSizeField = field('Text size (px)', num('fontSize', 8, 600)); fontSizeField.hidden = true;
  const bg2Field = field('Second colour', colorInput(o.bg2, set('bg2')));
  const angleField = h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Angle'), slider(o.angle, { min: 0, max: 360, step: 5, onChange: set('angle'), format: (v) => `${v}°` }));
  const overlayField = h('div', { class: 'field', hidden: true }, h('span', { class: 'field-label' }, 'Darken photo'), slider(o.overlay, { min: 0, max: 90, step: 5, onChange: set('overlay'), format: (v) => `${v}%` }));
  const bgFile = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = URL.createObjectURL(f); bgImage = await loadImage(bgUrl); redraw(); } catch (err) { info.textContent = err.message; } } });
  const bgBtn = h('span', { hidden: true }, button('Choose photo', () => bgFile.click(), { variant: 'secondary', iconName: 'Image' }), bgFile);
  const bg1Field = field('Colour', colorInput(o.bg1, set('bg1')));
  const syncBg = () => { bg2Field.hidden = o.bg !== 'gradient'; angleField.hidden = o.bg !== 'gradient'; overlayField.hidden = o.bg !== 'image'; bgBtn.hidden = o.bg !== 'image'; bg1Field.hidden = o.bg === 'none' || o.bg === 'image'; };
  syncBg();
  const save = async () => {
    const off = document.createElement('canvas');
    await draw(off, o.scale);
    const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' }[o.format];
    if (o.format === 'jpg' && o.bg === 'none') { const c2 = document.createElement('canvas'); c2.width = off.width; c2.height = off.height; const x = c2.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c2.width, c2.height); x.drawImage(off, 0, 0); download(await canvasToBlob(c2, type, 0.92), 'text.jpg'); return; }
    download(await canvasToBlob(off, type, 0.92), `text.${o.format}`);
  };
  root.append(h('div', { class: 'tx' },
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, inp.el,
        card(h('div', { class: 'dv-opts' },
          field('Image size', select(SIZES, o.size, (v) => { o.size = v; customSize.hidden = v !== 'custom'; if (v !== 'custom') { const [w, hh] = v.split('x').map(Number); o.w = w; o.h = hh; } redraw(); })),
          field('Font', select(FONTS.map((f) => [f.id, f.name]), o.font, set('font'))),
          field('Text colour', colorInput(o.color, set('color')))),
        customSize,
        h('div', { class: 'dv-opts' }, checkbox('Fit text size automatically', o.auto, (v) => { fontSizeField.hidden = v; set('auto')(v); }), fontSizeField,
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Align'), segmented([['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], o.align, set('align'))),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Position'), segmented([['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']], o.valign, set('valign')))),
        h('div', { class: 'dv-opts' },
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Margin'), slider(o.padding, { min: 2, max: 25, onChange: set('padding'), format: (v) => `${v}%` })),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Line spacing'), slider(o.lineHeight, { min: 1, max: 2, step: 0.05, onChange: set('lineHeight'), format: (v) => v.toFixed(2) })),
          field('Credit line (optional)', input({ placeholder: '- Alan Kay', oninput: (e) => set('attribution')(e.target.value) })))),
        card(h('div', { class: 'dv-opts' },
          field('Background', select([['gradient', 'Gradient'], ['solid', 'Solid colour'], ['image', 'Photo'], ['none', 'Transparent']], o.bg, (v) => { o.bg = v; syncBg(); redraw(); })),
          bg1Field, bg2Field, angleField, overlayField, bgBtn))),
      h('div', { class: 'dv-col' },
        h('div', { class: 'tx-canvas-wrap' }, canvas), info,
        h('div', { class: 'dv-opts' },
          field('Format', select([['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']], o.format, (v) => { o.format = v; })),
          field('Resolution', select([['1', '1× (as shown)'], ['2', '2× (sharper)'], ['3', '3× (print)']], '1', (v) => { o.scale = +v; })),
          button('Download image', save, { iconName: 'Download' })),
        h('div', { class: 'dv-muted' }, 'The four named fonts cover Latin letters. Other scripts (Arabic, Hindi, Chinese...) use your device\'s fonts and wrap and align correctly, including right-to-left text.')))));
  await draw();
  return () => { if (bgUrl) URL.revokeObjectURL(bgUrl); };
}
