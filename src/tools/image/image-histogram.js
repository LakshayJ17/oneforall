import { h, button, checkbox, formatBytes, makeCanvas, canvasToBlob } from '../../ui.js';
import { shell, fileToCanvas } from './_image2-common.js';
import { readDpi } from './_image2-dpi.js';
import { analyze, histogramCsv, toHex, describeColor } from './_image3-core.js';
import { stem, copyButton } from './_image3-common.js';

const CH = { l: { label: 'Luminance', color: '#9ca3af' }, r: { label: 'Red', color: '#ef4444' }, g: { label: 'Green', color: '#22c55e' }, b: { label: 'Blue', color: '#3b82f6' } };

/** Draw the histogram chart. show: {l,r,g,b: bool}, log: bool. theme: { bg, grid, text } */
export function drawHistogram(a, { show = { l: true, r: true, g: true, b: true }, log = false, width = 1024, height = 420, theme = { bg: '#ffffff', grid: '#e5e7eb', text: '#6b7280' } } = {}) {
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');
  const padL = 12, padR = 12, padT = 12, padB = 30;
  const pw = width - padL - padR, ph = height - padT - padB;
  ctx.fillStyle = theme.bg; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const x = Math.round(padL + (pw * i) / 4) + 0.5; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + ph); ctx.stroke(); }
  ctx.strokeRect(padL + 0.5, padT + 0.5, pw, ph);
  const keys = Object.keys(CH).filter((k) => show[k]);
  // Scale to the 99.5th percentile bin so one huge spike (pure white background...) does not flatten the rest.
  const all = keys.flatMap((k) => [...a[k]]).filter((v) => v > 0).sort((x, y) => x - y);
  let max = all.length ? all[Math.min(all.length - 1, Math.floor(all.length * 0.995))] : 1;
  if (log) max = Math.log1p(all.length ? all[all.length - 1] : 1);
  const val = (v) => Math.min(1, (log ? Math.log1p(v) : v) / (max || 1));
  const bgPx = ctx.getImageData(1, 1, 1, 1).data; // actual background brightness decides how overlapping channels mix
  ctx.globalCompositeOperation = bgPx[0] + bgPx[1] + bgPx[2] > 384 ? 'multiply' : 'screen';
  for (const k of keys) {
    ctx.beginPath();
    ctx.moveTo(padL, padT + ph);
    for (let v = 0; v < 256; v++) ctx.lineTo(padL + (v / 255) * pw, padT + ph - val(a[k][v]) * ph);
    ctx.lineTo(padL + pw, padT + ph);
    ctx.closePath();
    ctx.globalAlpha = 0.55; ctx.fillStyle = CH[k].color; ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = theme.text; ctx.font = '12px system-ui, sans-serif'; ctx.textBaseline = 'top';
  ['0', '64', '128', '192', '255'].forEach((t, i) => { ctx.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center'; ctx.fillText(t, padL + (pw * i) / 4, padT + ph + 8); });
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    label: 'Choose an image',
    hint: 'See its colour histogram, exposure, transparency and colour statistics.',
    onFiles: ([file], api) => view(file, api),
  });
  return cleanup;
}

async function view(file, api) {
  const img = await fileToCanvas(file, 64e6);
  const W = img.width, H = img.height;
  const data = img.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const a = analyze(data, W, H);
  let dpi = null;
  try { dpi = readDpi(new Uint8Array(await file.slice(0, 262144).arrayBuffer())); } catch { /* not available */ }
  const st = { show: { l: true, r: true, g: true, b: true }, log: false };
  const chartBox = h('div', { class: 'i3-chart' });
  const dark = () => document.documentElement.dataset.theme === 'dark' || document.documentElement.classList.contains('dark');
  const css = (name, fb) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb;
  const render = () => {
    const c = drawHistogram(a, { ...st, theme: { bg: css('--bg-elev', dark() ? '#111827' : '#ffffff'), grid: css('--border', '#e5e7eb'), text: css('--text-3', '#6b7280') } });
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Histogram of the image');
    chartBox.replaceChildren(c);
  };

  const pct = (v) => `${(v * 100).toFixed(v > 0 && v < 0.001 ? 3 : 1)}%`;
  const nf = new Intl.NumberFormat();
  const warnings = [];
  if (a.clipping.highlights > 0.01) warnings.push(`Highlights are clipped: ${pct(a.clipping.highlights)} of the pixels are pure white (detail lost in bright areas).`);
  if (a.clipping.shadows > 0.01) warnings.push(`Shadows are clipped: ${pct(a.clipping.shadows)} of the pixels are pure black (detail lost in dark areas).`);
  if (a.counted && a.stats.l.mean < 60 && a.clipping.shadows <= 0.01) warnings.push('The image is dark overall (low average brightness).');
  if (a.counted && a.stats.l.mean > 200 && a.clipping.highlights <= 0.01) warnings.push('The image is very bright overall.');
  if (a.counted && a.stats.l.max - a.stats.l.min < 110) warnings.push('Low contrast: the tones use only a small part of the available range.');

  const avg = describeColor(a.average);
  const statRow = (k) => { const s = a.stats[k]; return h('tr', {}, h('th', {}, h('span', { class: 'i3-dot', style: { '--sw': CH[k].color } }), CH[k].label), ...[s.mean.toFixed(1), s.median, s.std.toFixed(1), s.min, s.max].map((v) => h('td', {}, String(v)))); };
  const info = [
    ['File', `${file.name} · ${formatBytes(file.size)}`],
    ['Dimensions', `${nf.format(W)} × ${nf.format(H)} px (${(W * H / 1e6).toFixed(2)} MP)`],
    ['Resolution', dpi && dpi.x ? `${Math.round(dpi.x)}${dpi.y && Math.round(dpi.y) !== Math.round(dpi.x) ? ` × ${Math.round(dpi.y)}` : ''} DPI` : 'Not stored in the file'],
    ['Unique colours', nf.format(a.unique)],
    ['Opaque pixels', `${nf.format(a.alpha.opaque)} (${pct(a.alpha.opaque / a.pixels)})`],
    ['Semi-transparent', `${nf.format(a.alpha.partial)} (${pct(a.alpha.partial / a.pixels)})`],
    ['Fully transparent', `${nf.format(a.alpha.transparent)} (${pct(a.alpha.transparent / a.pixels)})`],
    ['Clipped shadows', pct(a.clipping.shadows)],
    ['Clipped highlights', pct(a.clipping.highlights)],
  ];

  api.layout(h('div', { class: 'stack' },
    chartBox,
    h('div', { class: 'i2-row' },
      ...Object.entries(CH).map(([k, v]) => checkbox(v.label, true, (on) => { st.show[k] = on; render(); })),
      checkbox('Log scale', false, (on) => { st.log = on; render(); })),
    warnings.length ? h('div', { class: 'note warn' }, h('ul', { class: 'i3-ul' }, warnings.map((w) => h('li', {}, w)))) : h('p', { class: 'note' }, 'No exposure problems found: neither shadows nor highlights are clipped.'),
    h('div', { class: 'i3-scroll' }, h('table', { class: 'i2-meta i3-stats' },
      h('thead', {}, h('tr', {}, ...['Channel', 'Mean', 'Median', 'Std dev', 'Min', 'Max'].map((t) => h('th', {}, t)))),
      h('tbody', {}, ...['l', 'r', 'g', 'b'].map(statRow))))), [
    h('div', { class: 'panel stack' },
      h('div', { class: 'i2-row' }, h('span', { class: 'i3-avg', style: { '--sw': avg.hex } }), h('div', {}, h('strong', {}, 'Average colour'), h('div', { class: 'i2-hint' }, `${avg.hex.toUpperCase()} · ${avg.rgb}`)), copyButton('Copy', () => avg.hex.toUpperCase())),
      h('table', { class: 'i2-meta' }, h('tbody', {}, info.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v)))))),
    h('div', { class: 'panel stack' },
      a.counted ? null : h('p', { class: 'note warn' }, 'This image is fully transparent, so there are no colours to measure.'),
      button('Download histogram & data', () => api.run(async () => {
        const chart = drawHistogram(a, { ...st, width: 1600, height: 640 });
        const report = { file: file.name, width: W, height: H, megapixels: +(W * H / 1e6).toFixed(3), dpi: dpi && dpi.x ? Math.round(dpi.x) : null, uniqueColors: a.unique, averageColor: toHex(...a.average),
          alpha: a.alpha, clipping: a.clipping, statistics: a.stats };
        return { items: [
          { name: `${stem(file)}-histogram.png`, blob: await canvasToBlob(chart, 'image/png'), note: 'Chart' },
          { name: `${stem(file)}-histogram.csv`, blob: new Blob([histogramCsv(a)], { type: 'text/csv' }), note: '256 rows: red, green, blue, luminance' },
          { name: `${stem(file)}-stats.json`, blob: new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' }), note: 'Statistics' },
        ], title: 'Histogram ready', zipName: `${stem(file)}-histogram.zip` };
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  render();
}
