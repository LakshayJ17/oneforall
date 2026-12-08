// Screen Size & Responsive Reference: device viewports, breakpoints, unit converter, clamp() generator, live viewport, sandboxed preview.
import { h, field, select, input, button, segmented } from '../../ui.js';
import { card, tabs, debounce, copyButton, textarea, stat, fmt } from './_web-common.js';
import { DEVICES, BREAKPOINTS, convertUnit, fluidClamp } from './_web-devices.mjs';

export async function mount(root) {
  // ---------- live viewport
  const live = h('div', { class: 'wb-grid' });
  const drawLive = () => {
    const w = window.innerWidth; const hh = window.innerHeight; const dpr = window.devicePixelRatio || 1;
    const tw = BREAKPOINTS['Tailwind CSS'].filter(([, px]) => w >= px).pop(); const bs = BREAKPOINTS['Bootstrap 5'].filter(([, px]) => w >= px).pop();
    live.replaceChildren(stat('Viewport (CSS px)', `${w} × ${hh}`), stat('Device pixel ratio', String(Math.round(dpr * 100) / 100)), stat('Screen', `${screen.width} × ${screen.height}`), stat('Physical pixels', `${Math.round(screen.width * dpr)} × ${Math.round(screen.height * dpr)}`),
      stat('Tailwind', tw ? tw[0] : 'base'), stat('Bootstrap', bs ? bs[0] : 'xs'), stat('Orientation', w >= hh ? 'landscape' : 'portrait'), stat('Pointer', matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'));
  };
  const onResize = debounce(drawLive, 80);
  window.addEventListener('resize', onResize);
  drawLive();

  // ---------- devices
  let q = ''; let kind = 'all';
  const tableHost = h('div', { class: 'wb-scroll', style: { maxHeight: '460px', overflowY: 'auto' } });
  let onPick = null;
  const drawDevices = () => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = DEVICES.filter((d) => (kind === 'all' || d.kind === kind) && terms.every((t) => `${d.name} ${d.kind} ${d.w} ${d.h} ${d.w}x${d.h}`.toLowerCase().includes(t)));
    tableHost.replaceChildren(rows.length ? h('table', { class: 'dv-table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Device'), h('th', {}, 'Viewport (CSS px)'), h('th', {}, 'DPR'), h('th', {}, 'Physical pixels'), h('th', {}, ''))),
      h('tbody', {}, rows.map((d) => h('tr', { 'data-device': d.name }, h('td', {}, d.name), h('td', { class: 'dv-mono' }, `${d.w} × ${d.h}`), h('td', { class: 'dv-mono' }, String(d.dpr)), h('td', { class: 'dv-mono' }, `${Math.round(d.w * d.dpr)} × ${Math.round(d.h * d.dpr)}`),
        h('td', {}, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => onPick && onPick(d) }, 'Preview')))))) : h('p', { class: 'dv-muted' }, 'No device matches.'));
  };

  // ---------- units
  const u = { v: 16, from: 'px', base: 16, parent: 16, vw: window.innerWidth, vh: window.innerHeight };
  const uOut = h('div', { class: 'dv-list' });
  const drawUnits = () => {
    const r = convertUnit(Number(u.v), u.from, u);
    if (!r) { uOut.replaceChildren(h('p', { class: 'dv-muted' }, 'Enter a number.')); return; }
    uOut.replaceChildren(...['px', 'rem', 'em', 'pt', '%', 'vw', 'vh'].map((k) => h('div', { class: 'dv-row', 'data-unit': k }, h('div', { class: 'dv-row-label' }, k), h('div', { class: 'dv-row-val' }, `${r[k]}${k}`), copyButton(() => `${r[k]}${k}`, { label: 'Copy', variant: 'ghost', class: 'btn btn-ghost btn-sm' }))));
  };
  const num = (obj, k, { then, ...attrs } = {}) => input({ type: 'number', step: 'any', value: obj[k], ...attrs, oninput: (e) => { obj[k] = e.target.value === '' ? NaN : Number(e.target.value); then(); } });

  // ---------- clamp
  const c = { min: 16, max: 24, minVw: 360, maxVw: 1280, base: 16, prop: 'font-size' };
  const cOut = h('div', { class: 'wb-stack' });
  const drawClamp = () => {
    const r = fluidClamp(Number(c.min), Number(c.max), Number(c.minVw), Number(c.maxVw), Number(c.base) || 16);
    if (!r) { cOut.replaceChildren(h('p', { class: 'dv-muted' }, 'Enter four numbers; the two viewport widths must differ.')); return; }
    const line = `${c.prop}: ${r.css};`;
    const now = r.at(window.innerWidth);
    cOut.replaceChildren(h('pre', { class: 'dv-out', 'data-clamp': r.css }, line), h('div', { class: 'wb-row' }, copyButton(() => line, { label: 'Copy CSS', variant: 'primary' })),
      h('p', { class: 'dv-muted' }, `Exactly ${c.min}px at ${c.minVw}px wide and ${c.max}px at ${c.maxVw}px wide, never smaller or larger. At your current width (${window.innerWidth}px) it is ${fmt(now, 2)}px. Sizes are in rem so they respect the reader's font-size setting.`),
      c.prop === 'font-size' ? h('div', { style: { fontSize: `${now}px`, lineHeight: '1.3' } }, 'Sample text at this size') : null);
  };

  // ---------- preview
  const pv = { w: 390, h: 844, html: '<h1>Hello</h1>\n<p>Paste your own HTML here to see it at different screen sizes.</p>\n<style>\n  body { font-family: system-ui; margin: 1.5rem; }\n  @media (min-width: 768px) { body { background: #eef; } }\n</style>' };
  const frame = h('iframe', { class: 'wb-frame', sandbox: 'allow-scripts', title: 'Preview at device size', referrerpolicy: 'no-referrer' });
  const stage = h('div', { class: 'wb-frame-wrap', style: { height: '520px' } }, frame);
  const pvLabel = h('span', { class: 'dv-muted' });
  const pvTa = textarea({ class: 'textarea', rows: 8, style: { minHeight: '160px' }, 'aria-label': 'HTML to preview' }); pvTa.value = pv.html;
  const wIn = input({ type: 'number', min: 100, max: 4000, value: pv.w, 'aria-label': 'Preview width', style: { width: '96px', flex: 'none' }, oninput: (e) => { pv.w = +e.target.value || 320; fit(); } });
  const hIn = input({ type: 'number', min: 100, max: 4000, value: pv.h, 'aria-label': 'Preview height', style: { width: '96px', flex: 'none' }, oninput: (e) => { pv.h = +e.target.value || 480; fit(); } });
  const fit = () => {
    const avail = Math.max(200, stage.clientWidth - 2);
    const scale = Math.min(1, avail / pv.w, 518 / pv.h);
    frame.style.width = `${pv.w}px`; frame.style.height = `${pv.h}px`; frame.style.transform = `scale(${scale})`; frame.style.transformOrigin = 'top center';
    frame.style.marginBottom = `${-(pv.h * (1 - scale))}px`;
    pvLabel.textContent = `${pv.w} × ${pv.h} CSS px${scale < 1 ? ` · shown at ${Math.round(scale * 100)}%` : ''}`;
  };
  const load = debounce(() => { pv.html = pvTa.value; frame.srcdoc = /<html[\s>]|<!doctype/i.test(pv.html) ? pv.html : `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body>${pv.html}</body></html>`; }, 250);
  pvTa.addEventListener('input', load);
  const openIn = h('input', { type: 'file', accept: '.html,.htm,text/html', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { pvTa.value = await f.text(); load(); } } });
  const quick = [['Phone', 390, 844], ['Small phone', 360, 640], ['Tablet', 768, 1024], ['Laptop', 1366, 768], ['Desktop', 1920, 1080]];
  const setSize = (w, hh) => { pv.w = w; pv.h = hh; wIn.value = w; hIn.value = hh; fit(); };

  const ui = tabs([
    ['devices', 'Devices', () => { drawDevices(); return h('div', { class: 'wb-stack' }, card('Your screen right now', live),
      card('Device viewports', h('div', { class: 'wb-row' }, input({ type: 'search', placeholder: 'Search devices or sizes, e.g. "iphone", "390"...', 'aria-label': 'Search devices', oninput: (e) => { q = e.target.value; drawDevices(); } }), segmented([['all', 'All'], ['phone', 'Phones'], ['tablet', 'Tablets'], ['laptop', 'Laptops'], ['desktop', 'Desktops']], 'all', (v) => { kind = v; drawDevices(); })),
        tableHost, h('p', { class: 'dv-muted' }, 'The viewport is what CSS media queries see. Phones and tablets are listed in portrait; swap the numbers for landscape. Physical pixels = viewport × DPR. Values are typical defaults; display-zoom settings change them.'))); }],
    ['breakpoints', 'Breakpoints', () => h('div', { class: 'wb-grid' }, Object.entries(BREAKPOINTS).map(([name, list]) => card(name, h('table', { class: 'dv-table' }, h('tbody', {}, list.map(([k, px]) => h('tr', {}, h('td', { class: 'dv-mono' }, k), h('td', { class: 'dv-mono' }, `≥ ${px}px`), h('td', { class: 'dv-mono' }, `${px / 16}rem`), h('td', {}, window.innerWidth >= px ? '● active' : '')))))))) ],
    ['units', 'Units', () => { drawUnits(); return h('div', { class: 'wb-two' }, card('Convert',
      h('div', { class: 'wb-grid' }, field('Value', num(u, 'v', { then: drawUnits, 'aria-label': 'Value' })), field('Unit', select(['px', 'rem', 'em', 'pt', '%', 'vw', 'vh'], u.from, (v) => { u.from = v; drawUnits(); })),
        field('Root font size (px)', num(u, 'base', { then: drawUnits })), field('Parent font size (px, for em and %)', num(u, 'parent', { then: drawUnits })),
        field('Viewport width (px)', num(u, 'vw', { then: drawUnits })), field('Viewport height (px)', num(u, 'vh', { then: drawUnits })))), card('Result', uOut)); }],
    ['clamp', 'Fluid clamp()', () => { drawClamp(); return h('div', { class: 'wb-two' }, card('Scale smoothly between two sizes',
      h('div', { class: 'wb-grid' }, field('Smallest size (px)', num(c, 'min', { then: drawClamp })), field('Largest size (px)', num(c, 'max', { then: drawClamp })), field('...at viewport width (px)', num(c, 'minVw', { then: drawClamp })), field('...at viewport width (px)', num(c, 'maxVw', { then: drawClamp })),
        field('Root font size (px)', num(c, 'base', { then: drawClamp })), field('CSS property', select(['font-size', 'padding', 'margin', 'gap', 'width', 'line-height'], c.prop, (v) => { c.prop = v; drawClamp(); })))), card('CSS', cOut)); }],
    ['preview', 'Preview HTML', () => { requestAnimationFrame(() => { fit(); load(); }); return h('div', { class: 'wb-stack' },
      card('Your HTML', pvTa, h('div', { class: 'wb-row' }, button('Open .html', () => openIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), openIn), h('p', { class: 'dv-muted' }, 'Paste a page or a fragment. Nothing is fetched by this tool; the preview runs in a locked-down frame.')),
      card('Preview', h('div', { class: 'wb-row' }, quick.map(([l, w, hh]) => button(l, () => setSize(w, hh), { variant: 'secondary', class: 'btn btn-secondary btn-sm' })), wIn, '×', hIn, button('Rotate', () => setSize(pv.h, pv.w), { variant: 'ghost', iconName: 'RotateCw', class: 'btn btn-ghost btn-sm' }), pvLabel), stage)); }],
  ]);
  onPick = (d) => { ui.show('preview'); setSize(d.w, d.h); };
  root.append(ui);
  return () => window.removeEventListener('resize', onResize);
}
