// Chart & Graph Maker: table / CSV / spreadsheet → SVG chart → PNG (2×) or SVG.
import { h, button, results, errorMessage, segmented } from '../../ui.js';
import { readWorkbook, sheetToRows, getXLSX, parseCsv, detectDelimiter, SHEET_ACCEPT } from '../docs/_docs-sheet.js';
import { renderChart, tableToData, PALETTES } from './_create-chart.mjs';
import { draft, txt, pick, toggle, section, grid, grid3, field, debounce, safeName, color } from './_create-ui.js';
import { loadFonts, stack, measureRuns, fontFaceCss } from './_create-doc.js';

const FONT = `${stack('inter')}, Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif`;
/** The SVG with the font files it uses inlined, so the PNG (drawn from an SVG image, which cannot see page fonts) uses Inter too. */
function withFonts(svg) {
  const texts = [...svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)];
  const keys = texts.flatMap(([, attrs, t]) => { const w = +(attrs.match(/font-weight="(\d+)"/) || [0, 400])[1]; const str = t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); return measureRuns(['inter'], str, 12, { weight: w }).map((r) => r.key); });
  const css = fontFaceCss(keys);
  return css ? svg.replace(/^(<svg[^>]*>)/, `$1<defs><style>${css}</style></defs>`) : svg;
}

const SAMPLE = 'Quarter\tOnline\tRetail\tWholesale\nQ1\t12400\t8300\t4100\nQ2\t15800\t7900\t4600\nQ3\t14900\t9200\t5200\nQ4\t19700\t11800\t6100';
const TYPES = [['bar', 'Bar'], ['stacked', 'Stacked'], ['hbar', 'Horizontal'], ['line', 'Line'], ['area', 'Area'], ['pie', 'Pie'], ['donut', 'Donut'], ['scatter', 'Scatter']];
const SIZES = { wide: [1200, 675], standard: [960, 640], square: [900, 900], tall: [800, 1000] };

export async function svgToPng(svg, w, hh, scale = 2, transparent = false) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('The chart could not be drawn.')); img.src = url; });
    const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(hh * scale);
    const ctx = c.getContext('2d');
    if (!transparent) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export async function mount(root) {
  const d = draft('chart', { text: SAMPLE, type: 'bar', title: 'Sales by channel', subtitle: '', xLabel: '', yLabel: '', palette: 'classic', custom: '', legend: 'auto', values: false, grid: true, markers: true,
    size: 'standard', background: '#ffffff', transparent: false, fmt: 'auto', decimals: 'auto', prefix: '', suffix: '', yMin: '', yMax: '', headerRow: true, swap: false });
  const s = d.data;
  const stage = h('div', { class: 'cr-chart-stage', role: 'img', 'aria-label': 'Chart preview' });
  const info = h('div', { class: 'cr-meta' });
  const out = h('div', { class: 'cr-out' });
  const err = h('div', { class: 'dz-error', hidden: true });
  let last = { svg: '', w: 0, h: 0 };

  function rows() {
    const text = s.text.replace(/\r\n?/g, '\n').trim();
    if (!text) return [];
    let r = parseCsv(text, detectDelimiter(text));
    if (s.swap && r.length) { const w = Math.max(...r.map((x) => x.length)); r = Array.from({ length: w }, (_, c) => r.map((row) => row[c] ?? '')); }
    return r;
  }
  function opts() {
    const [w, hh] = SIZES[s.size] || SIZES.standard;
    const colors = s.palette === 'custom' ? s.custom.split(/[\s,;]+/).filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) : null;
    return { font: FONT, type: s.type, width: w, height: hh, title: s.title, subtitle: s.subtitle, xLabel: s.xLabel, yLabel: s.yLabel, palette: s.palette, colors, legend: s.legend === 'auto' ? undefined : s.legend, values: s.values, grid: s.grid, markers: s.markers,
      background: s.transparent ? 'transparent' : s.background, yMin: s.yMin, yMax: s.yMax, number: { fmt: s.fmt, decimals: s.decimals, prefix: s.prefix, suffix: s.suffix, locale: navigator.language } };
  }
  const render = () => {
    const data = tableToData(rows(), { headerRow: s.headerRow });
    const o = opts();
    const svg = renderChart(data, o);
    last = { svg, w: o.width, h: o.height };
    stage.innerHTML = svg;
    const el = stage.firstElementChild; if (el) { el.removeAttribute('width'); el.removeAttribute('height'); el.style.width = '100%'; el.style.height = 'auto'; el.style.display = 'block'; }
    const pts = data.series.reduce((a, x) => a + x.values.filter((v) => v !== null).length, 0);
    info.textContent = pts ? `${data.labels.length} rows · ${data.series.length} series · ${pts} values${s.type === 'scatter' && data.x.some((v) => v === null) ? ' · scatter needs numbers in the first column' : ''}${(s.type === 'pie' || s.type === 'donut') && data.series.length > 1 ? ` · pie uses the first series ("${data.series[0].name}")` : ''}` : 'No numeric columns found yet. Put labels in the first column and numbers in the others.';
  };
  const change = debounce(() => { d.data = s; render(); }, 120);

  const ta = h('textarea', { class: 'textarea', rows: 9, spellcheck: false, 'aria-label': 'Chart data', placeholder: 'Paste from Excel / Google Sheets, or type CSV.\nFirst row: series names. First column: labels.', oninput: (e) => { s.text = e.target.value; change(); } }, s.text);
  const fileIn = h('input', { type: 'file', accept: SHEET_ACCEPT, hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { err.hidden = true; const wb = await readWorkbook(f); const XLSX = await getXLSX(); const r = sheetToRows(XLSX, wb.Sheets[wb.SheetNames[0]]);
      if (!r.length) throw new Error('That sheet is empty.');
      s.text = r.map((row) => row.map((c) => (/[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n'); ta.value = s.text; change();
    } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; }
  } });

  const fontsReady = loadFonts(['inter']).catch(() => {});
  const exportItems = async (kind) => {
    await fontsReady;
    render();
    const name = safeName(s.title || 'chart').replace(/\s+/g, '-').toLowerCase();
    const item = kind === 'svg' ? { name: `${name}.svg`, blob: new Blob([last.svg], { type: 'image/svg+xml' }) } : { name: `${name}.png`, blob: await svgToPng(withFonts(last.svg), last.w, last.h, 2, s.transparent), note: `${last.w * 2} × ${last.h * 2} px` };
    out.replaceChildren(results([item])); out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const form = [
    section('Data', [ta, h('div', { class: 'cr-row' }, button('Open CSV / Excel file', () => fileIn.click(), { variant: 'secondary', iconName: 'FileSpreadsheet' }), fileIn,
      button('Example', () => { s.text = SAMPLE; ta.value = SAMPLE; change(); }, { variant: 'ghost', iconName: 'Sparkles' })), err,
    h('div', { class: 'cr-row' }, toggle(s, 'headerRow', 'First row has names', change), toggle(s, 'swap', 'Swap rows and columns', change))]),
    section('Chart', [
      field('Type', segmented(TYPES, s.type, (v) => { s.type = v; change(); })),
      grid(field('Title', txt(s, 'title', change)), field('Subtitle', txt(s, 'subtitle', change)), field('X-axis label', txt(s, 'xLabel', change)), field('Y-axis label', txt(s, 'yLabel', change))),
      grid3(field('Colours', pick(s, 'palette', [...Object.keys(PALETTES).map((k) => [k, k[0].toUpperCase() + k.slice(1)]), ['custom', 'Custom...']], change)),
        field('Legend', pick(s, 'legend', [['auto', 'Automatic'], ['always', 'Always'], ['none', 'Hidden']], change)),
        field('Size', pick(s, 'size', [['standard', 'Standard 3:2'], ['wide', 'Wide 16:9'], ['square', 'Square'], ['tall', 'Tall 4:5']], change))),
      field('Custom colours (hex codes, used when "Custom..." is chosen)', txt(s, 'custom', change, { placeholder: '#1f3a5f, #c0792a, #4c9f70' })),
      h('div', { class: 'cr-row' }, toggle(s, 'values', 'Show values', change), toggle(s, 'grid', 'Grid lines', change), toggle(s, 'markers', 'Line markers', change), toggle(s, 'transparent', 'Transparent background', change)),
      field('Background colour', color(s, 'background', change)),
    ]),
    section('Numbers & axis', [
      grid(field('Format', pick(s, 'fmt', [['auto', '1,234.5'], ['compact', '1.2K'], ['percent', '12%'], ['plain', '1234.5']], change)), field('Decimals', pick(s, 'decimals', [['auto', 'Automatic'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']], change)),
        field('Prefix', txt(s, 'prefix', change, { placeholder: '$' })), field('Suffix', txt(s, 'suffix', change, { placeholder: ' kg' })),
        field('Axis minimum', txt(s, 'yMin', change, { inputmode: 'decimal', placeholder: 'auto' })), field('Axis maximum', txt(s, 'yMax', change, { inputmode: 'decimal', placeholder: 'auto' }))),
    ], { open: false }),
  ];
  const side = [h('div', { class: 'cr-chart-box' }, stage), info,
    h('div', { class: 'cr-export-btns' }, button('Download PNG', () => exportItems('png'), { iconName: 'Image' }), button('Download SVG', () => exportItems('svg'), { variant: 'secondary', iconName: 'FileCode' })), out];
  root.append(h('div', { class: 'cr-layout' }, h('div', { class: 'cr-form' }, form), h('div', { class: 'cr-side' }, side)));
  render();
  fontsReady.then(render);
}
