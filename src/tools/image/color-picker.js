import { h, dropzone, field, select, button, icon, errorMessage } from '../../ui.js';
import { IMAGE_ACCEPT, decode, copyText } from './_image-lib.js';

const hex2 = (n) => n.toString(16).padStart(2, '0');
export const toHex = ([r, g, b]) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
export function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let hh = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    hh = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
  }
  return [Math.round(hh), Math.round(s * 100), Math.round(l * 100)];
}

/** k-means++ palette extraction. Returns [{ rgb, share }] sorted by share. */
export function extractPalette(data, k = 8) {
  const pts = [];
  const total = data.length / 4;
  const step = Math.max(1, Math.floor(total / 20000));
  for (let i = 0; i < total; i += step) {
    const j = i * 4;
    if (data[j + 3] < 128) continue;
    pts.push([data[j], data[j + 1], data[j + 2]]);
  }
  if (!pts.length) return [];
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // Deterministic k-means++ seeding (seeded PRNG) so results are stable between runs.
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const centers = [pts[Math.floor(rnd() * pts.length)].slice()];
  const dist = new Float64Array(pts.length).fill(Infinity);
  while (centers.length < k) {
    let sum = 0;
    const c = centers[centers.length - 1];
    for (let i = 0; i < pts.length; i++) { dist[i] = Math.min(dist[i], d2(pts[i], c)); sum += dist[i]; }
    if (sum === 0) break; // fewer distinct colors than k
    let t = rnd() * sum, idx = 0;
    for (; idx < pts.length - 1; idx++) { t -= dist[idx]; if (t <= 0) break; }
    centers.push(pts[idx].slice());
  }
  const assign = new Int32Array(pts.length);
  for (let iter = 0; iter < 15; iter++) {
    const acc = centers.map(() => [0, 0, 0, 0]);
    let moved = 0;
    for (let i = 0; i < pts.length; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) { const d = d2(pts[i], centers[c]); if (d < bd) { bd = d; best = c; } }
      if (assign[i] !== best) moved++;
      assign[i] = best;
      const a = acc[best]; a[0] += pts[i][0]; a[1] += pts[i][1]; a[2] += pts[i][2]; a[3]++;
    }
    centers.forEach((c, i) => { const a = acc[i]; if (a[3]) { c[0] = a[0] / a[3]; c[1] = a[1] / a[3]; c[2] = a[2] / a[3]; } });
    if (!moved && iter) break;
  }
  const counts = new Array(centers.length).fill(0);
  for (let i = 0; i < pts.length; i++) counts[assign[i]]++;
  return centers.map((c, i) => ({ rgb: c.map(Math.round), share: counts[i] / pts.length }))
    .filter((p) => p.share > 0).sort((a, b) => b.share - a.share);
}

export async function mount(root) {
  let dec = null;
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  const start = () => {
    if (dec) { dec.close(); dec = null; }
    wrap.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, label: 'Choose an image', hint: 'Then click anywhere on it to pick a color.', onFiles: ([f]) => load(f) }));
  };
  async function load(f) {
    try { const d = await decode(f); if (dec) dec.close(); dec = d; ui(f); }
    catch (e) { start(); wrap.append(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e))); }
  }

  function ui(file) {
    const s = Math.min(1, 2000 / Math.max(dec.width, dec.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(dec.width * s)); cv.height = Math.max(1, Math.round(dec.height * s));
    cv.className = 'ofa-img-pickcanvas';
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(dec.src, 0, 0, cv.width, cv.height);
    const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const at = (x, y) => { const i = (y * cv.width + x) * 4; return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]; };

    const ZOOM = 11;
    const lc = document.createElement('canvas');
    lc.width = lc.height = ZOOM;
    const lctx = lc.getContext('2d');
    const loupe = h('div', { class: 'ofa-img-loupe', hidden: true }, lc);
    const stage = h('div', { class: 'ofa-img-stage', style: { position: 'relative' } }, cv, loupe);

    const sw = h('div', { class: 'ofa-img-bigswatch' });
    const codeRow = (label) => {
      const code = h('code', {});
      const btn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => copyText(code.textContent, btn) }, icon('Copy', 14), h('span', { class: 'ofa-img-copylabel' }, 'Copy'));
      return { el: h('div', { class: 'ofa-img-code' }, h('span', { class: 'muted small', style: { width: '36px' } }, label), code, btn), code };
    };
    const cHex = codeRow('HEX'), cRgb = codeRow('RGB'), cHsl = codeRow('HSL');
    const hoverInfo = h('span', { class: 'muted small' }, 'Hover over the image; click to pick.');
    const history = h('div', { class: 'ofa-img-history' });
    const picked = [];

    function show(rgb) {
      sw.style.background = toHex(rgb);
      cHex.code.textContent = toHex(rgb);
      cRgb.code.textContent = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
      const [hh, ss, ll] = toHsl(rgb);
      cHsl.code.textContent = `hsl(${hh}, ${ss}%, ${ll}%)`;
    }
    function pick(rgb) {
      show(rgb);
      const hx = toHex(rgb);
      if (picked[0] !== hx) {
        picked.unshift(hx);
        if (picked.length > 16) picked.pop();
        history.replaceChildren(...picked.map((c) => h('button', { type: 'button', title: c, style: { background: c }, onclick: () => show(hexToRgb(c)) })));
      }
    }

    const pos = (e) => {
      const b = cv.getBoundingClientRect();
      const x = Math.min(cv.width - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * cv.width)));
      const y = Math.min(cv.height - 1, Math.max(0, Math.floor(((e.clientY - b.top) / b.height) * cv.height)));
      return { x, y };
    };
    cv.addEventListener('pointermove', (e) => {
      const { x, y } = pos(e);
      const half = (ZOOM - 1) / 2;
      lctx.clearRect(0, 0, ZOOM, ZOOM);
      lctx.drawImage(cv, x - half, y - half, ZOOM, ZOOM, 0, 0, ZOOM, ZOOM);
      // crosshair on the center pixel
      lctx.strokeStyle = 'rgba(255,255,255,.9)';
      lctx.lineWidth = 0.15;
      lctx.strokeRect(half, half, 1, 1);
      const sb = stage.getBoundingClientRect();
      loupe.hidden = false;
      loupe.style.left = `${e.clientX - sb.left + 18}px`;
      loupe.style.top = `${e.clientY - sb.top - 140 < 0 ? e.clientY - sb.top + 18 : e.clientY - sb.top - 138}px`;
      if (e.clientX - sb.left + 140 > sb.width) loupe.style.left = `${e.clientX - sb.left - 138}px`;
      const c = at(x, y);
      hoverInfo.textContent = `${toHex(c)} at (${Math.round(x / s)}, ${Math.round(y / s)})${c[3] < 255 ? ` · alpha ${Math.round((c[3] / 255) * 100)}%` : ''}`;
    });
    cv.addEventListener('pointerleave', () => { loupe.hidden = true; });
    cv.addEventListener('click', (e) => { const { x, y } = pos(e); pick(at(x, y).slice(0, 3)); });

    // Palette
    const palBox = h('div', { class: 'ofa-img-palette' });
    const exportBox = h('textarea', { class: 'textarea', rows: 4, readonly: true, style: { minHeight: '90px' } });
    let k = 8;
    function buildPalette() {
      const pal = extractPalette(pixels, k).sort((a, b) => b.share - a.share);
      palBox.replaceChildren(...pal.map((p) => h('button', { type: 'button', class: 'ofa-img-pal', title: `${toHex(p.rgb)} · ${(p.share * 100).toFixed(1)}%`, onclick: () => pick(p.rgb) },
        h('span', { style: { background: toHex(p.rgb) } }), h('span', {}, toHex(p.rgb)), h('span', {}, `${(p.share * 100).toFixed(1)}%`))));
      exportBox.value = `:root {\n${pal.map((p, i) => `  --color-${i + 1}: ${toHex(p.rgb)};`).join('\n')}\n}\n\n${JSON.stringify(pal.map((p) => toHex(p.rgb)))}`;
      return pal;
    }
    const pal = buildPalette();
    if (pal[0]) show(pal[0].rgb); else show([255, 255, 255]);
    const copyPal = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => copyText(exportBox.value, copyPal) }, icon('Copy', 14), h('span', { class: 'ofa-img-copylabel' }, 'Copy CSS / JSON'));

    wrap.replaceChildren(h('div', { class: 'ofa-img-layout' },
      h('div', { class: 'card' },
        h('div', { class: 'ofa-img-headrow' }, h('h3', {}, file.name), button('Change image', start, { variant: 'ghost', iconName: 'RefreshCw' })),
        stage,
        h('div', { style: { marginTop: '8px' } }, hoverInfo)),
      h('div', { class: 'ofa-img-side' },
        h('div', { class: 'card stack' },
          h('h3', { style: { fontSize: '16px' } }, 'Selected color'),
          h('div', { class: 'ofa-img-colorrow' }, sw, h('div', { class: 'ofa-img-codes' }, cHex.el, cRgb.el, cHsl.el)),
          h('div', {}, h('div', { class: 'field-label', style: { marginBottom: '6px' } }, 'Recently picked'), history)),
        h('div', { class: 'card stack' },
          h('div', { class: 'ofa-img-headrow', style: { marginBottom: 0 } }, h('h3', {}, 'Dominant colors'),
            Object.assign(select([[4, '4 colors'], [6, '6 colors'], [8, '8 colors'], [12, '12 colors'], [16, '16 colors']], k, (v) => { k = +v; buildPalette(); }), { style: 'width:auto' })),
          palBox,
          field('Export', exportBox),
          copyPal))));
  }

  start();
  return () => { if (dec) dec.close(); };
}

function hexToRgb(hx) { return [1, 3, 5].map((i) => parseInt(hx.slice(i, i + 2), 16)); }
