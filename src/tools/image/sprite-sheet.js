import { h, field, select, button, segmented, checkbox, numberInput, input, dropzone, results, createStatus, errorMessage, makeCanvas, canvasToBlob, tick } from '../../ui.js';
import { IMAGE_ACCEPT } from './_image-lib.js';
import { fileToCanvas, group } from './_image2-common.js';
import { packGrid, packTight, spriteCss, spriteJson, detectSprites } from './_image3-core.js';
import { loadAll, stem } from './_image3-common.js';
import './_image3.css';

/** Draw packed sprites onto a new transparent sheet. */
export function drawSheet(layout) {
  const c = makeCanvas(layout.width, layout.height);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const r of layout.rects) ctx.drawImage(r.canvas, r.x, r.y);
  return c;
}

/** Grid cells for slicing. o: { cols, rows } or { cellW, cellH }, plus offsetX/Y and spacing. */
export function gridCells(W, H, o) {
  const ox = o.offsetX || 0, oy = o.offsetY || 0, sp = o.spacing || 0;
  let cw, ch, cols, rows;
  if (o.by === 'size') { cw = o.cellW; ch = o.cellH; cols = Math.floor((W - ox + sp) / (cw + sp)); rows = Math.floor((H - oy + sp) / (ch + sp)); }
  else { cols = o.cols; rows = o.rows; cw = Math.floor((W - ox - sp * (cols - 1)) / cols); ch = Math.floor((H - oy - sp * (rows - 1)) / rows); }
  if (!(cw >= 1 && ch >= 1 && cols >= 1 && rows >= 1)) return [];
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: ox + c * (cw + sp), y: oy + r * (ch + sp), w: cw, h: ch });
  return out;
}

export async function mount(root) {
  const st = { mode: 'pack' };
  const body = h('div', {});
  const show = () => { body.replaceChildren(); (st.mode === 'pack' ? packUI : sliceUI)(body); };
  root.append(h('div', { class: 'tool-work stack' },
    h('div', { class: 'i3-modes' }, segmented([['pack', 'Make a sprite sheet'], ['slice', 'Split a sheet into frames']], st.mode, (v) => { st.mode = v; show(); })),
    body));
  show();
}

/* ------------------------------ Pack ------------------------------ */

function packUI(box) {
  const status = createStatus();
  const o = { layout: 'tight', padding: 2, columns: 0, pot: false, prefix: 'sprite', name: 'sprites' };
  let imgs = [];
  const work = h('div', {});
  const resBox = h('div', {});
  const start = () => { imgs = []; resBox.replaceChildren(); work.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, multiple: true, label: 'Choose the images to pack', hint: 'Icons, game frames, UI pieces... You get one PNG plus CSS and JSON coordinates.', onFiles: add }), status.el); status.clear(); };
  async function add(files) {
    status.busy('Reading images...');
    try {
      const got = await loadAll(files, { maxPixels: 16e6 });
      imgs.push(...got.map((g) => ({ name: g.file.name, canvas: g.canvas, w: g.canvas.width, h: g.canvas.height })));
      status.clear();
      if (got.failed.length) status.error(`Skipped (could not be read): ${got.failed.join(', ')}`);
      editor();
    } catch (e) { console.warn(e); status.error(errorMessage(e)); }
  }
  function editor() {
    const stage = h('div', { class: 'i2-stage' });
    const info = h('p', { class: 'i2-hint' });
    let layout = null;
    const colField = field('Columns', numberInput(o.columns, { min: 0, max: 200, onChange: (v) => { o.columns = Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0; build(); } }), '0 = automatic (roughly square).');
    const build = () => {
      resBox.replaceChildren();
      try {
        const pad = Math.max(0, Math.min(64, o.padding | 0));
        layout = o.layout === 'grid' ? packGrid(imgs, { padding: pad, columns: o.columns, pot: o.pot }) : packTight(imgs, { padding: pad, pot: o.pot });
        if (layout.width > 16384 || layout.height > 16384) throw new Error('The sheet would be larger than 16384 px. Use fewer or smaller images.');
        const sheet = drawSheet(layout);
        stage.replaceChildren(sheet);
        const used = imgs.reduce((s, i) => s + i.w * i.h, 0);
        info.textContent = `${imgs.length} sprites · sheet ${layout.width}×${layout.height} px · ${Math.round((used / (layout.width * layout.height)) * 100)}% filled`;
        status.clear();
      } catch (e) { layout = null; stage.replaceChildren(); info.textContent = ''; status.error(errorMessage(e)); }
    };
    colField.hidden = o.layout !== 'grid';
    work.replaceChildren(h('div', { class: 'ofa-img-layout i2-wide' },
      h('div', { class: 'panel i2-stagepanel stack' }, stage, info,
        dropzone({ accept: IMAGE_ACCEPT, multiple: true, compact: true, label: 'Add more images', onFiles: add })),
      h('div', { class: 'ofa-img-side' },
        h('div', { class: 'panel stack' },
          group('Layout', segmented([['tight', 'Tight (smallest sheet)'], ['grid', 'Even grid']], o.layout, (v) => { o.layout = v; colField.hidden = v !== 'grid'; build(); })),
          colField,
          field('Padding between sprites', select([[0, 'None'], [1, '1 px'], [2, '2 px'], [4, '4 px'], [8, '8 px'], [16, '16 px']], o.padding, (v) => { o.padding = +v; build(); }), 'A little padding prevents neighbours bleeding in when scaled.'),
          checkbox('Power-of-two sheet size (for game engines)', o.pot, (v) => { o.pot = v; build(); }),
          field('File name', input({ value: o.name, maxLength: 60, oninput: (e) => { o.name = e.target.value.replace(/[\\/:*?"<>|]+/g, '').trim() || 'sprites'; } })),
          field('CSS class prefix', input({ value: o.prefix, maxLength: 40, oninput: (e) => { o.prefix = e.target.value.replace(/[^a-zA-Z0-9_-]+/g, '') || 'sprite'; } }))),
        h('div', { class: 'panel stack' },
          button('Create sprite sheet', async () => {
            if (!layout) return;
            status.busy('Building the sheet...');
            try {
              await tick();
              const png = `${o.name}.png`;
              const blob = await canvasToBlob(drawSheet(layout), 'image/png');
              resBox.replaceChildren(results([
                { name: png, blob, note: `${layout.width}×${layout.height} · ${imgs.length} sprites` },
                { name: `${o.name}.css`, blob: new Blob([spriteCss(layout, png, o.prefix)], { type: 'text/css' }), note: 'CSS classes' },
                { name: `${o.name}.json`, blob: new Blob([JSON.stringify(spriteJson(layout, png), null, 2) + '\n'], { type: 'application/json' }), note: 'TexturePacker JSON (hash): Phaser, PixiJS, Godot...' },
              ], { zipName: `${o.name}.zip`, title: 'Sprite sheet ready', onReset: start }));
              status.clear();
              resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            } catch (e) { console.warn(e); status.error(errorMessage(e)); }
          }, { iconName: 'Download', class: 'btn btn-primary btn-lg' }),
          button('Start over', start, { variant: 'ghost', iconName: 'RotateCcw' }),
          status.el))));
    build();
  }
  box.append(work, resBox);
  start();
}

/* ------------------------------ Slice ------------------------------ */

function sliceUI(box) {
  const status = createStatus();
  const work = h('div', {});
  const resBox = h('div', {});
  const start = () => { resBox.replaceChildren(); status.clear(); work.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, label: 'Choose a sprite sheet', hint: 'Cut it into separate images by a grid, or find the sprites automatically.', onFiles: ([f]) => load(f) }), status.el); };
  async function load(file) {
    status.busy('Reading the sheet...');
    try { editor(file, await fileToCanvas(file, 64e6)); } catch (e) { console.warn(e); status.error(errorMessage(e)); }
  }
  function editor(file, img) {
    const W = img.width, H = img.height;
    const data = img.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    let transparent = false;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 8) { transparent = true; break; }
    const o = { how: 'grid', by: 'count', cols: 4, rows: 4, cellW: 32, cellH: 32, offsetX: 0, offsetY: 0, spacing: 0, gap: 1, minSize: 2, skipEmpty: true };
    let boxes = [];
    const scale = Math.min(1, 1200 / Math.max(W, H));
    const view = makeCanvas(W * scale, H * scale);
    const info = h('p', { class: 'i2-hint' });
    const draw = () => {
      const ctx = view.getContext('2d');
      ctx.clearRect(0, 0, view.width, view.height);
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(img, 0, 0, view.width, view.height);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,0,128,.95)'; ctx.fillStyle = 'rgba(255,0,128,.10)';
      for (const b of boxes) { ctx.fillRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale); ctx.strokeRect(Math.round(b.x * scale) + 0.5, Math.round(b.y * scale) + 0.5, Math.max(1, Math.round(b.w * scale) - 1), Math.max(1, Math.round(b.h * scale) - 1)); }
    };
    const isEmpty = (b) => { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x, i = (y * W + b.x) * 4 + 3; x < b.x + b.w; x++, i += 4) if (data[i] >= 8) return false; return true; };
    const compute = () => {
      resBox.replaceChildren();
      if (o.how === 'grid') {
        boxes = gridCells(W, H, o).filter((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= W && b.y + b.h <= H);
        if (o.skipEmpty && transparent) boxes = boxes.filter((b) => !isEmpty(b));
      } else {
        boxes = detectSprites(data, W, H, { gap: o.gap, minSize: o.minSize, bg: transparent ? null : [data[0], data[1], data[2]] });
      }
      if (boxes.length > 4096) { boxes = boxes.slice(0, 4096); }
      info.textContent = boxes.length ? `${boxes.length} frame${boxes.length === 1 ? '' : 's'} found` + (o.how === 'grid' && boxes[0] ? ` · ${boxes[0].w}×${boxes[0].h} px each` : '') : 'No frames with these settings.';
      draw();
    };
    const n = (key, min, max) => numberInput(o[key], { min, max, onChange: (v) => { if (Number.isFinite(v)) { o[key] = Math.max(min, Math.min(max, Math.floor(v))); compute(); } } });
    const countBox = h('div', { class: 'i3-pair' }, field('Columns', n('cols', 1, 512)), field('Rows', n('rows', 1, 512)));
    const sizeBox = h('div', { class: 'i3-pair', hidden: true }, field('Frame width (px)', n('cellW', 1, 16384)), field('Frame height (px)', n('cellH', 1, 16384)));
    const gridBox = h('div', { class: 'stack' },
      group('Grid by', segmented([['count', 'Columns × rows'], ['size', 'Frame size']], o.by, (v) => { o.by = v; countBox.hidden = v !== 'count'; sizeBox.hidden = v !== 'size'; compute(); })),
      countBox, sizeBox,
      h('div', { class: 'i3-pair' }, field('Offset X', n('offsetX', 0, 16384)), field('Offset Y', n('offsetY', 0, 16384))),
      field('Spacing between frames', n('spacing', 0, 1024)),
      transparent ? checkbox('Skip empty (fully transparent) frames', o.skipEmpty, (v) => { o.skipEmpty = v; compute(); }) : null);
    const autoBox = h('div', { class: 'stack', hidden: true },
      h('p', { class: 'note' }, transparent ? 'Sprites are found by their outline: every group of connected non-transparent pixels becomes one frame.' : 'This sheet has no transparency, so the colour of its top-left pixel is treated as the background.'),
      field('Join parts closer than', select([[0, 'Touching only'], [1, '1 px'], [2, '2 px'], [4, '4 px'], [8, '8 px'], [16, '16 px']], o.gap, (v) => { o.gap = +v; compute(); }), 'Raise this if one sprite is being split into pieces.'),
      field('Ignore specks smaller than', select([[1, 'Keep everything'], [2, '2 px'], [4, '4 px'], [8, '8 px'], [16, '16 px']], o.minSize, (v) => { o.minSize = +v; compute(); })));
    work.replaceChildren(h('div', { class: 'ofa-img-layout i2-wide' },
      h('div', { class: 'panel i2-stagepanel stack' }, h('div', { class: 'i2-stage' }, view), info),
      h('div', { class: 'ofa-img-side' },
        h('div', { class: 'panel stack' },
          group('Find frames', segmented([['grid', 'By grid'], ['auto', 'Automatically']], o.how, (v) => { o.how = v; gridBox.hidden = v !== 'grid'; autoBox.hidden = v !== 'auto'; compute(); })),
          gridBox, autoBox),
        h('div', { class: 'panel stack' },
          button('Split into frames', async () => {
            if (!boxes.length) { status.error('No frames to save with these settings.'); return; }
            status.busy('Cutting frames...');
            try {
              const items = [];
              const digits = Math.max(2, String(boxes.length - 1).length);
              for (let i = 0; i < boxes.length; i++) {
                const b = boxes[i];
                const c = makeCanvas(b.w, b.h);
                c.getContext('2d').drawImage(img, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
                items.push({ name: `${stem(file)}_${String(i).padStart(digits, '0')}.png`, blob: await canvasToBlob(c, 'image/png'), note: `${b.w}×${b.h}` });
                if (i % 16 === 15) { status.progress(i / boxes.length, `Cutting frame ${i + 1} of ${boxes.length}...`); await tick(); }
              }
              resBox.replaceChildren(results(items, { zipName: `${stem(file)}-frames.zip`, onReset: start }));
              status.clear();
              resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            } catch (e) { console.warn(e); status.error(errorMessage(e)); }
          }, { iconName: 'Scissors', class: 'btn btn-primary btn-lg' }),
          button('Choose another sheet', start, { variant: 'ghost', iconName: 'RotateCcw' }),
          status.el))));
    status.clear();
    compute();
  }
  box.append(work, resBox);
  start();
}
