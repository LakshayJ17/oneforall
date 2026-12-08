// Gradient & Pattern Generator: linear / radial / conic gradients, soft "mesh" blends, patterns, optional grain → CSS, PNG, SVG.
import { h, button, results, segmented, errorMessage } from '../../ui.js';
import { draft, section, grid, grid3, field, pick, num, debounce } from './_create-ui.js';
import { toCss, paint, toSvg, sortedStops, PRESETS } from './_create-gradient.mjs';

const SIZES = [['1920x1080', 'Full HD 1920 × 1080'], ['2560x1440', 'QHD 2560 × 1440'], ['3840x2160', '4K 3840 × 2160'], ['1080x1080', 'Square 1080 × 1080'], ['1080x1920', 'Phone / story 1080 × 1920'], ['1500x500', 'Banner 1500 × 500'], ['custom', 'Custom...']];
const blank = () => ({ mode: 'gradient', type: 'linear', angle: 135, cx: 50, cy: 50, spread: 62, noise: 0, stops: structuredClone(PRESETS[0].stops), pattern: 'stripes', c1: '#1f3a5f', c2: '#f4efe6', psize: 28, size: '1920x1080', cw: 1600, ch: 900 });

export async function mount(root) {
  const d = draft('gradient', blank());
  let s = d.data;
  if (!Array.isArray(s.stops) || s.stops.length < 2) s.stops = blank().stops;
  const canvas = h('canvas', { class: 'cr-grad-canvas', role: 'img', 'aria-label': 'Preview' });
  const cssBox = h('textarea', { class: 'textarea', rows: 4, readOnly: true, spellcheck: false, 'aria-label': 'CSS code' });
  const out = h('div', { class: 'cr-out' });
  const err = h('div', { class: 'dz-error', hidden: true });
  const formHost = h('div', { class: 'cr-form' });
  const dims = () => { if (s.size !== 'custom') return s.size.split('x').map(Number); return [Math.min(8000, Math.max(16, Math.round(s.cw) || 1600)), Math.min(8000, Math.max(16, Math.round(s.ch) || 900))]; };

  const render = () => {
    const [W, H] = dims();
    const pw = 720; const ph = Math.max(40, Math.round((pw * H) / W));
    canvas.width = pw; canvas.height = Math.min(ph, 1400);
    canvas.style.aspectRatio = `${W} / ${H}`;
    // preview is drawn in export coordinates scaled down, so it matches the downloaded image
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    paint(ctx, s, canvas.width, canvas.height, canvas.width / W);
    cssBox.value = toCss(s) + (s.noise > 0 ? '\n/* grain is included in the PNG / SVG download */' : '');
  };
  const change = debounce(() => { d.data = s; render(); }, 60);

  function stopsEditor() {
    const wrap = h('div', { class: 'cr-list' });
    const draw = () => {
      wrap.replaceChildren(...s.stops.map((st, i) => h('div', { class: 'cr-row' },
        h('input', { type: 'color', class: 'input color', value: st.color, 'aria-label': `Colour ${i + 1}`, oninput: (e) => { st.color = e.target.value; change(); } }),
        s.mode === 'mesh' ? h('span', { class: 'grow cr-meta' }, i === 0 ? 'Base colour' : ['Top left', 'Top right', 'Bottom right', 'Bottom left', 'Centre'][i - 1] || '') : h('input', { type: 'number', class: 'input grow', min: 0, max: 100, step: 1, value: st.pos, 'aria-label': `Position of colour ${i + 1} in percent`, oninput: (e) => { st.pos = Math.min(100, Math.max(0, Number(e.target.value) || 0)); change(); } }),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Remove colour ${i + 1}`, disabled: s.stops.length <= 2, onclick: () => { s.stops.splice(i, 1); draw(); change(); } }, '✕'))),
      button('Add colour', () => { const so = sortedStops(s.stops); const a = so.at(-2); const b = so.at(-1); if (s.stops.length >= (s.mode === 'mesh' ? 6 : 12)) return; s.stops.push({ color: b.color, pos: s.mode === 'mesh' ? 100 : Math.round((a.pos + b.pos) / 2) }); draw(); change(); }, { variant: 'secondary', iconName: 'Plus' }));
    };
    draw();
    return wrap;
  }

  function buildForm() {
    const kids = [field('Kind', segmented([['gradient', 'Gradient'], ['mesh', 'Soft blend'], ['pattern', 'Pattern']], s.mode, (v) => { s.mode = v; if (v === 'mesh' && s.stops.length < 3) s.stops = structuredClone(PRESETS.find((p) => p.mode === 'mesh').stops); rebuild(); }))];
    if (s.mode === 'pattern') {
      kids.push(grid(field('Pattern', pick(s, 'pattern', [['stripes', 'Stripes'], ['dots', 'Dots'], ['grid', 'Grid'], ['checker', 'Checkerboard']], () => rebuild())), field('Size (px)', num(s, 'psize', change, { min: 4, max: 400, step: 1 }))),
        grid(field('Colour 1', h('input', { type: 'color', class: 'input color', value: s.c1, oninput: (e) => { s.c1 = e.target.value; change(); } })), field('Colour 2', h('input', { type: 'color', class: 'input color', value: s.c2, oninput: (e) => { s.c2 = e.target.value; change(); } }))));
      if (s.pattern === 'stripes') kids.push(field('Angle', angleSlider()));
    } else {
      if (s.mode === 'gradient') {
        kids.push(field('Type', segmented([['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']], s.type, (v) => { s.type = v; rebuild(); })));
        if (s.type !== 'radial') kids.push(field(s.type === 'conic' ? 'Start angle' : 'Angle', angleSlider()));
        if (s.type !== 'linear') kids.push(grid(field('Centre X (%)', num(s, 'cx', change, { min: 0, max: 100, step: 1 })), field('Centre Y (%)', num(s, 'cy', change, { min: 0, max: 100, step: 1 }))));
      } else kids.push(field('Softness', h('input', { type: 'range', class: 'slider', min: 25, max: 100, step: 1, value: s.spread, 'aria-label': 'Softness', oninput: (e) => { s.spread = e.target.valueAsNumber; change(); } })));
      kids.push(field(s.mode === 'mesh' ? 'Colours' : 'Colours and positions (%)', stopsEditor()));
    }
    kids.push(field('Grain', h('input', { type: 'range', class: 'slider', min: 0, max: 60, step: 1, value: s.noise, 'aria-label': 'Grain', oninput: (e) => { s.noise = e.target.valueAsNumber; change(); } })));
    return [
      section('Presets', h('div', { class: 'cr-grad-presets' }, PRESETS.map((p) => { const b = h('button', { type: 'button', class: 'cr-grad-preset', title: p.name, 'aria-label': `Preset ${p.name}`, onclick: () => { s = { ...s, mode: p.mode || 'gradient', type: p.type || s.type, angle: p.angle ?? s.angle, cx: p.cx ?? 50, cy: p.cy ?? 50, spread: p.spread ?? s.spread, stops: structuredClone(p.stops) }; rebuild(); } }); const c = document.createElement('canvas'); c.width = 96; c.height = 60; paint(c.getContext('2d'), { ...blank(), ...p, mode: p.mode || 'gradient', noise: 0 }, 96, 60, 0.1); b.append(c); return b; }))),
      section('Design', kids),
      section('Image size', [grid3(field('Size', pick(s, 'size', SIZES, () => rebuild())), ...(s.size === 'custom' ? [field('Width (px)', num(s, 'cw', change, { min: 16, max: 8000, step: 1 })), field('Height (px)', num(s, 'ch', change, { min: 16, max: 8000, step: 1 }))] : []))]),
    ];
  }
  function angleSlider() { const o = h('output', { class: 'slider-val' }, `${s.angle}°`); return h('div', { class: 'slider-wrap' }, h('input', { type: 'range', class: 'slider', min: 0, max: 360, step: 1, value: s.angle, 'aria-label': 'Angle in degrees', oninput: (e) => { s.angle = e.target.valueAsNumber; o.textContent = `${s.angle}°`; change(); } }), o); }
  function rebuild() { formHost.replaceChildren(...buildForm()); d.data = s; render(); }

  const makePng = async () => {
    const [W, H] = dims();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    paint(c.getContext('2d'), s, W, H, 1);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/png')), W, H, canvas: c };
  };
  const doExport = async (kind) => {
    err.hidden = true;
    try {
      const [W, H] = dims(); let item;
      if (kind === 'png') { const p = await makePng(); item = { name: 'gradient.png', blob: p.blob, note: `${W} × ${H} px` }; }
      else {
        let svg = toSvg(s, W, H); let note = 'vector';
        if (!svg) { const p = await makePng(); svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><image width="${W}" height="${H}" href="${p.canvas.toDataURL('image/png')}"/></svg>`; note = 'conic gradients are embedded as an image (SVG has no conic gradient)'; }
        item = { name: 'gradient.svg', blob: new Blob([svg], { type: 'image/svg+xml' }), note };
      }
      out.replaceChildren(results([item])); out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { err.textContent = errorMessage(e); err.hidden = false; }
  };
  const copyBtn = button('Copy CSS', async () => { try { await navigator.clipboard.writeText(toCss(s)); } catch { cssBox.select(); document.execCommand('copy'); } copyBtn.lastChild.textContent = 'Copied'; setTimeout(() => { copyBtn.lastChild.textContent = 'Copy CSS'; }, 1400); }, { variant: 'secondary', iconName: 'Copy' });

  root.append(h('div', { class: 'cr-layout' }, formHost,
    h('div', { class: 'cr-side' }, h('div', { class: 'cr-chart-box' }, canvas), field('CSS', cssBox),
      h('div', { class: 'cr-export-btns' }, copyBtn, button('Download PNG', () => doExport('png'), { iconName: 'Image' }), button('Download SVG', () => doExport('svg'), { variant: 'secondary', iconName: 'FileCode' })), err, out)));
  rebuild();
}
