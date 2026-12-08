// Edit PDF: add text, shapes, highlights, freehand ink, images and whiteout. Output is vector where possible.
import { h, icon, dropzone, button, createStatus, errorMessage, results, select, field, baseName, readArrayBuffer } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, pdfBlob } from '../../lib/pdf.js';
import { createViewer, svg, svgPoint } from './_pdf3-viewer.js';
import { drawInVisibleFrame, fontCache, drawTextBlock, hexToRgb, measureText, STD_FONTS, FONT_OPTIONS, ASCENT, LINE_HEIGHT } from './_pdf3-common.js';

const TOOLS = [
  ['select', 'MousePointer2', 'Select'],
  ['text', 'Type', 'Text'],
  ['rect', 'Square', 'Rectangle'],
  ['ellipse', 'Circle', 'Ellipse'],
  ['line', 'Minus', 'Line'],
  ['arrow', 'MoveUpRight', 'Arrow'],
  ['highlight', 'Highlighter', 'Highlight'],
  ['pen', 'PenLine', 'Draw'],
  ['whiteout', 'Eraser', 'Whiteout'],
  ['image', 'ImagePlus', 'Image'],
];
const COLORS = ['#000000', '#e5484d', '#0090ff', '#30a46c', '#f76b15', '#8e4ec6', '#ffffff'];
const HL_COLORS = ['#ffe629', '#7ce38b', '#7cc4fa', '#ff9ecd', '#ffb259'];

let uid = 0;
const nid = () => `o${++uid}`;

export async function mount(root) {
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  let cleanup = null;

  function reset() {
    if (cleanup) { cleanup(); cleanup = null; }
    wrap.replaceChildren(dropzone({ accept: '.pdf,application/pdf', label: 'Choose a PDF to edit', hint: 'Add text, shapes, highlights, drawings, images and whiteout.', onFiles: ([f]) => start(f) }));
  }

  async function start(file) {
    const status = createStatus();
    wrap.replaceChildren(status.el);
    status.busy('Opening PDF…');
    try {
      const bytes = await readArrayBuffer(file);
      await loadPdfLib(bytes); // validates + friendly error for encrypted files
      const doc = await openPdfjs(bytes);
      cleanup = await editor(wrap, file, bytes, doc, reset);
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
      wrap.append(button('Choose another file', reset, { variant: 'secondary', iconName: 'RefreshCw' }));
    }
  }

  reset();
  return () => { if (cleanup) cleanup(); };
}

async function editor(wrap, file, bytes, doc, reset) {
  const state = {
    tool: 'select',
    color: '#e5484d',
    hlColor: '#ffe629',
    width: 2,
    fill: false,
    fontKey: 'Helvetica',
    size: 16,
    selected: null, // { page, id }
  };
  const objects = []; // per page arrays
  const images = new Map(); // id → { bytes, type, url, w, h }
  const history = [];
  let pendingImage = null;
  let editing = null;

  const status = createStatus();
  const pagesBox = h('div', {});
  const toolbar = h('div', { class: 'p3-toolbar', role: 'toolbar', 'aria-label': 'Editing tools' });
  const side = h('div', { class: 'p3-side' });
  const out = h('div', {});
  const imgInput = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) loadImageFile(f); } });

  wrap.replaceChildren(
    h('div', { class: 'p3-bar' }, icon('FileText', 18), h('span', { class: 'p3-fname', title: file.name }, file.name),
      h('span', { class: 'pill' }, `${doc.numPages} page${doc.numPages > 1 ? 's' : ''}`),
      button('Change file', () => reset(), { variant: 'ghost', iconName: 'RefreshCw' })),
    h('div', { class: 'p3-editor' }, h('div', {}, toolbar, pagesBox), side),
    status.el, out, imgInput);

  const viewer = await createViewer(pagesBox, doc);
  viewer.pages.forEach((pg) => { objects[pg.index] = []; attachPage(pg); });

  /* ---------------- history ---------------- */
  const snapshot = () => JSON.stringify(objects);
  function pushHistory() { history.push(snapshot()); if (history.length > 150) history.shift(); updateButtons(); }
  function undo() {
    if (!history.length) return;
    const prev = JSON.parse(history.pop());
    prev.forEach((arr, i) => { objects[i] = arr; });
    state.selected = null;
    redrawAll();
    renderSide();
  }

  /* ---------------- toolbar ---------------- */
  const toolBtns = {};
  const undoBtn = h('button', { type: 'button', class: 'p3-tbtn', title: 'Undo (Ctrl+Z)', onclick: undo }, icon('Undo2', 16), 'Undo');
  const delBtn = h('button', { type: 'button', class: 'p3-tbtn', title: 'Delete selected (Del)', onclick: () => deleteSelected() }, icon('Trash2', 16), 'Delete');
  for (const [id, ic, label] of TOOLS) {
    toolBtns[id] = h('button', { type: 'button', class: 'p3-tbtn', 'data-tool': id, title: label, 'aria-pressed': 'false', onclick: () => setTool(id) }, icon(ic, 16), label);
    toolbar.append(toolBtns[id]);
    if (id === 'select' || id === 'whiteout') toolbar.append(h('span', { class: 'p3-tsep' }));
  }
  toolbar.append(h('span', { class: 'p3-tsep' }), undoBtn, delBtn);

  function setTool(t) {
    commitText();
    if (t === 'image') { imgInput.click(); return; }
    state.tool = t;
    pendingImage = null;
    if (t !== 'select') state.selected = null;
    for (const [id, b] of Object.entries(toolBtns)) { b.classList.toggle('active', id === t); b.setAttribute('aria-pressed', String(id === t)); }
    viewer.pages.forEach((pg) => { pg.el.dataset.tool = t; });
    redrawAll();
    renderSide();
  }

  function updateButtons() {
    undoBtn.disabled = !history.length;
    delBtn.disabled = !state.selected;
  }

  /* ---------------- side panel ---------------- */
  const swatches = (list, cur, onPick) => h('div', { class: 'p3-colors' }, list.map((c) =>
    h('button', { type: 'button', class: `p3-swatch${c.toLowerCase() === String(cur).toLowerCase() ? ' active' : ''}`, style: { background: c }, title: c, 'aria-label': `Color ${c}`, onclick: () => onPick(c) })),
  h('input', { type: 'color', class: 'input color', value: cur && cur.startsWith('#') && cur.length === 7 ? cur : '#000000', title: 'Custom color', oninput: (e) => onPick(e.target.value) }));

  function renderSide() {
    updateButtons();
    const sel = getSelected();
    const kind = sel ? sel.type : state.tool;
    const apply = (fn) => {
      if (sel) { pushHistory(); fn(sel); if (sel.type === 'text') measure(sel); redrawPage(state.selected.page); }
      renderSide();
    };
    const parts = [];
    const hint = {
      select: 'Click an object to select it. Drag to move, drag a corner to resize. Double-click text to edit.',
      text: 'Click on a page to add text.',
      rect: 'Drag on a page to draw a rectangle.',
      ellipse: 'Drag on a page to draw an ellipse.',
      line: 'Drag to draw a line.',
      arrow: 'Drag to draw an arrow.',
      highlight: 'Drag over text to highlight it.',
      pen: 'Draw freehand on the page.',
      whiteout: 'Drag over content to cover it with white.',
      image: pendingImage ? 'Click on a page to place the image.' : 'Choose an image to place.',
    }[pendingImage ? 'image' : state.tool];
    if (kind === 'highlight') {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Highlight color'),
        swatches(HL_COLORS, sel ? sel.color : state.hlColor, (c) => { state.hlColor = c; apply((o) => { o.color = c; }); })));
    } else if (kind !== 'whiteout' && kind !== 'image' && kind !== 'select') {
      parts.push(h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Color'),
        swatches(COLORS, sel ? (sel.type === 'text' ? sel.color : sel.stroke || sel.color) : state.color, (c) => {
          state.color = c;
          apply((o) => { if (o.type === 'text' || o.type === 'line' || o.type === 'arrow' || o.type === 'pen') o.color = c; else o.stroke = c; if ((o.type === 'rect' || o.type === 'ellipse') && o.fill) o.fill = c; });
        })));
    }
    if (kind === 'text') {
      parts.push(field('Font', select(FONT_OPTIONS, sel ? sel.font : state.fontKey, (v) => { state.fontKey = v; apply((o) => { o.font = v; }); })));
      parts.push(field('Size (pt)', h('input', { class: 'input', type: 'number', min: 4, max: 200, step: 1, value: sel ? Math.round(sel.size * 10) / 10 : state.size,
        onchange: (e) => { const v = Math.max(4, Math.min(200, e.target.valueAsNumber || 12)); state.size = v; apply((o) => { o.size = v; }); } })));
      if (sel) parts.push(button('Edit text', () => startTextEdit(state.selected.page, sel), { variant: 'secondary', iconName: 'PencilLine' }));
    }
    if (['rect', 'ellipse', 'line', 'arrow', 'pen'].includes(kind)) {
      parts.push(field('Line width', h('input', { class: 'input', type: 'number', min: 0.5, max: 40, step: 0.5, value: sel ? sel.width : state.width,
        onchange: (e) => { const v = Math.max(0.5, Math.min(40, e.target.valueAsNumber || 2)); state.width = v; apply((o) => { o.width = v; }); } })));
    }
    if (kind === 'rect' || kind === 'ellipse') {
      const cur = sel ? !!sel.fill : state.fill;
      parts.push(h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: cur, onchange: (e) => { state.fill = e.target.checked; apply((o) => { o.fill = e.target.checked ? (o.stroke || state.color) : null; }); } }), h('span', {}, 'Filled')));
    }
    if (sel && sel.type === 'image') parts.push(h('p', { class: 'muted small' }, 'Drag a corner to resize (aspect ratio is kept).'));
    const count = objects.reduce((s, a) => s + a.length, 0);
    side.replaceChildren(
      h('div', { class: 'card' },
        h('h3', {}, sel ? `Selected: ${labelOf(sel)}` : (TOOLS.find((t) => t[0] === state.tool) || [])[2] || 'Tool'),
        h('p', { class: 'muted small' }, sel ? 'Change the options below, press Delete to remove.' : hint),
        ...parts),
      h('div', { class: 'card' },
        h('p', { class: 'muted small' }, count ? `${count} edit${count > 1 ? 's' : ''} on ${objects.filter((a) => a.length).length} page(s).` : 'No edits yet.'),
        button('Save PDF', save, { variant: 'primary', iconName: 'Download', class: 'btn btn-primary btn-lg', disabled: !count })));
  }

  const labelOf = (o) => ({ text: 'Text', rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', arrow: 'Arrow', highlight: 'Highlight', pen: 'Drawing', whiteout: 'Whiteout', image: 'Image' }[o.type]);

  function getSelected() {
    if (!state.selected) return null;
    return objects[state.selected.page].find((o) => o.id === state.selected.id) || null;
  }

  function deleteSelected() {
    const s = state.selected;
    if (!s) return;
    pushHistory();
    objects[s.page] = objects[s.page].filter((o) => o.id !== s.id);
    state.selected = null;
    redrawPage(s.page);
    renderSide();
  }

  /* ---------------- geometry ---------------- */
  function measure(o) {
    if (o.type !== 'text') return;
    const lines = o.text.split('\n');
    o.w = Math.max(4, ...lines.map((l) => measureText(l, o.font, o.size)));
    o.h = o.size * (LINE_HEIGHT * (lines.length - 1) + 1.05);
  }

  function bbox(o) {
    switch (o.type) {
      case 'line': case 'arrow': {
        const pad = Math.max(3, o.width);
        return { x: Math.min(o.x1, o.x2) - pad, y: Math.min(o.y1, o.y2) - pad, w: Math.abs(o.x2 - o.x1) + pad * 2, h: Math.abs(o.y2 - o.y1) + pad * 2 };
      }
      case 'pen': {
        const xs = o.points.map((p) => p[0]);
        const ys = o.points.map((p) => p[1]);
        const pad = o.width / 2 + 1;
        const x = Math.min(...xs) - pad;
        const y = Math.min(...ys) - pad;
        return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
      }
      default: return { x: o.x, y: o.y, w: o.w, h: o.h };
    }
  }

  /** Map an object from one box to another (move/resize). */
  function mapObj(o, from, to) {
    const sx = from.w ? to.w / from.w : 1;
    const sy = from.h ? to.h / from.h : 1;
    const mx = (x) => to.x + (x - from.x) * sx;
    const my = (y) => to.y + (y - from.y) * sy;
    switch (o.type) {
      case 'line': case 'arrow': o.x1 = mx(o.x1); o.y1 = my(o.y1); o.x2 = mx(o.x2); o.y2 = my(o.y2); break;
      case 'pen': o.points = o.points.map(([x, y]) => [mx(x), my(y)]); break;
      case 'text': o.x = mx(o.x); o.y = my(o.y); if (Math.abs(sy - 1) > 1e-6) { o.size = Math.max(4, Math.min(300, o.size * sy)); } measure(o); break;
      default: o.x = mx(o.x); o.y = my(o.y); o.w *= sx; o.h *= sy;
    }
  }

  /* ---------------- rendering ---------------- */
  function drawObj(o) {
    const g = svg('g', { class: 'p3-obj', 'data-id': o.id });
    switch (o.type) {
      case 'text': {
        const f = STD_FONTS[o.font] || STD_FONTS.Helvetica;
        const t = svg('text', { x: o.x, y: o.y + o.size * ASCENT, 'font-size': o.size, fill: o.color, 'font-family': f.css, 'font-weight': f.weight || 'normal', 'xml:space': 'preserve', style: 'white-space:pre' });
        o.text.split('\n').forEach((line, i) => {
          const ts = svg('tspan', { x: o.x, dy: i ? o.size * LINE_HEIGHT : 0 });
          ts.textContent = line || ' ';
          t.append(ts);
        });
        g.append(svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: 'transparent' }), t);
        break;
      }
      case 'rect': g.append(svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: o.fill || 'transparent', stroke: o.stroke, 'stroke-width': o.width })); break;
      case 'ellipse': g.append(svg('ellipse', { cx: o.x + o.w / 2, cy: o.y + o.h / 2, rx: o.w / 2, ry: o.h / 2, fill: o.fill || 'transparent', stroke: o.stroke, 'stroke-width': o.width })); break;
      case 'whiteout': g.append(svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: '#ffffff', stroke: state.selected && state.selected.id === o.id ? null : '#d0d0d8', 'stroke-width': 0.5, 'stroke-dasharray': '2 2' })); break;
      case 'highlight': g.append(svg('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: o.color, 'fill-opacity': 0.4, style: 'mix-blend-mode:multiply' })); break;
      case 'line': g.append(svg('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round' }), hitLine(o)); break;
      case 'arrow': {
        const a = arrowGeom(o);
        g.append(svg('line', { x1: o.x1, y1: o.y1, x2: a.bx, y2: a.by, stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round' }),
          svg('path', { d: a.head, fill: o.color }), hitLine(o));
        break;
      }
      case 'pen': g.append(svg('path', { d: penPath(o.points), fill: 'none', stroke: o.color, 'stroke-width': o.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
        svg('path', { d: penPath(o.points), fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(10, o.width + 8) }));
        break;
      case 'image': {
        const im = images.get(o.img);
        g.append(svg('image', { href: im ? im.url : '', x: o.x, y: o.y, width: o.w, height: o.h, preserveAspectRatio: 'none' }));
        break;
      }
      default:
    }
    return g;
  }

  const hitLine = (o) => svg('line', { x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, stroke: 'transparent', 'stroke-width': Math.max(10, o.width + 8) });

  function redrawPage(i) {
    const pg = viewer.pages[i];
    const layer = svg('g', {});
    for (const o of objects[i]) layer.append(drawObj(o));
    const nodes = [layer];
    if (state.selected && state.selected.page === i) {
      const o = getSelected();
      if (o) {
        const b = bbox(o);
        const hs = Math.max(4, pg.W / 90);
        nodes.push(svg('rect', { class: 'p3-sel', x: b.x - 2, y: b.y - 2, width: b.w + 4, height: b.h + 4 }));
        for (const [k, x, y] of [['nw', b.x, b.y], ['ne', b.x + b.w, b.y], ['sw', b.x, b.y + b.h], ['se', b.x + b.w, b.y + b.h]]) {
          nodes.push(svg('rect', { class: 'p3-handle', 'data-h': k, x: x - hs / 2, y: y - hs / 2, width: hs, height: hs, rx: 1 }));
        }
      }
    }
    if (pg.preview) nodes.push(pg.preview);
    pg.svg.replaceChildren(...nodes);
  }
  function redrawAll() { viewer.pages.forEach((pg) => redrawPage(pg.index)); }

  /* ---------------- interaction ---------------- */
  function attachPage(pg) {
    pg.el.dataset.tool = state.tool;
    pg.svg.addEventListener('pointerdown', (e) => onDown(pg, e));
    pg.svg.addEventListener('dblclick', (e) => {
      const p = svgPoint(pg.svg, e);
      const o = hit(pg.index, p);
      if (o && o.type === 'text') startTextEdit(pg.index, o);
    });
  }

  function hit(page, p) {
    const list = objects[page];
    for (let k = list.length - 1; k >= 0; k--) {
      const o = list[k];
      const b = bbox(o);
      const tol = 3;
      if (p.x >= b.x - tol && p.x <= b.x + b.w + tol && p.y >= b.y - tol && p.y <= b.y + b.h + tol) {
        if (o.type === 'line' || o.type === 'arrow') { if (distToSeg(p, o) > Math.max(6, o.width)) continue; }
        return o;
      }
    }
    return null;
  }

  let lastPress = { id: null, t: 0 };
  function onDown(pg, e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    commitText();
    const page = pg.index;
    const p = svgPoint(pg.svg, e);

    if (pendingImage) { placeImage(page, p); return; }

    if (state.tool === 'select') {
      const handle = e.target.closest && e.target.closest('.p3-handle');
      const sel = getSelected();
      if (handle && sel && state.selected.page === page) { startResize(pg, sel, handle.dataset.h, e); return; }
      const o = hit(page, p);
      if (!o) { if (state.selected) { const prev = state.selected.page; state.selected = null; redrawPage(prev); renderSide(); } return; }
      // Double-press on a text box edits it (the DOM is redrawn between presses, so native dblclick is unreliable).
      const now = performance.now();
      if (o.type === 'text' && lastPress.id === o.id && now - lastPress.t < 450) { lastPress = { id: null, t: 0 }; startTextEdit(page, o); return; }
      lastPress = { id: o.id, t: now };
      const prev = state.selected && state.selected.page;
      state.selected = { page, id: o.id };
      if (prev != null && prev !== page) redrawPage(prev);
      redrawPage(page);
      renderSide();
      startMove(pg, o, e);
      return;
    }

    if (state.tool === 'text') {
      pushHistory();
      const o = { id: nid(), type: 'text', x: p.x, y: p.y - state.size * 0.6, text: '', size: state.size, font: state.fontKey, color: state.color };
      measure(o);
      objects[page].push(o);
      state.selected = { page, id: o.id };
      redrawPage(page);
      startTextEdit(page, o, true);
      return;
    }

    // Drawing tools
    const t = state.tool;
    const start = p;
    let o;
    if (t === 'pen') o = { id: nid(), type: 'pen', points: [[p.x, p.y]], color: state.color, width: state.width };
    else if (t === 'line' || t === 'arrow') o = { id: nid(), type: t, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: state.color, width: state.width };
    else if (t === 'highlight') o = { id: nid(), type: 'highlight', x: p.x, y: p.y, w: 0, h: 0, color: state.hlColor };
    else if (t === 'whiteout') o = { id: nid(), type: 'whiteout', x: p.x, y: p.y, w: 0, h: 0 };
    else o = { id: nid(), type: t, x: p.x, y: p.y, w: 0, h: 0, stroke: state.color, fill: state.fill ? state.color : null, width: state.width };
    pushHistory();
    objects[page].push(o);
    const svgEl = pg.svg;
    const move = (ev) => {
      const q = svgPoint(svgEl, ev);
      const cx = Math.max(0, Math.min(pg.W, q.x));
      const cy = Math.max(0, Math.min(pg.H, q.y));
      if (o.type === 'pen') { const last = o.points[o.points.length - 1]; if (Math.hypot(cx - last[0], cy - last[1]) > 0.8) o.points.push([cx, cy]); }
      else if (o.type === 'line' || o.type === 'arrow') { o.x2 = cx; o.y2 = cy; if (ev.shiftKey) snap45(o); }
      else { o.x = Math.min(start.x, cx); o.y = Math.min(start.y, cy); o.w = Math.abs(cx - start.x); o.h = Math.abs(cy - start.y); if (ev.shiftKey && o.type !== 'highlight' && o.type !== 'whiteout') { const s = Math.max(o.w, o.h); o.w = o.h = s; if (cx < start.x) o.x = start.x - s; if (cy < start.y) o.y = start.y - s; } }
      redrawPage(page);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const b = bbox(o);
      const tiny = o.type === 'pen' ? o.points.length < 2 : (o.type === 'line' || o.type === 'arrow') ? Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 3 : (b.w < 3 || b.h < 3);
      if (tiny) { objects[page] = objects[page].filter((x) => x !== o); history.pop(); }
      redrawPage(page);
      renderSide();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function snap45(o) {
    const dx = o.x2 - o.x1;
    const dy = o.y2 - o.y1;
    const len = Math.hypot(dx, dy);
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    o.x2 = o.x1 + Math.cos(a) * len;
    o.y2 = o.y1 + Math.sin(a) * len;
  }

  function startMove(pg, o, e) {
    const from = bbox(o);
    const orig = JSON.stringify(o);
    const p0 = svgPoint(pg.svg, e);
    let moved = false;
    const move = (ev) => {
      const q = svgPoint(pg.svg, ev);
      const dx = q.x - p0.x;
      const dy = q.y - p0.y;
      if (!moved && Math.hypot(dx, dy) < 1.5) return;
      if (!moved) { pushHistory(); moved = true; }
      Object.assign(o, JSON.parse(orig));
      mapObj(o, from, { x: from.x + dx, y: from.y + dy, w: from.w, h: from.h });
      redrawPage(pg.index);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); renderSide(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function startResize(pg, o, corner, e) {
    pushHistory();
    const from = bbox(o);
    const orig = JSON.stringify(o);
    const keepAspect = o.type === 'image' || o.type === 'text';
    const move = (ev) => {
      const q = svgPoint(pg.svg, ev);
      let x0 = from.x; let y0 = from.y; let x1 = from.x + from.w; let y1 = from.y + from.h;
      if (corner.includes('w')) x0 = Math.min(q.x, x1 - 4); else x1 = Math.max(q.x, x0 + 4);
      if (corner.includes('n')) y0 = Math.min(q.y, y1 - 4); else y1 = Math.max(q.y, y0 + 4);
      if (keepAspect || ev.shiftKey) {
        const r = from.w / from.h;
        let w = x1 - x0; let hh = y1 - y0;
        if (w / hh > r) w = hh * r; else hh = w / r;
        if (corner.includes('w')) x0 = x1 - w; else x1 = x0 + w;
        if (corner.includes('n')) y0 = y1 - hh; else y1 = y0 + hh;
      }
      Object.assign(o, JSON.parse(orig));
      mapObj(o, from, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      redrawPage(pg.index);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); renderSide(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  /* ---------------- text editing ---------------- */
  function startTextEdit(page, o, isNew = false) {
    commitText();
    const pg = viewer.pages[page];
    const k = pg.el.clientWidth / pg.W; // px per pt
    const f = STD_FONTS[o.font] || STD_FONTS.Helvetica;
    const ta = h('textarea', { class: 'p3-textedit', 'aria-label': 'Text', spellcheck: 'false',
      style: { left: `${(o.x / pg.W) * 100}%`, top: `${(o.y / pg.H) * 100}%`, fontSize: `${o.size * k}px`, fontFamily: f.css, fontWeight: f.weight || 'normal', color: o.color } });
    ta.value = o.text;
    const fit = () => {
      const lines = ta.value.split('\n');
      const w = Math.max(40, ...lines.map((l) => measureText(l || ' ', o.font, o.size) * k + 12));
      ta.style.width = `${w}px`;
      ta.style.height = `${(lines.length * LINE_HEIGHT + 0.3) * o.size * k}px`;
    };
    ta.addEventListener('input', fit);
    ta.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); commitText(); }
    });
    ta.addEventListener('blur', () => setTimeout(() => { if (editing && editing.ta === ta) commitText(); }, 0));
    ta.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    if (!isNew) pushHistory();
    editing = { page, o, ta, isNew };
    // Hide the object while editing.
    const node = pg.svg.querySelector(`[data-id="${o.id}"]`);
    if (node) node.style.visibility = 'hidden';
    pg.el.append(ta);
    fit();
    setTimeout(() => { ta.focus(); if (!isNew) ta.select(); }, 0);
  }

  function commitText() {
    if (!editing) return;
    const { page, o, ta } = editing;
    editing = null;
    o.text = ta.value.replace(/\s+$/g, '');
    ta.remove();
    if (!o.text.trim()) objects[page] = objects[page].filter((x) => x !== o);
    else measure(o);
    if (state.selected && !objects[page].some((x) => x.id === state.selected.id)) state.selected = null;
    redrawPage(page);
    renderSide();
  }

  /* ---------------- images ---------------- */
  async function loadImageFile(f) {
    try {
      let bytes = new Uint8Array(await f.arrayBuffer());
      let type = f.type === 'image/jpeg' ? 'jpg' : f.type === 'image/png' ? 'png' : null;
      const url = URL.createObjectURL(f);
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Could not read this image.')); im.src = url; });
      if (!type) {
        // Convert WEBP/GIF/SVG to PNG for embedding.
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 600; c.height = img.naturalHeight || 400;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const b = await new Promise((r) => c.toBlob(r, 'image/png'));
        bytes = new Uint8Array(await b.arrayBuffer());
        type = 'png';
      }
      const id = nid();
      images.set(id, { bytes, type, url, w: img.naturalWidth || 600, h: img.naturalHeight || 400 });
      pendingImage = id;
      state.tool = 'select';
      for (const [tid, b] of Object.entries(toolBtns)) b.classList.toggle('active', tid === 'image');
      viewer.pages.forEach((pg) => { pg.el.dataset.tool = 'image'; });
      renderSide();
    } catch (e) {
      status.error(errorMessage(e));
    }
  }

  function placeImage(page, p) {
    const im = images.get(pendingImage);
    const pg = viewer.pages[page];
    const maxW = pg.W * 0.4;
    const scale = Math.min(1, maxW / im.w, (pg.H * 0.4) / im.h);
    const w = Math.max(8, im.w * scale);
    const hh = Math.max(8, im.h * scale);
    pushHistory();
    const o = { id: nid(), type: 'image', img: pendingImage, x: Math.max(0, Math.min(pg.W - w, p.x - w / 2)), y: Math.max(0, Math.min(pg.H - hh, p.y - hh / 2)), w, h: hh };
    objects[page].push(o);
    pendingImage = null;
    setTool('select');
    state.selected = { page, id: o.id };
    redrawPage(page);
    renderSide();
  }

  /* ---------------- keyboard ---------------- */
  const onKey = (e) => {
    if (editing) return;
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected) { e.preventDefault(); deleteSelected(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if (e.key === 'Escape') { pendingImage = null; if (state.selected) { const p = state.selected.page; state.selected = null; redrawPage(p); } renderSide(); }
    else if (state.selected && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      const o = getSelected();
      const d = e.shiftKey ? 10 : 1;
      const b = bbox(o);
      pushHistory();
      mapObj(o, b, { ...b, x: b.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0), y: b.y + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0) });
      redrawPage(state.selected.page);
    }
  };
  document.addEventListener('keydown', onKey);

  /* ---------------- save ---------------- */
  async function save() {
    commitText();
    out.replaceChildren();
    status.busy('Saving PDF…');
    try {
      const lib = await getPdfLib();
      const pdf = await loadPdfLib(bytes);
      const getFont = fontCache(lib, pdf);
      const embedded = new Map();
      const pages = pdf.getPages();
      for (let i = 0; i < pages.length; i++) {
        const list = objects[i];
        if (!list || !list.length) continue;
        const page = pages[i];
        await drawInVisibleFrame(lib, page, async ({ H }) => {
          for (const o of list) await exportObj(lib, pdf, page, H, o, getFont, embedded);
        });
        status.progress((i + 1) / pages.length, 'Saving PDF…');
      }
      const outBytes = await pdf.save();
      status.clear();
      out.replaceChildren(results([{ name: `${baseName(file.name)}-edited.pdf`, blob: pdfBlob(outBytes), note: `${pages.length} pages` }], { title: 'Your edited PDF is ready' }));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
    }
  }

  async function exportObj(lib, pdf, page, H, o, getFont, embedded) {
    const { rgb, BlendMode, LineCapStyle } = lib;
    const Y = (y) => H - y;
    switch (o.type) {
      case 'text':
        await drawTextBlock(lib, pdf, page, getFont, { text: o.text, x: o.x, top: o.y, H, size: o.size, fontKey: o.font, color: o.color });
        break;
      case 'rect':
        page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, borderColor: hexToRgb(rgb, o.stroke), borderWidth: o.width, color: o.fill ? hexToRgb(rgb, o.fill) : undefined });
        break;
      case 'ellipse':
        page.drawEllipse({ x: o.x + o.w / 2, y: Y(o.y + o.h / 2), xScale: o.w / 2, yScale: o.h / 2, borderColor: hexToRgb(rgb, o.stroke), borderWidth: o.width, color: o.fill ? hexToRgb(rgb, o.fill) : undefined });
        break;
      case 'whiteout':
        page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, color: rgb(1, 1, 1) });
        break;
      case 'highlight':
        page.drawRectangle({ x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h, color: hexToRgb(rgb, o.color), opacity: 0.4, blendMode: BlendMode.Multiply });
        break;
      case 'line':
        page.drawLine({ start: { x: o.x1, y: Y(o.y1) }, end: { x: o.x2, y: Y(o.y2) }, thickness: o.width, color: hexToRgb(rgb, o.color), lineCap: LineCapStyle.Round });
        break;
      case 'arrow': {
        const a = arrowGeom(o);
        page.drawLine({ start: { x: o.x1, y: Y(o.y1) }, end: { x: a.bx, y: Y(a.by) }, thickness: o.width, color: hexToRgb(rgb, o.color), lineCap: LineCapStyle.Round });
        page.drawSvgPath(a.head, { x: 0, y: H, color: hexToRgb(rgb, o.color) });
        break;
      }
      case 'pen':
        page.drawSvgPath(penPath(o.points), { x: 0, y: H, borderColor: hexToRgb(rgb, o.color), borderWidth: o.width, borderLineCap: LineCapStyle.Round });
        break;
      case 'image': {
        const im = images.get(o.img);
        if (!im) break;
        if (!embedded.has(o.img)) embedded.set(o.img, im.type === 'jpg' ? await pdf.embedJpg(im.bytes) : await pdf.embedPng(im.bytes));
        page.drawImage(embedded.get(o.img), { x: o.x, y: Y(o.y + o.h), width: o.w, height: o.h });
        break;
      }
      default:
    }
  }

  setTool('select');
  renderSide();

  return () => {
    document.removeEventListener('keydown', onKey);
    viewer.destroy();
    for (const im of images.values()) URL.revokeObjectURL(im.url);
    doc.destroy();
  };
}

/* ---------------- shared geometry helpers ---------------- */
function arrowGeom(o) {
  const dx = o.x2 - o.x1;
  const dy = o.y2 - o.y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(len * 0.6, Math.max(8, o.width * 4));
  const half = head * 0.5;
  const bx = o.x2 - ux * head;
  const by = o.y2 - uy * head;
  const lx = bx - uy * half; const ly = by + ux * half;
  const rx = bx + uy * half; const ry = by - ux * half;
  return { bx: bx + ux * 0.5, by: by + uy * 0.5, head: `M ${o.x2} ${o.y2} L ${lx} ${ly} L ${rx} ${ry} Z` };
}

function penPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]} L ${pts[0][0] + 0.01} ${pts[0][1]}`;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q ${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
  }
  const l = pts[pts.length - 1];
  d += ` L ${l[0].toFixed(2)} ${l[1].toFixed(2)}`;
  return d;
}

function distToSeg(p, o) {
  const dx = o.x2 - o.x1;
  const dy = o.y2 - o.y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - o.x1) * dx + (p.y - o.y1) * dy) / l2));
  return Math.hypot(p.x - (o.x1 + t * dx), p.y - (o.y1 + t * dy));
}

