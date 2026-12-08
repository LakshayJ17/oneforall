// Drawing Board / Whiteboard: pens, shapes, text, images, select/move, undo/redo, zoom/pan, autosave → PNG / SVG / PDF (vector).
import { h, icon, button, results, errorMessage } from '../../ui.js';
import { PX, loadFonts, opsToPdf, measureRuns, ascentOf, stack, fontFaceCss } from './_create-doc.js';
import { imageDataUrl, debounce } from './_create-ui.js';
import { pathD, thin, bounds, allBounds, hit, moved, norm, ellipseD, arrowHead, shapeSvg, toSvg, LINE_H } from './_create-board.mjs';

const TOOLS = [['select', 'MousePointer2', 'Select / move (V)'], ['pen', 'Pencil', 'Pen (P)'], ['marker', 'Highlighter', 'Highlighter (M)'], ['eraser', 'Eraser', 'Eraser (E)'], ['line', 'Minus', 'Line (L)'], ['arrow', 'MoveUpRight', 'Arrow (A)'],
  ['rect', 'Square', 'Rectangle (R)'], ['ellipse', 'Circle', 'Ellipse (O)'], ['text', 'Type', 'Text (T)'], ['hand', 'Hand', 'Pan (H, or hold Space)']];
const KEYS = { v: 'select', p: 'pen', m: 'marker', e: 'eraser', l: 'line', a: 'arrow', r: 'rect', o: 'ellipse', t: 'text', h: 'hand' };
const COLORS = ['#16181d', '#d7263d', '#e07b39', '#f2c14e', '#2f9e63', '#2563eb', '#7a4fc2', '#ffffff'];
const KEY = 'ofa-create-drawing';
const SCREEN_FONT = `${stack('inter')}, 'Helvetica Neue', Helvetica, Arial, sans-serif`;
const hexRgb = (hex) => { let s = String(hex).replace('#', ''); if (s.length === 3) s = [...s].map((c) => c + c).join(''); const n = parseInt(s, 16) || 0; return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 }; };

/** Board → PDF draw operations for the document engine (vector shapes, embedded-font text). */
export function boardOps(shapes, { padding = 24, background = '#ffffff', asc }) {
  const b = allBounds(shapes) || { x: 0, y: 0, w: 200, h: 120 };
  const ox = b.x - padding; const oy = b.y - padding; const W = Math.ceil(b.w + padding * 2); const H = Math.ceil(b.h + padding * 2);
  const ops = [];
  if (background && background !== 'transparent') ops.push({ t: 'rect', x: 0, y: 0, w: W, h: H, radius: 0, fill: hexRgb(background), opacity: 1 });
  for (const s of shapes) {
    if (s.type === 'image') { ops.push({ t: 'img', src: s.src, x: s.x - ox, y: s.y - oy, w: s.w, h: s.h, opacity: 1 }); continue; }
    if (s.type === 'text') {
      String(s.text).split('\n').forEach((line, i) => { let x = s.x - ox; for (const run of measureRuns(['inter'], line, s.size)) { ops.push({ t: 'text', str: run.str, x, y: s.y - oy + s.size * (asc + (LINE_H - 1) / 2) + i * s.size * LINE_H, size: s.size, key: run.key, color: hexRgb(s.color), opacity: 1, w: run.w }); x += run.w; } });
      continue;
    }
    ops.push({ t: 'vector', draw: (page, lib, PH) => {
      const { rgb, LineCapStyle } = lib; const c = hexRgb(s.color); const col = rgb(c.r, c.g, c.b);
      const base = { x: 0, y: PH, scale: PX };
      const stroke = (d, extra = {}) => page.drawSvgPath(d, { ...base, borderColor: col, borderWidth: s.width, borderOpacity: s.opacity || 1, borderLineCap: LineCapStyle.Round, ...extra });
      if (s.type === 'path') {
        stroke(pathD(s.pts, ox, oy));
      } else if (s.type === 'line') stroke(`M${s.x1 - ox} ${s.y1 - oy}L${s.x2 - ox} ${s.y2 - oy}`);
      else if (s.type === 'arrow') {
        const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1); const back = Math.min(Math.hypot(s.x2 - s.x1, s.y2 - s.y1), Math.max(10, s.width * 3.6) * 0.8);
        stroke(`M${s.x1 - ox} ${s.y1 - oy}L${s.x2 - back * Math.cos(a) - ox} ${s.y2 - back * Math.sin(a) - oy}`);
        page.drawSvgPath(`M${arrowHead(s).map((p) => `${p[0] - ox} ${p[1] - oy}`).join('L')}Z`, { ...base, color: col, borderWidth: 0 });
      } else {
        const n = norm(s);
        const d = s.type === 'rect' ? `M${n.x - ox} ${n.y - oy}H${n.x + n.w - ox}V${n.y + n.h - oy}H${n.x - ox}Z` : ellipseD(n, ox, oy);
        if (s.fill) page.drawSvgPath(d, { ...base, color: col, opacity: 0.18, borderWidth: 0 });
        stroke(d);
      }
    } });
  }
  return { ops, w: W, h: H };
}

export async function mount(root) {
  let shapes = [];
  let note = '';
  try { const raw = localStorage.getItem(KEY); if (raw) { const j = JSON.parse(raw); if (Array.isArray(j)) shapes = j; } } catch { /* ignore */ }
  const undo = []; const redo = [];
  const st = { tool: 'pen', color: COLORS[0], width: 3, fill: false, size: 22, z: 1, tx: 0, ty: 0, sel: -1, bg: '#ffffff' };
  const fontsReady = loadFonts(['inter']);
  let asc = 0.97; fontsReady.then(() => { asc = ascentOf('inter'); drawBase(); }, () => {});

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'application'); svg.setAttribute('aria-label', 'Drawing board. Use the toolbar to pick a tool.');
  const world = document.createElementNS(NS, 'g'); const base = document.createElementNS(NS, 'g'); const live = document.createElementNS(NS, 'g');
  world.append(base, live); svg.append(world);
  const stage = h('div', { class: 'cr-canvas-wrap cr-board-stage' }, svg);
  const status = h('span', { class: 'cr-meta' });
  const zoomLbl = h('span', { class: 'cr-zoom' }, '100%');
  const out = h('div', { class: 'cr-out' });
  const err = h('div', { class: 'dz-error', hidden: true });

  const save = debounce(() => {
    try { localStorage.setItem(KEY, JSON.stringify(shapes)); note = ''; } catch {
      try { localStorage.setItem(KEY, JSON.stringify(shapes.filter((s) => s.type !== 'image'))); note = 'Images are too large to autosave; everything else is saved.'; } catch { note = 'Autosave is off (storage is full).'; }
    }
    info();
  }, 500);
  const info = () => { status.textContent = `${shapes.length} object${shapes.length === 1 ? '' : 's'}${note ? ` · ${note}` : ' · saved on this device'}`; };
  const applyView = () => { world.setAttribute('transform', `translate(${st.tx} ${st.ty}) scale(${st.z})`); zoomLbl.textContent = `${Math.round(st.z * 100)}%`; };
  function drawBase() { base.innerHTML = shapes.map((s) => shapeSvg(s, 0, 0, { asc, font: SCREEN_FONT })).join(''); drawLive(); info(); syncBtns(); }
  let draft = null;
  function drawLive() {
    let html = draft ? shapeSvg(draft, 0, 0, { asc, font: SCREEN_FONT }) : '';
    if (st.sel >= 0 && shapes[st.sel]) { const b = bounds(shapes[st.sel]); const m = 4 / st.z; html += `<rect x="${b.x - m}" y="${b.y - m}" width="${b.w + m * 2}" height="${b.h + m * 2}" fill="none" stroke="#2563eb" stroke-width="${1.5 / st.z}" stroke-dasharray="${5 / st.z} ${4 / st.z}"/>`; }
    live.innerHTML = html;
  }
  const commit = (next) => { undo.push(shapes); if (undo.length > 150) undo.shift(); redo.length = 0; shapes = next; drawBase(); save(); };
  const doUndo = () => { if (!undo.length) return; redo.push(shapes); shapes = undo.pop(); st.sel = -1; drawBase(); save(); };
  const doRedo = () => { if (!redo.length) return; undo.push(shapes); shapes = redo.pop(); st.sel = -1; drawBase(); save(); };

  const toWorld = (e) => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left - st.tx) / st.z, (e.clientY - r.top - st.ty) / st.z]; };
  const topHit = (x, y) => { for (let i = shapes.length - 1; i >= 0; i--) if (hit(shapes[i], x, y, 6 / st.z)) return i; return -1; };
  function zoomAt(cx, cy, k) { const z = Math.min(8, Math.max(0.1, st.z * k)); const f = z / st.z; st.tx = cx - (cx - st.tx) * f; st.ty = cy - (cy - st.ty) * f; st.z = z; applyView(); drawLive(); }
  function fit() { const b = allBounds(shapes); const r = svg.getBoundingClientRect(); if (!b || !r.width) { st.z = 1; st.tx = 0; st.ty = 0; } else { st.z = Math.min(2, Math.max(0.1, Math.min((r.width - 60) / Math.max(1, b.w), (r.height - 60) / Math.max(1, b.h)))); st.tx = (r.width - b.w * st.z) / 2 - b.x * st.z; st.ty = (r.height - b.h * st.z) / 2 - b.y * st.z; } applyView(); drawLive(); }

  // ---------- text editing ----------
  let editor = null;
  function editText(x, y, existing = -1) {
    closeEditor(true);
    const cur = existing >= 0 ? shapes[existing] : null;
    const size = cur ? cur.size : st.size; const colr = cur ? cur.color : st.color;
    const ta = h('textarea', { class: 'cr-board-text', rows: 1, 'aria-label': 'Text', style: { left: `${(cur ? cur.x : x) * st.z + st.tx - 3}px`, top: `${(cur ? cur.y : y) * st.z + st.ty - 1}px`, fontSize: `${size * st.z}px`, color: colr === '#ffffff' ? '#111' : colr, resize: 'none', overflow: 'hidden', whiteSpace: 'pre' } }, cur ? cur.text : '');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; ta.style.width = 'auto'; ta.style.width = `${Math.max(60, ta.scrollWidth + 8)}px`; };
    editor = { ta, x: cur ? cur.x : x, y: cur ? cur.y : y, size, color: colr, existing };
    if (cur) { const rest = shapes.slice(); rest[existing] = { ...cur, text: '' }; base.innerHTML = rest.filter((s) => !(s.type === 'text' && !s.text)).map((s) => shapeSvg(s, 0, 0, { asc, font: SCREEN_FONT })).join(''); }
    ta.addEventListener('input', grow);
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeEditor(false); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closeEditor(true); } });
    ta.addEventListener('blur', () => setTimeout(() => closeEditor(true), 0));
    stage.append(ta); grow(); ta.focus();
  }
  function closeEditor(keep) {
    if (!editor) return;
    const ed = editor; editor = null; const hadFocus = document.activeElement === ed.ta; ed.ta.remove(); if (hadFocus) svg.focus({ preventScroll: true });
    const text = ed.ta.value.replace(/\s+$/, '');
    if (!keep) { drawBase(); return; }
    const tw = text ? Math.max(...text.split('\n').map((l) => { try { return measureRuns(['inter'], l, ed.size).reduce((a, r) => a + r.w, 0); } catch { return l.length * ed.size * 0.56; } })) : 0;
    if (ed.existing >= 0) { const next = shapes.slice(); if (text) next[ed.existing] = { ...next[ed.existing], text, tw }; else next.splice(ed.existing, 1); if (text === shapes[ed.existing].text) drawBase(); else commit(next); } else if (text) commit([...shapes, { type: 'text', x: ed.x, y: ed.y, text, size: ed.size, color: ed.color, tw }]); else drawBase();
  }

  // ---------- pointer handling ----------
  const pointers = new Map(); let gesture = null; let spaceDown = false;
  svg.addEventListener('pointerdown', (e) => {
    if (editor) return;
    svg.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.size === 2) { // pinch: cancel any drawing and start zoom/pan
      draft = null; const [a, b] = [...pointers.values()];
      gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; drawLive(); return;
    }
    if (pointers.size > 2) return;
    const [x, y] = toWorld(e);
    const tool = spaceDown || e.button === 1 ? 'hand' : st.tool;
    if (e.button === 2) return;
    e.preventDefault();
    if (tool === 'hand') gesture = { kind: 'pan', x: e.clientX, y: e.clientY };
    else if (tool === 'pen' || tool === 'marker') { draft = { type: 'path', pts: [[x, y]], color: st.color, width: tool === 'marker' ? Math.max(14, st.width * 4) : st.width, opacity: tool === 'marker' ? 0.4 : 1 }; gesture = { kind: 'draw' }; }
    else if (tool === 'line' || tool === 'arrow') { draft = { type: tool, x1: x, y1: y, x2: x, y2: y, color: st.color, width: st.width }; gesture = { kind: 'draw' }; }
    else if (tool === 'rect' || tool === 'ellipse') { draft = { type: tool, x, y, w: 0, h: 0, color: st.color, width: st.width, fill: st.fill }; gesture = { kind: 'draw' }; }
    else if (tool === 'eraser') { gesture = { kind: 'erase', start: shapes, next: shapes }; eraseAt(x, y); }
    else if (tool === 'text') { const i = topHit(x, y); gesture = null; pointers.delete(e.pointerId); if (i >= 0 && shapes[i].type === 'text') editText(0, 0, i); else editText(x, y - st.size * 0.6); }
    else if (tool === 'select') { const i = topHit(x, y); st.sel = i; gesture = i >= 0 ? { kind: 'move', x, y, start: shapes, orig: shapes[i], moved: false } : null; drawLive(); syncBtns(); }
    drawLive();
  });
  function eraseAt(x, y) { const i = (() => { for (let k = gesture.next.length - 1; k >= 0; k--) if (hit(gesture.next[k], x, y, 8 / st.z)) return k; return -1; })(); if (i >= 0) { gesture.next = gesture.next.filter((_, k) => k !== i); shapes = gesture.next; st.sel = -1; drawBase(); } }
  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.kind === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const cx = (a.x + b.x) / 2; const cy = (a.y + b.y) / 2; const r = svg.getBoundingClientRect();
      st.tx += cx - gesture.cx; st.ty += cy - gesture.cy; if (gesture.d > 0) zoomAt(cx - r.left, cy - r.top, d / gesture.d); else applyView();
      gesture.d = d; gesture.cx = cx; gesture.cy = cy; return;
    }
    const [x, y] = toWorld(e);
    if (gesture.kind === 'pan') { st.tx += e.clientX - gesture.x; st.ty += e.clientY - gesture.y; gesture.x = e.clientX; gesture.y = e.clientY; applyView(); }
    else if (gesture.kind === 'draw' && draft) {
      if (draft.type === 'path') { const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const ev of evs.length ? evs : [e]) draft.pts.push(toWorld(ev)); }
      else if (draft.type === 'line' || draft.type === 'arrow') { draft.x2 = x; draft.y2 = y; if (e.shiftKey) { const a = Math.round(Math.atan2(y - draft.y1, x - draft.x1) / (Math.PI / 4)) * (Math.PI / 4); const L = Math.hypot(x - draft.x1, y - draft.y1); draft.x2 = draft.x1 + L * Math.cos(a); draft.y2 = draft.y1 + L * Math.sin(a); } }
      else { draft.w = x - draft.x; draft.h = y - draft.y; if (e.shiftKey) { const m = Math.max(Math.abs(draft.w), Math.abs(draft.h)); draft.w = Math.sign(draft.w || 1) * m; draft.h = Math.sign(draft.h || 1) * m; } }
      drawLive();
    } else if (gesture.kind === 'erase') eraseAt(x, y);
    else if (gesture.kind === 'move') { const dx = x - gesture.x; const dy = y - gesture.y; if (Math.abs(dx) + Math.abs(dy) > 1 / st.z) { gesture.moved = true; const next = gesture.start.slice(); next[st.sel] = moved(gesture.orig, dx, dy); shapes = next; drawBase(); } }
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.kind === 'pinch') { if (pointers.size < 2) gesture = null; return; }
    const g = gesture; gesture = null;
    if (g.kind === 'draw' && draft) {
      const dft = draft; draft = null;
      if (dft.type === 'path') { dft.pts = thin(dft.pts, 1.4 / st.z).map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]); commit([...shapes, dft]); }
      else if (dft.type === 'line' || dft.type === 'arrow') { if (Math.hypot(dft.x2 - dft.x1, dft.y2 - dft.y1) > 3 / st.z) commit([...shapes, dft]); else drawLive(); }
      else if (Math.abs(dft.w) > 3 / st.z && Math.abs(dft.h) > 3 / st.z) commit([...shapes, norm(dft)]); else drawLive();
    } else if (g.kind === 'erase') { if (g.next !== g.start) { const next = g.next; shapes = g.start; commit(next); } }
    else if (g.kind === 'move' && g.moved) { const next = shapes; shapes = g.start; const sel = st.sel; commit(next); st.sel = sel; drawLive(); syncBtns(); }
  };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0022)); }, { passive: false });
  svg.addEventListener('dblclick', (e) => { const [x, y] = toWorld(e); const i = topHit(x, y); if (i >= 0 && shapes[i].type === 'text') editText(0, 0, i); });
  svg.addEventListener('contextmenu', (e) => e.preventDefault());
  const delSel = () => { if (st.sel < 0) return; const next = shapes.filter((_, i) => i !== st.sel); st.sel = -1; commit(next); };
  svg.addEventListener('keydown', (e) => {
    if (e.key === ' ') { spaceDown = true; e.preventDefault(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
    else if (mod && e.key.toLowerCase() === 'd' && st.sel >= 0) { e.preventDefault(); dup(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delSel(); }
    else if (!mod && KEYS[e.key.toLowerCase()]) setTool(KEYS[e.key.toLowerCase()]);
    else if (st.sel >= 0 && e.key.startsWith('Arrow')) { e.preventDefault(); const k = e.shiftKey ? 10 : 1; const dx = e.key === 'ArrowLeft' ? -k : e.key === 'ArrowRight' ? k : 0; const dy = e.key === 'ArrowUp' ? -k : e.key === 'ArrowDown' ? k : 0; const next = shapes.slice(); next[st.sel] = moved(next[st.sel], dx, dy); const sel = st.sel; commit(next); st.sel = sel; drawLive(); }
  });
  svg.addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; });
  const dup = () => { if (st.sel < 0) return; const c = moved(shapes[st.sel], 16, 16); const next = [...shapes, c]; commit(next); st.sel = next.length - 1; drawLive(); syncBtns(); };
  const front = () => { if (st.sel < 0) return; const s = shapes[st.sel]; const next = [...shapes.filter((_, i) => i !== st.sel), s]; commit(next); st.sel = next.length - 1; drawLive(); syncBtns(); };

  // ---------- toolbar ----------
  const toolBtns = {};
  const tb = (name, ic, title, on) => h('button', { type: 'button', class: 'cr-tool', title, 'aria-label': title, onclick: on }, icon(ic, 18));
  function setTool(t) { closeEditor(true); st.tool = t; for (const [k, b] of Object.entries(toolBtns)) { b.classList.toggle('active', k === t); b.setAttribute('aria-pressed', String(k === t)); } stage.style.cursor = t === 'hand' ? 'grab' : t === 'select' ? 'default' : t === 'text' ? 'text' : 'crosshair'; if (t !== 'select') { st.sel = -1; drawLive(); syncBtns(); } }
  for (const [name, ic, title] of TOOLS) toolBtns[name] = tb(name, ic, title, () => setTool(name));
  const undoB = tb('undo', 'Undo2', 'Undo (Ctrl+Z)', doUndo); const redoB = tb('redo', 'Redo2', 'Redo (Ctrl+Shift+Z)', doRedo);
  const delB = tb('del', 'Trash2', 'Delete selected (Del)', delSel); const dupB = tb('dup', 'CopyPlus', 'Duplicate selected (Ctrl+D)', dup); const frontB = tb('front', 'BringToFront', 'Bring selected to front', front);
  function syncBtns() { undoB.disabled = !undo.length; redoB.disabled = !redo.length; const none = st.sel < 0; delB.disabled = none; dupB.disabled = none; frontB.disabled = none; }
  const swatches = h('div', { class: 'cr-swatches' });
  const customCol = h('input', { type: 'color', class: 'input color', value: st.color, 'aria-label': 'Custom colour', oninput: (e) => setColor(e.target.value) });
  function setColor(c) { st.color = c; drawSw(); if (st.sel >= 0 && shapes[st.sel].type !== 'image') { const next = shapes.slice(); next[st.sel] = { ...next[st.sel], color: c }; const sel = st.sel; commit(next); st.sel = sel; drawLive(); syncBtns(); } }
  function drawSw() { swatches.replaceChildren(...COLORS.map((c) => h('button', { type: 'button', class: `cr-swatch${st.color === c ? ' active' : ''}`, style: { background: c }, 'aria-label': `Colour ${c}`, onclick: () => setColor(c) })), customCol); }
  drawSw();
  const widthSel = h('select', { class: 'input', style: { width: 'auto' }, 'aria-label': 'Stroke width', onchange: (e) => { st.width = Number(e.target.value); } }, [[2, 'Thin'], [3, 'Normal'], [6, 'Thick'], [12, 'Bold']].map(([v, l]) => h('option', { value: v, selected: v === st.width }, l)));
  const sizeSel = h('select', { class: 'input', style: { width: 'auto' }, 'aria-label': 'Text size', onchange: (e) => { st.size = Number(e.target.value); } }, [[14, 'Small text'], [22, 'Medium text'], [36, 'Large text'], [60, 'Huge text']].map(([v, l]) => h('option', { value: v, selected: v === st.size }, l)));
  const fillChk = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.fill = e.target.checked; } }), h('span', {}, 'Fill shapes'));
  const imgIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { err.hidden = true; const src = await imageDataUrl(f, { max: 1600 }); const im = new Image(); await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = src; });
      const r = svg.getBoundingClientRect(); const k = Math.min(1, (r.width * 0.6) / st.z / im.naturalWidth, (r.height * 0.6) / st.z / im.naturalHeight); const w = im.naturalWidth * k; const hh = im.naturalHeight * k;
      const next = [...shapes, { type: 'image', x: (r.width / 2 - st.tx) / st.z - w / 2, y: (r.height / 2 - st.ty) / st.z - hh / 2, w, h: hh, src }]; commit(next); setTool('select'); st.sel = next.length - 1; drawLive(); syncBtns();
    } catch (ex) { err.textContent = errorMessage(ex); err.hidden = false; }
  } });
  const bgChk = h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { st.bg = e.target.checked ? 'transparent' : '#ffffff'; } }), h('span', {}, 'Transparent background'));

  // ---------- export ----------
  async function doExport(kind) {
    closeEditor(true); err.hidden = true;
    try {
      if (!shapes.length) throw new Error('The board is empty — draw something first.');
      await fontsReady;
      let item;
      if (kind === 'pdf') {
        const pg = boardOps(shapes, { background: st.bg, asc });
        item = { name: 'drawing.pdf', blob: new Blob([await opsToPdf([pg], { title: 'Drawing' })], { type: 'application/pdf' }), note: 'vector' };
      } else {
        // embed the font files the text uses, so the SVG (and the PNG made from it) look the same anywhere
        const keys = shapes.filter((x) => x.type === 'text').flatMap((x) => String(x.text).split('\n').flatMap((l) => measureRuns(['inter'], l, x.size).map((r) => r.key)));
        const { svg: markup, w, h: hh } = toSvg(shapes, { background: st.bg, asc, font: SCREEN_FONT, css: fontFaceCss(keys) });
        if (kind === 'svg') item = { name: 'drawing.svg', blob: new Blob([markup], { type: 'image/svg+xml' }), note: 'vector' };
        else {
          const scale = Math.min(3, Math.max(1, Math.sqrt(36e6 / (w * hh))));
          const img = new Image(); const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
          try { await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('The drawing could not be rendered.')); img.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
          const c = document.createElement('canvas'); c.width = Math.round(w * Math.min(2, scale)); c.height = Math.round(hh * Math.min(2, scale)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          item = { name: 'drawing.png', blob: await new Promise((r) => c.toBlob(r, 'image/png')), note: `${c.width} × ${c.height} px` };
        }
      }
      out.replaceChildren(results([item])); out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { err.textContent = errorMessage(e); err.hidden = false; }
  }

  const group = (...k) => h('div', { class: 'cr-board-group' }, ...k);
  root.append(h('div', { class: 'cr-board' },
    h('div', { class: 'cr-board-bar', role: 'toolbar', 'aria-label': 'Drawing tools' }, group(...Object.values(toolBtns)), group(undoB, redoB), group(delB, dupB, frontB),
      group(tb('zo', 'ZoomOut', 'Zoom out', () => { const r = svg.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1 / 1.25); }), zoomLbl, tb('zi', 'ZoomIn', 'Zoom in', () => { const r = svg.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1.25); }), tb('fit', 'Maximize', 'Fit drawing to view', fit))),
    h('div', { class: 'cr-board-bar' }, swatches, widthSel, sizeSel, fillChk, button('Add image', () => imgIn.click(), { variant: 'secondary', iconName: 'ImagePlus' }), imgIn,
      button('Clear board', () => { if (shapes.length && confirm('Remove everything from the board?')) { st.sel = -1; commit([]); } }, { variant: 'ghost', iconName: 'Trash2' })),
    stage,
    h('div', { class: 'cr-row' }, status, h('span', { class: 'grow' }), bgChk),
    h('div', { class: 'cr-export-btns' }, button('Download PNG', () => doExport('png'), { iconName: 'Image' }), button('SVG', () => doExport('svg'), { variant: 'secondary', iconName: 'FileCode' }), button('PDF', () => doExport('pdf'), { variant: 'secondary', iconName: 'FileDown' })),
    err, out,
    h('p', { class: 'field-hint' }, 'Pinch or Ctrl + scroll to zoom. Drag with two fingers, the hand tool, or hold Space to move around. Hold Shift for straight lines and squares. Double-click text to edit it.')));
  setTool('pen'); applyView(); drawBase();
  return () => { closeEditor(false); };
}
