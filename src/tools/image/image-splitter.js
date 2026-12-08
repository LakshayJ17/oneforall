import { h, field, select, numberInput, button, segmented, makeCanvas, baseName } from '../../ui.js';
import { encode, availableFormats, formatOf } from './_image-lib.js';
import { shell, fileToCanvas, previewCanvas, group } from './_image2-common.js';

export async function mount(root) {
  const formats = await availableFormats(['png', 'jpg', 'webp']);
  const { cleanup } = shell(root, {
    label: 'Choose an image to split',
    hint: 'Slice into a grid (e.g. 3×3 for an Instagram profile) or into tiles of a fixed size.',
    onFiles: ([file], api) => editor(file, api, formats),
  });
  return cleanup;
}

/** Compute tile rectangles. mode 'grid' uses rows/cols; 'size' uses tile w/h (last row/col may be smaller). */
export function tiles(W, H, o) {
  const xs = [], ys = [];
  if (o.mode === 'grid') {
    for (let c = 0; c <= o.cols; c++) xs.push(Math.round((c * W) / o.cols));
    for (let r = 0; r <= o.rows; r++) ys.push(Math.round((r * H) / o.rows));
  } else {
    for (let x = 0; x < W; x += o.tw) xs.push(x);
    xs.push(W);
    for (let y = 0; y < H; y += o.th) ys.push(y);
    ys.push(H);
  }
  const out = [];
  for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) out.push({ r, c, x: xs[c], y: ys[r], w: xs[c + 1] - xs[c], h: ys[r + 1] - ys[r] });
  return { list: out, rows: ys.length - 1, cols: xs.length - 1 };
}

async function editor(file, api, formats) {
  const src = await fileToCanvas(file);
  const W = src.width, H = src.height;
  const view = previewCanvas(src, 1200);
  const fmt0 = formatOf(file);
  const st = { mode: 'grid', rows: 3, cols: 3, tw: Math.min(1080, W), th: Math.min(1080, H), format: formats.some(([f]) => f === fmt0) ? fmt0 : 'png', order: 'rows' };
  const out = makeCanvas(view.width, view.height);
  const info = h('span', { class: 'i2-pill' });

  function render() {
    const ctx = out.getContext('2d');
    ctx.drawImage(view, 0, 0);
    const t = tiles(W, H, st);
    const s = view.scale;
    ctx.save();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 3;
    for (const r of t.list) ctx.strokeRect(r.x * s + 1, r.y * s + 1, r.w * s - 2, r.h * s - 2);
    ctx.restore();
    ctx.save();
    ctx.font = `700 ${Math.max(11, Math.min(26, (t.list[0].w * s) / 5))}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 4;
    t.list.forEach((r, i) => ctx.fillText(String(orderIndex(r, t) + 1), (r.x + r.w / 2) * s, (r.y + r.h / 2) * s));
    ctx.restore();
    info.textContent = `${t.list.length} tiles · ${t.rows} row${t.rows > 1 ? 's' : ''} × ${t.cols} col${t.cols > 1 ? 's' : ''}`;
  }
  const orderIndex = (r, t) => (st.order === 'rows' ? r.r * t.cols + r.c : st.order === 'cols' ? r.c * t.rows + r.r : (t.rows - 1 - r.r) * t.cols + (t.cols - 1 - r.c));

  const gridBox = h('div', { class: 'grid2' },
    field('Rows', numberInput(st.rows, { min: 1, max: 50, onChange: (v) => { if (v >= 1 && v <= 50) { st.rows = Math.floor(v); render(); } } })),
    field('Columns', numberInput(st.cols, { min: 1, max: 50, onChange: (v) => { if (v >= 1 && v <= 50) { st.cols = Math.floor(v); render(); } } })));
  const sizeBox = h('div', { class: 'grid2' },
    field('Tile width (px)', numberInput(st.tw, { min: 8, max: W, onChange: (v) => { if (v >= 8) { st.tw = Math.min(W, Math.floor(v)); render(); } } })),
    field('Tile height (px)', numberInput(st.th, { min: 8, max: H, onChange: (v) => { if (v >= 8) { st.th = Math.min(H, Math.floor(v)); render(); } } })));
  sizeBox.hidden = true;
  const presets = h('div', { class: 'i2-row' }, [[1, 2], [1, 3], [2, 2], [3, 3], [3, 4]].map(([r, c]) =>
    button(`${r}×${c}`, () => { st.mode = 'grid'; st.rows = r; st.cols = c; gridBox.querySelectorAll('input')[0].value = r; gridBox.querySelectorAll('input')[1].value = c; render(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' })));

  api.layout(h('div', {}, h('div', { class: 'i2-row', style: { marginBottom: '10px', justifyContent: 'space-between' } }, info, h('span', { class: 'i2-pill' }, `${W}×${H}`)),
    h('div', { class: 'i2-stage' }, out)), [
    h('div', { class: 'panel stack' },
      group('Split by', segmented([['grid', 'Rows × columns'], ['size', 'Tile size']], st.mode, (v) => { st.mode = v; gridBox.hidden = v !== 'grid'; sizeBox.hidden = v !== 'size'; presets.hidden = v !== 'grid'; render(); })),
      presets, gridBox, sizeBox,
      group('Numbering', segmented([['rows', 'Left→right'], ['cols', 'Top→bottom'], ['post', 'Instagram order']], st.order, (v) => { st.order = v; render(); })),
      h('p', { class: 'i2-hint' }, 'Instagram order numbers tiles so posting 1, 2, 3... rebuilds the picture on your profile (last tile first).'),
      field('Format', select(formats, st.format, (v) => { st.format = v; })),
      button('Split image', () => api.run(async () => {
        const t = tiles(W, H, st);
        if (t.list.length > 2500) throw new Error('That would create more than 2,500 tiles. Use fewer rows/columns or larger tiles.');
        const pad = String(t.list.length).length;
        const items = [];
        const sorted = [...t.list].sort((a, b) => orderIndex(a, t) - orderIndex(b, t));
        for (let i = 0; i < sorted.length; i++) {
          const r = sorted[i];
          api.status.progress(i / sorted.length, `Cutting tile ${i + 1} of ${sorted.length}...`);
          const c = makeCanvas(r.w, r.h);
          c.getContext('2d').drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
          items.push({ name: `${baseName(file.name)}_${String(i + 1).padStart(pad, '0')}_r${r.r + 1}c${r.c + 1}.${st.format}`, blob: await encode(c, st.format, 0.92), note: `${r.w}×${r.h}`, preview: sorted.length <= 60 ? undefined : false });
        }
        return { items, zipName: `${baseName(file.name)}-tiles.zip`, title: `${items.length} tiles ready` };
      }), { iconName: 'Grid3x3', class: 'btn btn-primary btn-lg' })),
  ]);
  render();
}
