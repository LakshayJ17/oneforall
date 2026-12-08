import { h, field, select, segmented, checkbox, button, colorInput, input } from '../../ui.js';
import { card, muted, copyButton, kids } from './_dev2-common.js';

const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${+a.toFixed(2)})`; };
const range = (label, value, min, max, step, onChange, unit = '') => {
  const out = h('output', { class: 'slider-val' }, `${value}${unit}`);
  const r = h('input', { type: 'range', class: 'slider', min, max, step, value, 'aria-label': label, oninput: (e) => { out.textContent = `${e.target.value}${unit}`; onChange(Number(e.target.value)); } });
  return field(label, h('div', { class: 'slider-wrap' }, r, out));
};
const color = (label, value, onChange) => field(label, colorInput(value, onChange));

// ---------- generators (pure; exported for tests) ----------
export const css = {
  boxShadow: (layers) => layers.map((l) => `${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${hexA(l.color, l.alpha)}`).join(',\n    '),
  radius: (r) => {
    const h4 = [r.tl, r.tr, r.br, r.bl]; const v4 = [r.tlv, r.trv, r.brv, r.blv];
    const short = (a) => (a[0] === a[1] && a[1] === a[2] && a[2] === a[3] ? `${a[0]}${r.unit}` : a[0] === a[2] && a[1] === a[3] ? `${a[0]}${r.unit} ${a[1]}${r.unit}` : a[1] === a[3] ? `${a[0]}${r.unit} ${a[1]}${r.unit} ${a[2]}${r.unit}` : a.map((x) => `${x}${r.unit}`).join(' '));
    const same = h4.every((x, i) => x === v4[i]);
    return same || !r.elliptical ? short(h4) : `${short(h4)} / ${short(v4)}`;
  },
  textShadow: (layers) => layers.map((l) => `${l.x}px ${l.y}px ${l.blur}px ${hexA(l.color, l.alpha)}`).join(', '),
};

export async function mount(root) {
  let tab = 'shadow';
  const body = h('div', { class: 'd2-stack' });
  const tabs = segmented([['shadow', 'Box shadow'], ['radius', 'Border radius'], ['text', 'Text shadow'], ['glass', 'Glass'], ['clip', 'Clip path'], ['flex', 'Flexbox'], ['grid', 'Grid'], ['bezier', 'Easing curve'], ['triangle', 'Triangle']], tab, (v) => { tab = v; show(); });
  root.append(h('div', { class: 'd2-stack' }, tabs, body));
  const codeBox = () => { const pre = h('pre', { class: 'dv-out', 'aria-label': 'Generated CSS' }); return { el: h('div', { class: 'dv-col' }, h('div', { class: 'dv-head' }, h('h3', {}, 'CSS'), copyButton(() => pre.textContent, { class: 'btn btn-secondary btn-sm' })), pre), set: (t) => { pre.textContent = t; } }; };
  const layout = (controls, stage, code) => h('div', { class: 'dv-split' }, card(...controls), h('div', { class: 'd2-stack' }, stage, code.el));

  const P = {};
  // ---- box shadow ----
  const shadow = { layers: [{ x: 0, y: 10, blur: 30, spread: -6, color: '#0f172a', alpha: 0.25, inset: false }, { x: 0, y: 2, blur: 6, spread: 0, color: '#0f172a', alpha: 0.12, inset: false }], bg: '#f4f4f5', box: '#ffffff', radius: 12 };
  P.shadow = () => {
    const code = codeBox(); const demo = h('div', { class: 'd2-demo' }, 'Preview'); const stage = h('div', { class: 'd2-stage plain' }, demo);
    const list = h('div', { class: 'd2-stack' });
    const upd = () => { const v = css.boxShadow(shadow.layers); demo.style.boxShadow = v.replace(/\n\s*/g, ' '); demo.style.background = shadow.box; demo.style.borderRadius = `${shadow.radius}px`; stage.style.background = shadow.bg; code.set(`.card {\n  border-radius: ${shadow.radius}px;\n  box-shadow:\n    ${v};\n}`); };
    const renderLayers = () => list.replaceChildren(...shadow.layers.map((l, i) => h('div', { class: 'd2-layer' },
      h('div', { class: 'd2-row' }, h('strong', { class: 'd2-grow' }, `Layer ${i + 1}`), checkbox('Inset', l.inset, (v) => { l.inset = v; upd(); }), shadow.layers.length > 1 ? button('Remove', () => { shadow.layers.splice(i, 1); renderLayers(); upd(); }, { variant: 'ghost', iconName: 'Trash2' }) : null),
      h('div', { class: 'd2-fields' }, range('X offset', l.x, -100, 100, 1, (v) => { l.x = v; upd(); }, 'px'), range('Y offset', l.y, -100, 100, 1, (v) => { l.y = v; upd(); }, 'px'),
        range('Blur', l.blur, 0, 200, 1, (v) => { l.blur = v; upd(); }, 'px'), range('Spread', l.spread, -100, 100, 1, (v) => { l.spread = v; upd(); }, 'px'),
        color('Colour', l.color, (v) => { l.color = v; upd(); }), range('Opacity', l.alpha, 0, 1, 0.01, (v) => { l.alpha = v; upd(); })))));
    renderLayers(); upd();
    return layout([list, button('Add layer', () => { shadow.layers.push({ x: 0, y: 4, blur: 12, spread: 0, color: '#000000', alpha: 0.15, inset: false }); renderLayers(); upd(); }, { variant: 'secondary', iconName: 'Plus' }),
      h('div', { class: 'd2-fields' }, color('Box', shadow.box, (v) => { shadow.box = v; upd(); }), color('Background', shadow.bg, (v) => { shadow.bg = v; upd(); }), range('Corner radius', shadow.radius, 0, 60, 1, (v) => { shadow.radius = v; upd(); }, 'px'))], stage, code);
  };
  // ---- radius ----
  const rad = { tl: 30, tr: 70, br: 30, bl: 70, tlv: 70, trv: 30, brv: 70, blv: 30, unit: '%', elliptical: true };
  P.radius = () => {
    const code = codeBox(); const demo = h('div', { class: 'd2-demo', style: { width: '220px', height: '220px', background: 'var(--brand)', border: '0' } }); const stage = h('div', { class: 'd2-stage plain' }, demo);
    const upd = () => { const v = css.radius(rad); demo.style.borderRadius = v; code.set(`border-radius: ${v};`); };
    const sl = (label, key) => range(label, rad[key], 0, rad.unit === '%' ? 100 : 200, 1, (v) => { rad[key] = v; upd(); }, rad.unit);
    const grid8 = h('div', { class: 'd2-fields' });
    const fill = () => grid8.replaceChildren(sl('Top-left', 'tl'), sl('Top-right', 'tr'), sl('Bottom-right', 'br'), sl('Bottom-left', 'bl'), ...(rad.elliptical ? [sl('Top-left (vertical)', 'tlv'), sl('Top-right (vertical)', 'trv'), sl('Bottom-right (vertical)', 'brv'), sl('Bottom-left (vertical)', 'blv')] : []));
    fill(); upd();
    return layout([h('div', { class: 'd2-row' }, field('Unit', segmented([['%', '%'], ['px', 'px']], rad.unit, (v) => { rad.unit = v; fill(); upd(); })), checkbox('Elliptical corners (8 values)', rad.elliptical, (v) => { rad.elliptical = v; fill(); upd(); })), grid8,
      h('div', { class: 'd2-chips' }, [['Blob', [30, 70, 70, 30, 30, 30, 70, 70]], ['Leaf', [0, 100, 0, 100, 0, 100, 0, 100]], ['Pill', [50, 50, 50, 50, 50, 50, 50, 50]], ['Egg', [50, 50, 50, 50, 60, 60, 40, 40]], ['Square', [0, 0, 0, 0, 0, 0, 0, 0]]].map(([n, v]) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { [rad.tl, rad.tr, rad.br, rad.bl, rad.tlv, rad.trv, rad.brv, rad.blv] = v; rad.unit = '%'; show(); } }, n)))], stage, code);
  };
  // ---- text shadow ----
  const ts = { text: 'Hello', size: 72, color: '#111827', layers: [{ x: 2, y: 2, blur: 0, color: '#f43f5e', alpha: 1 }, { x: 4, y: 4, blur: 0, color: '#3b82f6', alpha: 1 }], bg: '#ffffff' };
  P.text = () => {
    const code = codeBox(); const demo = h('div', { style: { fontWeight: '800', lineHeight: '1.1', textAlign: 'center', wordBreak: 'break-word' } }); const stage = h('div', { class: 'd2-stage plain' }, demo);
    const list = h('div', { class: 'd2-stack' });
    const upd = () => { const v = css.textShadow(ts.layers); demo.textContent = ts.text; demo.style.fontSize = `${ts.size}px`; demo.style.color = ts.color; demo.style.textShadow = v; stage.style.background = ts.bg; code.set(`color: ${ts.color};\ntext-shadow: ${v};`); };
    const renderLayers = () => list.replaceChildren(...ts.layers.map((l, i) => h('div', { class: 'd2-layer' }, h('div', { class: 'd2-row' }, h('strong', { class: 'd2-grow' }, `Shadow ${i + 1}`), ts.layers.length > 1 ? button('Remove', () => { ts.layers.splice(i, 1); renderLayers(); upd(); }, { variant: 'ghost', iconName: 'Trash2' }) : null),
      h('div', { class: 'd2-fields' }, range('X', l.x, -50, 50, 1, (v) => { l.x = v; upd(); }, 'px'), range('Y', l.y, -50, 50, 1, (v) => { l.y = v; upd(); }, 'px'), range('Blur', l.blur, 0, 60, 1, (v) => { l.blur = v; upd(); }, 'px'), color('Colour', l.color, (v) => { l.color = v; upd(); }), range('Opacity', l.alpha, 0, 1, 0.01, (v) => { l.alpha = v; upd(); })))));
    renderLayers(); upd();
    return layout([field('Text', input({ value: ts.text, oninput: (e) => { ts.text = e.target.value; upd(); } })), h('div', { class: 'd2-fields' }, range('Size', ts.size, 12, 160, 1, (v) => { ts.size = v; upd(); }, 'px'), color('Text colour', ts.color, (v) => { ts.color = v; upd(); }), color('Background', ts.bg, (v) => { ts.bg = v; upd(); })),
      list, button('Add shadow', () => { ts.layers.push({ x: 0, y: 0, blur: 12, color: '#000000', alpha: 0.5 }); renderLayers(); upd(); }, { variant: 'secondary', iconName: 'Plus' })], stage, code);
  };
  // ---- glass ----
  const gl = { blur: 14, alpha: 0.18, color: '#ffffff', border: 0.35, radius: 18, saturate: 160 };
  P.glass = () => {
    const code = codeBox();
    const demo = h('div', { style: { width: '260px', height: '160px', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '700', position: 'relative', zIndex: '1' } }, 'Frosted glass');
    const stage = h('div', { class: 'd2-stage', style: { background: 'radial-gradient(circle at 25% 30%, #f472b6 0 18%, transparent 19%), radial-gradient(circle at 75% 70%, #38bdf8 0 22%, transparent 23%), linear-gradient(135deg, #6366f1, #0ea5e9)' } }, demo);
    const upd = () => {
      const s = { background: hexA(gl.color, gl.alpha), 'backdrop-filter': `blur(${gl.blur}px) saturate(${gl.saturate}%)`, border: `1px solid ${hexA(gl.color, gl.border)}`, 'border-radius': `${gl.radius}px`, 'box-shadow': '0 8px 32px rgba(0, 0, 0, 0.18)' };
      Object.entries(s).forEach(([k, v]) => demo.style.setProperty(k, v)); demo.style.setProperty('-webkit-backdrop-filter', s['backdrop-filter']);
      code.set(`.glass {\n  background: ${s.background};\n  -webkit-backdrop-filter: ${s['backdrop-filter']};\n  backdrop-filter: ${s['backdrop-filter']};\n  border: ${s.border};\n  border-radius: ${s['border-radius']};\n  box-shadow: ${s['box-shadow']};\n}`);
    };
    upd();
    return layout([h('div', { class: 'd2-fields' }, range('Blur', gl.blur, 0, 40, 1, (v) => { gl.blur = v; upd(); }, 'px'), range('Transparency', gl.alpha, 0, 1, 0.01, (v) => { gl.alpha = v; upd(); }), color('Tint', gl.color, (v) => { gl.color = v; upd(); }),
      range('Border opacity', gl.border, 0, 1, 0.01, (v) => { gl.border = v; upd(); }), range('Saturation', gl.saturate, 100, 250, 5, (v) => { gl.saturate = v; upd(); }, '%'), range('Corner radius', gl.radius, 0, 50, 1, (v) => { gl.radius = v; upd(); }, 'px'))], stage, code);
  };
  // ---- clip path ----
  const SHAPES = { Triangle: [[50, 0], [0, 100], [100, 100]], Trapezoid: [[20, 0], [80, 0], [100, 100], [0, 100]], Pentagon: [[50, 0], [100, 38], [82, 100], [18, 100], [0, 38]], Hexagon: [[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]],
    Star: [[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]], Arrow: [[0, 20], [60, 20], [60, 0], [100, 50], [60, 100], [60, 80], [0, 80]], Message: [[0, 0], [100, 0], [100, 75], [75, 75], [75, 100], [50, 75], [0, 75]], Cross: [[35, 0], [65, 0], [65, 35], [100, 35], [100, 65], [65, 65], [65, 100], [35, 100], [35, 65], [0, 65], [0, 35], [35, 35]] };
  let clip = SHAPES.Hexagon.map((p) => [...p]);
  P.clip = () => {
    const code = codeBox(); const shape = h('div', { class: 'd2-clip-shape' }); const area = h('div', { class: 'd2-clip-stage' }, shape); const stage = h('div', { class: 'd2-stage plain' }, area);
    const poly = () => `polygon(${clip.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
    const upd = () => { shape.style.clipPath = poly(); code.set(`clip-path: ${poly()};`); area.querySelectorAll('.d2-clip-pt').forEach((b, i) => { b.style.left = `${clip[i][0]}%`; b.style.top = `${clip[i][1]}%`; }); };
    const pts = () => { area.querySelectorAll('.d2-clip-pt').forEach((b) => b.remove()); clip.forEach((p, i) => {
      const b = h('button', { type: 'button', class: 'd2-clip-pt', 'aria-label': `Point ${i + 1} (${p[0]}%, ${p[1]}%). Arrow keys move it.`,
        onkeydown: (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); clip[i] = [Math.max(0, Math.min(100, clip[i][0] + d[0])), Math.max(0, Math.min(100, clip[i][1] + d[1]))]; upd(); } } });
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); const mv = (ev) => { const r = area.getBoundingClientRect(); clip[i] = [Math.round(Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100))), Math.round(Math.max(0, Math.min(100, ((ev.clientY - r.top) / r.height) * 100)))]; upd(); }; const up = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', up); }; b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up); });
      area.append(b); }); upd(); };
    pts();
    return layout([muted('Drag the points (or focus one and use the arrow keys). Pick a starting shape:'), h('div', { class: 'd2-chips' }, Object.keys(SHAPES).map((n) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { clip = SHAPES[n].map((p) => [...p]); pts(); } }, n))),
      h('div', { class: 'd2-row' }, button('Add point', () => { const a = clip[clip.length - 1]; const b = clip[0]; clip.push([Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]); pts(); }, { variant: 'secondary', iconName: 'Plus' }), button('Remove last point', () => { if (clip.length > 3) { clip.pop(); pts(); } }, { variant: 'ghost', iconName: 'Minus' }))], stage, code);
  };
  // ---- flexbox ----
  const fx = { direction: 'row', wrap: 'nowrap', justify: 'flex-start', align: 'stretch', content: 'normal', gap: 12, items: 5 };
  P.flex = () => {
    const code = codeBox(); const box = h('div', { class: 'd2-flexbox' }); const stage = h('div', { class: 'd2-stack' }, box);
    const upd = () => {
      box.style.display = 'flex'; box.style.flexDirection = fx.direction; box.style.flexWrap = fx.wrap; box.style.justifyContent = fx.justify; box.style.alignItems = fx.align; box.style.alignContent = fx.content; box.style.gap = `${fx.gap}px`;
      box.replaceChildren(...Array.from({ length: fx.items }, (_, i) => h('div', { style: { padding: `${8 + (i % 3) * 8}px 14px` } }, String(i + 1))));
      code.set(`.container {\n  display: flex;\n  flex-direction: ${fx.direction};\n  flex-wrap: ${fx.wrap};\n  justify-content: ${fx.justify};\n  align-items: ${fx.align};${fx.wrap !== 'nowrap' ? `\n  align-content: ${fx.content};` : ''}\n  gap: ${fx.gap}px;\n}`);
    };
    const s = (label, key, opts) => field(label, select(opts.map((o) => [o, o]), fx[key], (v) => { fx[key] = v; upd(); }));
    upd();
    return layout([h('div', { class: 'd2-fields' }, s('flex-direction', 'direction', ['row', 'row-reverse', 'column', 'column-reverse']), s('flex-wrap', 'wrap', ['nowrap', 'wrap', 'wrap-reverse']),
      s('justify-content', 'justify', ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly']), s('align-items', 'align', ['stretch', 'flex-start', 'center', 'flex-end', 'baseline']),
      s('align-content', 'content', ['normal', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'stretch']), range('gap', fx.gap, 0, 48, 1, (v) => { fx.gap = v; upd(); }, 'px'), range('Items', fx.items, 1, 12, 1, (v) => { fx.items = v; upd(); }))], stage, code);
  };
  // ---- grid ----
  const gd = { cols: 'repeat(3, 1fr)', rows: 'auto', gap: 12, items: 7, justify: 'stretch', align: 'stretch', flow: 'row' };
  P.grid = () => {
    const code = codeBox(); const box = h('div', { class: 'd2-flexbox' }); const stage = h('div', { class: 'd2-stack' }, box);
    const upd = () => {
      box.style.display = 'grid'; box.style.gridTemplateColumns = gd.cols; box.style.gridTemplateRows = gd.rows; box.style.gap = `${gd.gap}px`; box.style.justifyItems = gd.justify; box.style.alignItems = gd.align; box.style.gridAutoFlow = gd.flow;
      box.replaceChildren(...Array.from({ length: gd.items }, (_, i) => h('div', {}, String(i + 1))));
      code.set(`.container {\n  display: grid;\n  grid-template-columns: ${gd.cols};\n  grid-template-rows: ${gd.rows};\n  grid-auto-flow: ${gd.flow};\n  justify-items: ${gd.justify};\n  align-items: ${gd.align};\n  gap: ${gd.gap}px;\n}`);
    };
    upd();
    return layout([field('grid-template-columns', input({ value: gd.cols, style: { fontFamily: 'var(--mono)' }, oninput: (e) => { gd.cols = e.target.value; upd(); } })),
      h('div', { class: 'd2-chips' }, ['repeat(3, 1fr)', '1fr 2fr', '200px 1fr', 'repeat(auto-fill, minmax(120px, 1fr))', 'repeat(4, 1fr)', '1fr auto 1fr'].map((c) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { gd.cols = c; show(); } }, h('code', {}, c)))),
      field('grid-template-rows', input({ value: gd.rows, style: { fontFamily: 'var(--mono)' }, oninput: (e) => { gd.rows = e.target.value; upd(); } })),
      h('div', { class: 'd2-fields' }, field('justify-items', select(['stretch', 'start', 'center', 'end'].map((o) => [o, o]), gd.justify, (v) => { gd.justify = v; upd(); })), field('align-items', select(['stretch', 'start', 'center', 'end'].map((o) => [o, o]), gd.align, (v) => { gd.align = v; upd(); })),
        field('grid-auto-flow', select(['row', 'column', 'row dense', 'column dense'].map((o) => [o, o]), gd.flow, (v) => { gd.flow = v; upd(); })), range('gap', gd.gap, 0, 48, 1, (v) => { gd.gap = v; upd(); }, 'px'), range('Items', gd.items, 1, 24, 1, (v) => { gd.items = v; upd(); }))], stage, code);
  };
  // ---- bezier ----
  let bz = [0.65, 0, 0.35, 1];
  const PRE = { ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1], linear: [0, 0, 1, 1], easeInOutCubic: [0.65, 0, 0.35, 1], easeOutBack: [0.34, 1.56, 0.64, 1], easeInBack: [0.36, 0, 0.66, -0.56], easeOutExpo: [0.16, 1, 0.3, 1] };
  P.bezier = () => {
    const code = codeBox(); const S = 260; const PAD = 60;
    const cv = h('canvas', { class: 'd2-bezier', width: S, height: S + PAD * 2, 'aria-label': 'Easing curve editor. Drag the two handles.' });
    const ball = h('div', { style: { width: '28px', height: '28px', borderRadius: '50%', background: 'var(--brand)' } });
    const track = h('div', { style: { width: '100%', maxWidth: '360px', padding: '8px 0' } }, ball);
    const stage = h('div', { class: 'd2-stage plain' }, h('div', { class: 'd2-stack', style: { alignItems: 'center', width: '100%' } }, cv, track));
    const toPx = (x, y) => [x * S, PAD + (1 - y) * S];
    const draw = () => {
      const g = cv.getContext('2d'); const cs = getComputedStyle(document.documentElement);
      const fg = cs.getPropertyValue('--text').trim() || '#111'; const mutedC = cs.getPropertyValue('--border-strong').trim() || '#ccc'; const brand = cs.getPropertyValue('--brand').trim() || '#55f';
      g.clearRect(0, 0, cv.width, cv.height);
      g.strokeStyle = mutedC; g.lineWidth = 1; g.strokeRect(0.5, PAD + 0.5, S - 1, S - 1);
      const [x1, y1, x2, y2] = bz; const p0 = toPx(0, 0); const p1 = toPx(x1, y1); const p2 = toPx(x2, y2); const p3 = toPx(1, 1);
      g.strokeStyle = mutedC; g.beginPath(); g.moveTo(...p0); g.lineTo(...p1); g.moveTo(...p3); g.lineTo(...p2); g.stroke();
      g.strokeStyle = fg; g.lineWidth = 3; g.beginPath(); g.moveTo(...p0); g.bezierCurveTo(...p1, ...p2, ...p3); g.stroke();
      for (const p of [p1, p2]) { g.fillStyle = brand; g.beginPath(); g.arc(p[0], p[1], 8, 0, Math.PI * 2); g.fill(); }
      const v = `cubic-bezier(${bz.map((n) => +n.toFixed(2)).join(', ')})`;
      code.set(`transition: transform 600ms ${v};\nanimation-timing-function: ${v};`);
      ball.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(min(320px, 70vw))' }], { duration: 1200, easing: v, iterations: Infinity, direction: 'alternate' });
    };
    let drag = -1;
    cv.addEventListener('pointerdown', (e) => { const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) * (cv.width / r.width); const y = (e.clientY - r.top) * (cv.height / r.height); const d = [toPx(bz[0], bz[1]), toPx(bz[2], bz[3])].map((p) => Math.hypot(p[0] - x, p[1] - y)); drag = d[0] < d[1] ? 0 : 1; if (d[drag] > 30) drag = -1; else cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (drag < 0) return; const r = cv.getBoundingClientRect(); const x = Math.max(0, Math.min(1, ((e.clientX - r.left) * (cv.width / r.width)) / S)); const y = Math.max(-0.6, Math.min(1.6, 1 - ((e.clientY - r.top) * (cv.height / r.height) - PAD) / S)); bz[drag * 2] = +x.toFixed(2); bz[drag * 2 + 1] = +y.toFixed(2); draw(); });
    cv.addEventListener('pointerup', () => { drag = -1; });
    const vals = h('div', { class: 'd2-fields' }, ...['x1', 'y1', 'x2', 'y2'].map((n, i) => field(n, input({ type: 'number', step: 0.01, value: bz[i], min: i % 2 ? -2 : 0, max: i % 2 ? 3 : 1, oninput: (e) => { const v = Number(e.target.value); if (Number.isFinite(v)) { bz[i] = i % 2 ? v : Math.max(0, Math.min(1, v)); draw(); } } }))));
    setTimeout(draw, 0);
    return layout([muted('Drag the two handles, type values, or start from a preset.'), vals, h('div', { class: 'd2-chips' }, Object.entries(PRE).map(([n, v]) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { bz = [...v]; show(); } }, n)))], stage, code);
  };
  // ---- triangle ----
  const tri = { dir: 'up', w: 80, hgt: 60, color: '#6366f1' };
  P.triangle = () => {
    const code = codeBox(); const demo = h('div', {}); const stage = h('div', { class: 'd2-stage plain' }, demo);
    const upd = () => {
      const { w, hgt, color: c } = tri; const half = w / 2; const t = 'transparent';
      const m = { up: [`0 ${half}px ${hgt}px ${half}px`, `${t} ${t} ${c} ${t}`], down: [`${hgt}px ${half}px 0 ${half}px`, `${c} ${t} ${t} ${t}`], left: [`${half}px ${hgt}px ${half}px 0`, `${t} ${c} ${t} ${t}`], right: [`${half}px 0 ${half}px ${hgt}px`, `${t} ${t} ${t} ${c}`],
        'top-left': [`${hgt}px ${w}px 0 0`, `${c} ${t} ${t} ${t}`], 'top-right': [`0 ${w}px ${hgt}px 0`, `${t} ${c} ${t} ${t}`], 'bottom-left': [`${hgt}px 0 0 ${w}px`, `${t} ${t} ${t} ${c}`], 'bottom-right': [`0 0 ${hgt}px ${w}px`, `${t} ${t} ${c} ${t}`] }[tri.dir];
      Object.assign(demo.style, { width: '0', height: '0', borderStyle: 'solid', borderWidth: m[0], borderColor: m[1] });
      code.set(`.triangle {\n  width: 0;\n  height: 0;\n  border-style: solid;\n  border-width: ${m[0]};\n  border-color: ${m[1]};\n}`);
    };
    upd();
    return layout([field('Direction', select(['up', 'down', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'].map((d) => [d, d]), tri.dir, (v) => { tri.dir = v; upd(); })),
      h('div', { class: 'd2-fields' }, range('Width', tri.w, 4, 300, 1, (v) => { tri.w = v; upd(); }, 'px'), range('Height', tri.hgt, 4, 300, 1, (v) => { tri.hgt = v; upd(); }, 'px'), color('Colour', tri.color, (v) => { tri.color = v; upd(); }))], stage, code);
  };
  function show() { body.replaceChildren(P[tab]()); }
  show();
  void kids;
}
