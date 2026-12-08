import { h, field, slider, select, button, segmented, colorInput, icon, dropzone, makeCanvas } from '../../ui.js';
import { IMAGE_ACCEPT } from './_image-lib.js';
import { shell, group, tbtn, pointerPos } from './_image2-common.js';
import { loadAll, rrect, drawCover, encodeOut, extOf, formatControls, rafThrottle, drag, scaleCanvas } from './_image3-common.js';

const ASPECTS = [['1:1', 'Square 1:1', 1], ['4:5', 'Portrait 4:5', 4 / 5], ['3:4', 'Portrait 3:4', 3 / 4], ['2:3', 'Portrait 2:3', 2 / 3], ['9:16', 'Story 9:16', 9 / 16], ['4:3', 'Landscape 4:3', 4 / 3], ['3:2', 'Landscape 3:2', 3 / 2], ['16:9', 'Wide 16:9', 16 / 9], ['A4', 'A4 portrait', 210 / 297], ['A4L', 'A4 landscape', 297 / 210]];

/** Balanced ways to spread n items over r rows, e.g. (5, 2) → [[2,3],[3,2]]. */
function spreads(n, r) {
  const base = Math.floor(n / r), extra = n - base * r;
  if (!extra) return [Array(r).fill(base)];
  const out = [];
  // Put the larger rows first, last, or (for 3+ rows) in the middle.
  const first = Array(r).fill(base).map((v, i) => v + (i < extra ? 1 : 0));
  out.push(first, first.slice().reverse());
  if (r >= 3 && extra === 1) { const mid = Array(r).fill(base); mid[Math.floor(r / 2)]++; out.push(mid); }
  return out;
}
const rowsToCells = (counts) => counts.flatMap((c, r) => Array.from({ length: c }, (_, i) => ({ x: i / c, y: r / counts.length, w: 1 / c, h: 1 / counts.length })));
const flip = (cells) => cells.map((c) => ({ x: c.y, y: c.x, w: c.h, h: c.w }));

/** Layout templates for n photos: [{ id, cells: [{x,y,w,h}] }] in a unit square. */
export function templatesFor(n) {
  const out = [], seen = new Set();
  const add = (id, cells) => { const key = cells.map((c) => [c.x, c.y, c.w, c.h].map((v) => v.toFixed(3)).join(',')).join('|'); if (cells.length === n && !seen.has(key)) { seen.add(key); out.push({ id, cells }); } };
  if (n === 1) { add('full', [{ x: 0, y: 0, w: 1, h: 1 }]); return out; }
  const maxRows = Math.min(n, n > 12 ? 6 : 4);
  const want = Math.round(Math.sqrt(n));
  const order = Array.from({ length: maxRows }, (_, i) => i + 1).sort((a, b) => Math.abs(a - want) - Math.abs(b - want));
  for (const r of order) {
    if (n / r > 6) continue;
    for (const counts of spreads(n, r)) { add(`rows-${counts.join('')}`, rowsToCells(counts)); add(`cols-${counts.join('')}`, flip(rowsToCells(counts))); }
  }
  if (n >= 3 && n <= 7) {
    const rest = n - 1;
    // One large photo with the others stacked beside or below it.
    add('hero-left', [{ x: 0, y: 0, w: 0.62, h: 1 }, ...Array.from({ length: rest }, (_, i) => ({ x: 0.62, y: i / rest, w: 0.38, h: 1 / rest }))]);
    add('hero-right', [...Array.from({ length: rest }, (_, i) => ({ x: 0, y: i / rest, w: 0.38, h: 1 / rest })), { x: 0.38, y: 0, w: 0.62, h: 1 }]);
    add('hero-top', [{ x: 0, y: 0, w: 1, h: 0.62 }, ...Array.from({ length: rest }, (_, i) => ({ x: i / rest, y: 0.62, w: 1 / rest, h: 0.38 }))]);
    add('hero-bottom', [...Array.from({ length: rest }, (_, i) => ({ x: i / rest, y: 0, w: 1 / rest, h: 0.38 })), { x: 0, y: 0.38, w: 1, h: 0.62 }]);
  }
  return out.slice(0, 14);
}

/** Pixel rectangle of a unit cell with a uniform gap `s` between cells and around the edge. */
export const cellRect = (c, W, H, s) => ({ x: c.x * (W - s) + s, y: c.y * (H - s) + s, w: c.w * (W - s) - s, h: c.h * (H - s) - s });

function seeded(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
/** Scattered "photos on a table" arrangement. */
export function scatter(n, seed = 1) {
  const rnd = seeded(seed * 7919 + n);
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
    return { cx: (c + 0.5 + (cols - inRow) / 2) / cols + (rnd() - 0.5) * 0.08, cy: (r + 0.5) / rows + (rnd() - 0.5) * 0.08, size: Math.min(0.62, 1.15 / Math.max(cols, rows)), rot: (rnd() - 0.5) * 22 };
  });
}

/**
 * Draw the collage. st: { mode: 'grid'|'free', cells, photos: [{canvas, fx, fy, zoom}], order: [photo index per cell], free: [{cx,cy,size,rot}],
 *   spacing 0..10 (% of the shorter side), radius 0..50, bg: colour or null, border: 0..10 (free mode frame, % of photo size), shadow: bool }
 */
export function drawCollage(st, W, H, { highlight = -1, select = -1 } = {}) {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  if (st.bg) { ctx.fillStyle = st.bg; ctx.fillRect(0, 0, W, H); }
  const short = Math.min(W, H);
  const rad = (st.radius / 400) * short;
  if (st.mode === 'grid') {
    const s = (st.spacing / 100) * short;
    st.cells.forEach((cell, i) => {
      const p = st.photos[st.order[i]];
      const r = cellRect(cell, W, H, s);
      if (!p || r.w < 1 || r.h < 1) return;
      ctx.save();
      rrect(ctx, r.x, r.y, r.w, r.h, Math.min(rad, r.w / 2, r.h / 2));
      ctx.clip();
      drawCover(ctx, p.canvas, r.x, r.y, r.w, r.h, p);
      ctx.restore();
      if (i === highlight || i === select) {
        ctx.save();
        ctx.lineWidth = Math.max(2, short * 0.006); ctx.strokeStyle = i === highlight ? '#22c55e' : '#3b82f6';
        if (i === highlight) ctx.setLineDash([short * 0.02, short * 0.012]);
        rrect(ctx, r.x + ctx.lineWidth / 2, r.y + ctx.lineWidth / 2, r.w - ctx.lineWidth, r.h - ctx.lineWidth, Math.min(rad, r.w / 2, r.h / 2));
        ctx.stroke();
        ctx.restore();
      }
    });
  } else {
    st.zorder.forEach((pi) => {
      const p = st.photos[pi], f = st.free[pi];
      if (!p || !f) return;
      const ar = p.canvas.width / p.canvas.height;
      const pw = f.size * short * (ar >= 1 ? 1 : ar), ph = f.size * short * (ar >= 1 ? 1 / ar : 1);
      const b = (st.border / 100) * Math.max(pw, ph);
      ctx.save();
      ctx.translate(f.cx * W, f.cy * H);
      ctx.rotate((f.rot * Math.PI) / 180);
      if (st.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = short * 0.02; ctx.shadowOffsetY = short * 0.006; }
      const fr = Math.min(rad, pw / 2, ph / 2);
      if (b > 0 || st.shadow) { ctx.fillStyle = b > 0 ? st.frameColor : '#000'; rrect(ctx, -pw / 2 - b, -ph / 2 - b, pw + 2 * b, ph + 2 * b, fr + b); ctx.fill(); }
      ctx.shadowColor = 'transparent';
      ctx.save();
      rrect(ctx, -pw / 2, -ph / 2, pw, ph, fr);
      ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(p.canvas, -pw / 2, -ph / 2, pw, ph);
      ctx.restore();
      if (pi === select) { ctx.lineWidth = Math.max(2, short * 0.005); ctx.strokeStyle = '#3b82f6'; rrect(ctx, -pw / 2 - b, -ph / 2 - b, pw + 2 * b, ph + 2 * b, fr + b); ctx.stroke(); }
      ctx.restore();
    });
  }
  return c;
}

export async function mount(root) {
  const { cleanup } = shell(root, {
    multiple: true,
    label: 'Choose photos',
    hint: 'Pick two or more. Choose a layout, drag photos to rearrange them, and download a high-resolution collage.',
    onFiles: (files, api) => editor(files, api),
  });
  return cleanup;
}

async function editor(files, api) {
  const st = { mode: 'grid', photos: [], order: [], cells: [], free: [], zorder: [], template: 0, aspect: '1:1', spacing: 2, radius: 0, bgMode: 'color', bgColor: '#ffffff', bg: '#ffffff', border: 4, frameColor: '#ffffff', shadow: true, seed: 1, width: 2160, format: 'jpg', quality: 0.92 };
  let sel = -1, hover = -1, templates = [];
  const ratio = () => ASPECTS.find((a) => a[0] === st.aspect)[2];
  const PREV = 900;
  const prevSize = () => { const r = ratio(); return r >= 1 ? [PREV, Math.round(PREV / r)] : [Math.round(PREV * r), PREV]; };
  // Previews use small copies so dragging stays smooth; export uses the full-resolution canvases.
  const mini = (c) => { const s = Math.min(1, 1000 / Math.max(c.width, c.height)); return s < 1 ? scaleCanvas(c, c.width * s, c.height * s) : c; };

  async function addFiles(list) {
    const room = 30 - st.photos.length;
    if (room <= 0) { api.status.error('A collage can hold up to 30 photos.'); return; }
    const budget = Math.max(3e6, Math.min(24e6, 160e6 / (st.photos.length + Math.min(room, list.length))));
    const got = await loadAll(list.slice(0, room), { maxPixels: budget });
    for (const g of got) st.photos.push({ canvas: g.canvas, small: mini(g.canvas), fx: 0.5, fy: 0.5, zoom: 1, name: g.file.name });
    if (got.failed.length) api.status.error(`Skipped (could not be read): ${got.failed.join(', ')}`);
    relayout(true);
  }

  function relayout(resetTemplate) {
    const n = st.photos.length;
    templates = templatesFor(n);
    if (resetTemplate || st.template >= templates.length) st.template = 0;
    st.cells = templates[st.template].cells;
    const kept = [...new Set(st.order)].filter((v) => v < n);
    st.order = [...kept, ...Array.from({ length: n }, (_, i) => i).filter((i) => !kept.includes(i))];
    st.free = scatter(n, st.seed);
    st.zorder = Array.from({ length: n }, (_, i) => i);
    sel = -1;
    buildTemplates();
    syncSel();
    render();
  }

  const view = h('div', { class: 'i2-stage i3-collage-stage' });
  let canvas = null;
  const previewState = () => ({ ...st, bg: st.bgMode === 'color' ? st.bgColor : null, photos: st.photos.map((p) => ({ ...p, canvas: p.small })) });
  const render = rafThrottle(() => {
    const [w, hh] = prevSize();
    canvas = drawCollage(previewState(), w, hh, { highlight: hover, select: sel });
    canvas.classList.add('i2-grab');
    view.replaceChildren(canvas);
    info.textContent = `${st.photos.length} photos · exports at ${st.width} × ${Math.round(st.width / ratio())} px`;
  });

  // Hit testing in preview pixel space.
  const hitCell = (x, y, w, hh) => { const s = (st.spacing / 100) * Math.min(w, hh); return st.cells.findIndex((c) => { const r = cellRect(c, w, hh, s); return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }); };
  const hitFree = (x, y, w, hh) => {
    const short = Math.min(w, hh);
    for (let k = st.zorder.length - 1; k >= 0; k--) {
      const pi = st.zorder[k], p = st.photos[pi], f = st.free[pi];
      const ar = p.canvas.width / p.canvas.height;
      const pw = f.size * short * (ar >= 1 ? 1 : ar), ph = f.size * short * (ar >= 1 ? 1 / ar : 1);
      const a = (-f.rot * Math.PI) / 180, dx = x - f.cx * w, dy = y - f.cy * hh;
      const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= pw / 2 && Math.abs(ly) <= ph / 2) return pi;
    }
    return -1;
  };
  let dragInfo = null;
  api.onCleanup(drag(view, {
    down: (e) => {
      if (!canvas || e.target !== canvas) return false;
      const [w, hh] = [canvas.width, canvas.height];
      const [x, y] = pointerPos(canvas, e, w, hh);
      if (st.mode === 'grid') {
        const i = hitCell(x, y, w, hh);
        if (i < 0) { sel = -1; syncSel(); render(); return false; }
        const p = st.photos[st.order[i]];
        dragInfo = { cell: i, x, y, fx: p.fx, fy: p.fy };
        sel = i;
      } else {
        const pi = hitFree(x, y, w, hh);
        if (pi < 0) { sel = -1; syncSel(); render(); return false; }
        st.zorder = [...st.zorder.filter((v) => v !== pi), pi];
        dragInfo = { pi, x, y, cx: st.free[pi].cx, cy: st.free[pi].cy };
        sel = pi;
      }
      syncSel(); render();
      return true;
    },
    move: (e) => {
      const [w, hh] = [canvas.width, canvas.height];
      const [x, y] = pointerPos(canvas, e, w, hh);
      if (st.mode === 'grid') {
        const over = hitCell(x, y, w, hh);
        const p = st.photos[st.order[dragInfo.cell]];
        if (over >= 0 && over !== dragInfo.cell) { hover = over; p.fx = dragInfo.fx; p.fy = dragInfo.fy; }
        else {
          hover = -1;
          const r = cellRect(st.cells[dragInfo.cell], w, hh, (st.spacing / 100) * Math.min(w, hh));
          const s = Math.max(r.w / p.small.width, r.h / p.small.height) * p.zoom;
          p.fx = Math.min(1, Math.max(0, dragInfo.fx - (x - dragInfo.x) / s / p.small.width));
          p.fy = Math.min(1, Math.max(0, dragInfo.fy - (y - dragInfo.y) / s / p.small.height));
        }
      } else {
        const f = st.free[dragInfo.pi];
        f.cx = Math.min(1.1, Math.max(-0.1, dragInfo.cx + (x - dragInfo.x) / w));
        f.cy = Math.min(1.1, Math.max(-0.1, dragInfo.cy + (y - dragInfo.y) / hh));
      }
      render();
    },
    up: () => {
      if (st.mode === 'grid' && hover >= 0) { const a = dragInfo.cell, b = hover; [st.order[a], st.order[b]] = [st.order[b], st.order[a]]; sel = b; hover = -1; syncSel(); }
      dragInfo = null;
      render();
    },
  }));

  const tplBox = h('div', { class: 'i3-tpls', role: 'radiogroup', 'aria-label': 'Layout' });
  function buildTemplates() {
    tplBox.replaceChildren(...templates.map((t, i) => {
      const c = makeCanvas(56, 56);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#9ca3af';
      t.cells.forEach((cell) => { const r = cellRect(cell, 56, 56, 3); ctx.fillRect(r.x, r.y, r.w, r.h); });
      return h('button', { type: 'button', class: 'i3-tpl' + (i === st.template && st.mode === 'grid' ? ' active' : ''), role: 'radio', 'aria-checked': String(i === st.template && st.mode === 'grid'), 'aria-label': `Layout ${i + 1}`, title: `Layout ${i + 1}`,
        onclick: () => { st.mode = 'grid'; st.template = i; st.cells = t.cells; sel = -1; buildTemplates(); syncMode(); syncSel(); render(); } }, c);
    }), h('button', { type: 'button', class: 'i3-tpl i3-tpl-free' + (st.mode === 'free' ? ' active' : ''), role: 'radio', 'aria-checked': String(st.mode === 'free'), title: 'Scattered photos', 'aria-label': 'Scattered photos',
      onclick: () => { st.mode = 'free'; sel = -1; buildTemplates(); syncMode(); syncSel(); render(); } }, icon('Shuffle', 22), h('span', {}, 'Scattered')));
  }

  // Selected-photo controls
  const selBox = h('div', { class: 'panel stack' });
  function syncSel() {
    if (sel < 0) { selBox.replaceChildren(h('p', { class: 'i2-hint' }, st.mode === 'grid' ? 'Drag inside a frame to reposition its photo. Drag one photo onto another to swap them. Click a photo for zoom and remove options.' : 'Drag photos to move them. Click one to resize or rotate it.')); return; }
    const pi = st.mode === 'grid' ? st.order[sel] : sel;
    const p = st.photos[pi];
    const remove = button('Remove this photo', () => {
      if (st.photos.length <= 1) { api.start(); return; }
      st.photos.splice(pi, 1);
      st.order = st.order.filter((v) => v !== pi).map((v) => (v > pi ? v - 1 : v));
      relayout(true);
    }, { variant: 'ghost', iconName: 'Trash2' });
    if (st.mode === 'grid') {
      selBox.replaceChildren(h('strong', {}, p.name),
        field('Zoom', slider(Math.round(p.zoom * 100), { min: 100, max: 400, onChange: (v) => { p.zoom = v / 100; render(); }, format: (v) => `${(v / 100).toFixed(1)}×` })), remove);
    } else {
      const f = st.free[pi];
      selBox.replaceChildren(h('strong', {}, p.name),
        field('Size', slider(Math.round(f.size * 100), { min: 10, max: 100, onChange: (v) => { f.size = v / 100; render(); }, format: (v) => `${v}%` })),
        field('Rotation', slider(Math.round(f.rot), { min: -45, max: 45, onChange: (v) => { f.rot = v; render(); }, format: (v) => `${v}°` })), remove);
    }
  }

  const info = h('p', { class: 'i2-hint' });
  const spacingField = field('Spacing', slider(st.spacing, { min: 0, max: 10, step: 0.5, onChange: (v) => { st.spacing = v; render(); }, format: (v) => (v ? `${v}%` : 'None') }));
  const borderField = field('Photo frame', slider(st.border, { min: 0, max: 10, step: 0.5, onChange: (v) => { st.border = v; render(); }, format: (v) => (v ? `${v}%` : 'None') }));
  const frameColorField = group('Frame colour', colorInput(st.frameColor, (v) => { st.frameColor = v; render(); }));
  const shuffleBtn = button('Shuffle positions', () => { st.seed++; st.free = scatter(st.photos.length, st.seed); sel = -1; syncSel(); render(); }, { variant: 'secondary', iconName: 'Shuffle' });
  const syncMode = () => { const g = st.mode === 'grid'; spacingField.hidden = !g; borderField.hidden = g; frameColorField.hidden = g; shuffleBtn.hidden = g; };
  const bgColorEl = colorInput(st.bgColor, (v) => { st.bgColor = v; render(); });
  const [fmtField, qField] = await formatControls(st, { keys: ['jpg', 'png', 'webp'] });

  await addFiles(files);
  syncMode();
  api.layout(h('div', { class: 'stack' },
    h('div', { class: 'i2-toolbar' }, tbtn('Shuffle order', icon('Shuffle', 16), () => { for (let i = st.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st.order[i], st.order[j]] = [st.order[j], st.order[i]]; } sel = -1; syncSel(); render(); })),
    view, info, tplBox,
    dropzone({ accept: IMAGE_ACCEPT, multiple: true, compact: true, label: 'Add more photos', onFiles: async (f) => { try { await addFiles(f); } catch (e) { api.status.error(e.message); } } })), [
    selBox,
    h('div', { class: 'panel stack' },
      field('Shape', select(ASPECTS.map(([k, l]) => [k, l]), st.aspect, (v) => { st.aspect = v; render(); })),
      spacingField, borderField, frameColorField, shuffleBtn,
      field('Rounded corners', slider(st.radius, { min: 0, max: 50, onChange: (v) => { st.radius = v; render(); }, format: (v) => (v ? `${v}` : 'None') })),
      group('Background', h('div', { class: 'i2-row' }, segmented([['color', 'Colour'], ['none', 'Transparent']], st.bgMode, (v) => { st.bgMode = v; bgColorEl.hidden = v !== 'color'; render(); }), bgColorEl))),
    h('div', { class: 'panel stack' },
      field('Width', select([[1080, '1080 px (social media)'], [2160, '2160 px (high quality)'], [3240, '3240 px (print)'], [4320, '4320 px (large print)']], st.width, (v) => { st.width = +v; render(); })),
      fmtField, qField,
      button('Download collage', () => api.run(async () => {
        const W = st.width, H = Math.round(W / ratio());
        const c = drawCollage({ ...st, bg: st.bgMode === 'color' || st.format === 'jpg' ? st.bgColor : null }, W, H);
        return [{ name: `collage-${st.photos.length}-photos.${extOf(st.format)}`, blob: await encodeOut(c, st.format, st.quality, st.bgColor), note: `${W}×${H}` }];
      }), { iconName: 'Download', class: 'btn btn-primary btn-lg' })),
  ], { wide: true });
  render();
}
