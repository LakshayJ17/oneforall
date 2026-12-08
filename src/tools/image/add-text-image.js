import { h, field, select, slider, button, checkbox, colorInput, makeCanvas, icon } from '../../ui.js';
import { encode, outName, availableFormats, formatOf } from './_image-lib.js';
import { shell, fileToCanvas, previewCanvas, pointerPos, group, tbtn, pixelateCanvas, cropCanvas } from './_image2-common.js';

const TOOLS = [
  ['select', 'Select', 'MousePointer2'], ['text', 'Text', 'Type'], ['arrow', 'Arrow', 'MoveUpRight'], ['line', 'Line', 'Minus'],
  ['rect', 'Box', 'Square'], ['ellipse', 'Circle', 'Circle'], ['pen', 'Draw', 'Pencil'], ['highlight', 'Highlight', 'Highlighter'], ['blur', 'Blur', 'Grid2x2'],
];
const FONT_STACK = "'Helvetica Neue', Helvetica, Arial, sans-serif";

export async function mount(root) {
  const formats = await availableFormats(['png', 'jpg', 'webp']);
  const { cleanup } = shell(root, {
    label: 'Choose an image to annotate',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

async function editor(file, api, formats) {
  const src = await fileToCanvas(file, 40e6);
  const W = src.width, H = src.height;
  const base = previewCanvas(src, 1300);
  const k = base.scale;
  const unit = Math.max(W, H) / 1000; // default sizes scale with the image
  const fmt0 = formatOf(file);
  const st = {
    tool: 'arrow', color: '#ef4444', width: Math.max(2, Math.round(4 * unit)), size: Math.max(12, Math.round(36 * unit)),
    text: 'Your text', fill: false, textBg: false, bold: true,
    format: formats.some(([f]) => f === fmt0) ? fmt0 : 'png',
  };
  let objs = [];
  let sel = -1;
  const undo = [], redo = [];
  const snapshot = () => { undo.push(JSON.stringify(objs)); if (undo.length > 100) undo.shift(); redo.length = 0; syncUndo(); };

  const view = makeCanvas(base.width, base.height);
  const stage = h('div', { class: 'i2-stage' }, h('div', { class: 'i2-canvaswrap' }, view));
  const measure = makeCanvas(1, 1).getContext('2d');

  function textBox(o) {
    measure.font = `${o.bold ? '700' : '400'} ${o.size}px ${FONT_STACK}`;
    const lines = String(o.text).split('\n');
    const w = Math.max(...lines.map((l) => measure.measureText(l).width), o.size * 0.3);
    const pad = o.bg ? o.size * 0.3 : 0;
    return { x: o.x - pad, y: o.y - pad, w: w + pad * 2, h: lines.length * o.size * 1.2 + pad * 2 };
  }

  function bbox(o) {
    if (o.type === 'text') return textBox(o);
    if (o.pts) {
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const [x, y] of o.pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
      const p = o.width / 2;
      return { x: x1 - p, y: y1 - p, w: x2 - x1 + o.width, h: y2 - y1 + o.width };
    }
    return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
  }

  /** Draw one object onto ctx whose coordinate system is image pixels (already scaled). */
  function drawObj(ctx, o, target, s) {
    ctx.save();
    ctx.strokeStyle = o.color; ctx.fillStyle = o.color;
    ctx.lineWidth = o.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    switch (o.type) {
      case 'text': {
        ctx.font = `${o.bold ? '700' : '400'} ${o.size}px ${FONT_STACK}`;
        ctx.textBaseline = 'top';
        const b = textBox(o);
        if (o.bg) { ctx.fillStyle = o.bgColor || '#ffffff'; roundRect(ctx, b.x, b.y, b.w, b.h, o.size * 0.2); ctx.fill(); }
        ctx.fillStyle = o.color;
        String(o.text).split('\n').forEach((l, i) => ctx.fillText(l, o.x, o.y + i * o.size * 1.2));
        break;
      }
      case 'line': case 'arrow': {
        ctx.beginPath(); ctx.moveTo(o.x1, o.y1);
        const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
        const head = Math.max(o.width * 3.5, 10);
        const len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
        const endX = o.type === 'arrow' && len > head ? o.x2 - Math.cos(ang) * head * 0.6 : o.x2;
        const endY = o.type === 'arrow' && len > head ? o.y2 - Math.sin(ang) * head * 0.6 : o.y2;
        ctx.lineTo(endX, endY); ctx.stroke();
        if (o.type === 'arrow') {
          ctx.beginPath();
          ctx.moveTo(o.x2, o.y2);
          ctx.lineTo(o.x2 - head * Math.cos(ang - 0.45), o.y2 - head * Math.sin(ang - 0.45));
          ctx.lineTo(o.x2 - head * Math.cos(ang + 0.45), o.y2 - head * Math.sin(ang + 0.45));
          ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'rect': case 'ellipse': {
        const b = bbox(o);
        ctx.beginPath();
        if (o.type === 'rect') ctx.rect(b.x, b.y, b.w, b.h);
        else ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
        if (o.fill) ctx.fill(); else ctx.stroke();
        break;
      }
      case 'pen': case 'highlight': {
        if (o.type === 'highlight') { ctx.globalAlpha = 0.38; ctx.globalCompositeOperation = 'multiply'; ctx.lineCap = 'square'; }
        ctx.beginPath();
        o.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        if (o.pts.length === 1) ctx.lineTo(o.pts[0][0] + 0.01, o.pts[0][1]);
        ctx.stroke();
        break;
      }
      case 'blur': {
        const b = bbox(o);
        // Work in target pixels (s = image→target scale).
        const x = Math.max(0, Math.floor(b.x * s)), y = Math.max(0, Math.floor(b.y * s));
        const w = Math.min(target.width - x, Math.ceil(b.w * s)), hh = Math.min(target.height - y, Math.ceil(b.h * s));
        if (w > 1 && hh > 1) {
          const block = Math.max(3, Math.min(w, hh) / 8, 10 * unit * s);
          const pix = pixelateCanvas(cropCanvas(target, x, y, w, hh), block);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(pix, x, y);
        }
        break;
      }
      default:
    }
    ctx.restore();
  }

  function paint(target, s, srcImg, withSel) {
    const ctx = target.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(srcImg, 0, 0, target.width, target.height);
    for (const o of objs) { ctx.setTransform(s, 0, 0, s, 0, 0); drawObj(ctx, o, target, s); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (withSel && objs[sel]) {
      const b = bbox(objs[sel]);
      ctx.save();
      ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = '#3b82f6';
      ctx.strokeRect(b.x * s - 5, b.y * s - 5, b.w * s + 10, b.h * s + 10);
      ctx.restore();
    }
  }
  const render = () => paint(view, k, base, true);

  function hit(x, y) {
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i];
      const b = bbox(o);
      const tol = 8 / k;
      if (x < b.x - tol || x > b.x + b.w + tol || y < b.y - tol || y > b.y + b.h + tol) continue;
      if (o.type === 'line' || o.type === 'arrow') { if (distSeg(x, y, o.x1, o.y1, o.x2, o.y2) <= o.width / 2 + tol) return i; continue; }
      if ((o.type === 'rect' || o.type === 'ellipse') && !o.fill) {
        const inner = { x: b.x + o.width + tol, y: b.y + o.width + tol, w: b.w - 2 * (o.width + tol), h: b.h - 2 * (o.width + tol) };
        if (inner.w > 0 && inner.h > 0 && x > inner.x && x < inner.x + inner.w && y > inner.y && y < inner.y + inner.h) continue;
      }
      if (o.pts) { if (o.pts.some(([px, py], j) => j && distSeg(x, y, o.pts[j - 1][0], o.pts[j - 1][1], px, py) <= o.width / 2 + tol) || (o.pts.length === 1 && Math.hypot(x - o.pts[0][0], y - o.pts[0][1]) <= o.width)) return i; continue; }
      return i;
    }
    return -1;
  }

  let action = null;
  view.addEventListener('pointerdown', (e) => {
    const [px, py] = pointerPos(view, e);
    const x = px / k, y = py / k;
    view.setPointerCapture(e.pointerId);
    if (st.tool === 'select') {
      sel = hit(x, y);
      syncProps();
      if (sel >= 0) { snapshot(); action = { kind: 'move', lx: x, ly: y, moved: false }; }
      render();
      return;
    }
    snapshot();
    let o;
    if (st.tool === 'text') {
      o = { type: 'text', x, y: y - st.size / 2, text: st.text || 'Text', size: st.size, color: st.color, bold: st.bold, bg: st.textBg, bgColor: '#ffffff' };
      objs.push(o); sel = objs.length - 1;
      setTool('select');
      render(); syncProps();
      action = { kind: 'text' }; // focus the text box once the click finishes (see end())
      return;
    }
    if (st.tool === 'pen' || st.tool === 'highlight') o = { type: st.tool, pts: [[x, y]], color: st.tool === 'highlight' && st.color === '#ef4444' ? '#facc15' : st.color, width: st.tool === 'highlight' ? st.width * 4 : st.width };
    else o = { type: st.tool, x1: x, y1: y, x2: x, y2: y, color: st.color, width: st.width, fill: st.fill };
    objs.push(o); sel = objs.length - 1;
    action = { kind: 'draw', o };
    render();
  });
  view.addEventListener('pointermove', (e) => {
    if (!action || action.kind === 'text') return;
    const [px, py] = pointerPos(view, e);
    const x = px / k, y = py / k;
    if (action.kind === 'move') {
      const o = objs[sel];
      const dx = x - action.lx, dy = y - action.ly;
      action.lx = x; action.ly = y; action.moved = true;
      if (o.type === 'text') { o.x += dx; o.y += dy; }
      else if (o.pts) o.pts = o.pts.map(([a, b]) => [a + dx, b + dy]);
      else { o.x1 += dx; o.x2 += dx; o.y1 += dy; o.y2 += dy; }
    } else {
      const o = action.o;
      if (o.pts) o.pts.push([x, y]);
      else {
        o.x2 = x; o.y2 = y;
        if (e.shiftKey && (o.type === 'rect' || o.type === 'ellipse')) { const d = Math.max(Math.abs(x - o.x1), Math.abs(y - o.y1)); o.x2 = o.x1 + Math.sign(x - o.x1 || 1) * d; o.y2 = o.y1 + Math.sign(y - o.y1 || 1) * d; }
      }
    }
    render();
  });
  const end = () => {
    if (!action) return;
    if (action.kind === 'text') { action = null; syncUndo(); textEl.focus(); textEl.select(); return; }
    if (action.kind === 'move' && !action.moved) undo.pop();
    if (action.kind === 'draw') {
      const o = action.o;
      const b = bbox(o);
      if (!o.pts && b.w < 3 / k && b.h < 3 / k) { objs.pop(); sel = -1; undo.pop(); }
    }
    action = null;
    syncUndo(); syncProps(); render();
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);

  const onKey = (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel >= 0) { e.preventDefault(); del(); }
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
  };
  document.addEventListener('keydown', onKey);
  api.onCleanup(() => document.removeEventListener('keydown', onKey));

  function del() { if (sel < 0) return; snapshot(); objs.splice(sel, 1); sel = -1; syncProps(); render(); }
  function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(objs)); objs = JSON.parse(undo.pop()); sel = -1; syncUndo(); syncProps(); render(); }
  function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(objs)); objs = JSON.parse(redo.pop()); sel = -1; syncUndo(); syncProps(); render(); }

  // ---- Toolbar + properties ----
  const toolBtns = TOOLS.map(([id, label, ic]) => tbtn(label, icon(ic, 16), () => setTool(id), { 'data-tool': id }));
  function setTool(id) {
    st.tool = id;
    toolBtns.forEach((b) => b.classList.toggle('active', b.dataset.tool === id));
    view.classList.toggle('i2-cross', id !== 'select');
  }
  setTool(st.tool);
  const undoBtn = tbtn('Undo', icon('Undo2', 16), doUndo);
  const redoBtn = tbtn('Redo', icon('Redo2', 16), doRedo);
  const delBtn = tbtn('Delete', icon('Trash2', 16), del);
  function syncUndo() { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; }
  syncUndo();

  const apply = (fn) => { if (objs[sel]) { snapshot(); fn(objs[sel]); render(); } };
  const colorEl = colorInput(st.color, (v) => { st.color = v; if (objs[sel]) { objs[sel].color = v; render(); } });
  colorEl.addEventListener('change', () => { /* commit for undo */ });
  const swatches = h('div', { class: 'i2-row' }, ['#ef4444', '#f59e0b', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#111111', '#ffffff'].map((c) =>
    h('button', { type: 'button', title: c, style: { width: '24px', height: '24px', borderRadius: '6px', border: '1px solid var(--border-strong)', background: c, cursor: 'pointer' },
      onclick: () => { st.color = c; colorEl.value = c; apply((o) => { o.color = c; }); } })));
  const widthSl = slider(st.width, { min: 1, max: Math.max(30, Math.round(40 * unit)), onChange: (v) => { st.width = v; if (objs[sel] && objs[sel].type !== 'text') { objs[sel].width = objs[sel].type === 'highlight' ? v * 4 : v; render(); } }, format: (v) => `${v}px` });
  const sizeSl = slider(st.size, { min: 8, max: Math.max(120, Math.round(200 * unit)), onChange: (v) => { st.size = v; if (objs[sel] && objs[sel].type === 'text') { objs[sel].size = v; render(); } }, format: (v) => `${v}px` });
  const textEl = h('textarea', { class: 'textarea prose', rows: 2, style: { minHeight: '60px' }, value: st.text, 'aria-label': 'Text',
    oninput: (e) => { st.text = e.target.value; if (objs[sel] && objs[sel].type === 'text') { objs[sel].text = e.target.value; render(); } } });
  const fillCb = checkbox('Filled shape', st.fill, (v) => { st.fill = v; apply((o) => { if ('fill' in o) o.fill = v; }); });
  const bgCb = checkbox('Text background', st.textBg, (v) => { st.textBg = v; apply((o) => { if (o.type === 'text') o.bg = v; }); });
  const boldCb = checkbox('Bold', st.bold, (v) => { st.bold = v; apply((o) => { if (o.type === 'text') o.bold = v; }); });
  const selInfo = h('span', { class: 'i2-hint' });
  function syncProps() {
    const o = objs[sel];
    delBtn.disabled = !o;
    selInfo.textContent = o ? `Selected: ${o.type}` : 'Nothing selected. Use Select to move or edit items.';
    if (!o) return;
    colorEl.value = /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : colorEl.value;
    if (o.type === 'text') { textEl.value = o.text; sizeSl.querySelector('input').value = o.size; sizeSl.querySelector('output').textContent = `${o.size}px`; }
  }
  syncProps();

  api.layout(h('div', {},
    h('div', { class: 'i2-toolbar' }, toolBtns, h('span', { style: { flex: 1 } }), undoBtn, redoBtn, delBtn),
    stage,
    h('p', { class: 'i2-hint', style: { marginTop: '8px' } }, 'Shortcuts: Delete removes the selected item, Ctrl/⌘+Z undoes, Shift draws perfect squares and circles.')),
  [
    h('div', { class: 'panel stack' },
      selInfo,
      group('Color', h('div', { class: 'i2-row' }, colorEl, swatches)),
      field('Line width', widthSl),
      fillCb,
      h('hr', { class: 'sep' }),
      field('Text', textEl, 'Pick the Text tool and click on the image to place it.'),
      field('Text size', sizeSl),
      h('div', { class: 'i2-row' }, boldCb, bgCb)),
    h('div', { class: 'panel stack' },
      field('Format', select(formats, st.format, (v) => { st.format = v; })),
      button('Download image', () => api.run(async () => {
        const c = makeCanvas(W, H);
        paint(c, 1, src, false);
        const blob = await encode(c, st.format, 0.93);
        return [{ name: outName(file, st.format, '-annotated'), blob, note: `${W}×${H} · ${objs.length} item${objs.length === 1 ? '' : 's'}` }];
      }, 'Rendering full resolution...'), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  render();
}

function distSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundRect(ctx, x, y, w, hh, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, hh, r);
  else ctx.rect(x, y, w, hh);
}
