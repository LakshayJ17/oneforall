import './_pdf4.css';
import { simpleTool, h, select, field, segmented, numberInput, checkbox, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { SIZES, sizeByKey, MM, visualBox, bboxOf, fitInto, drawPlaced } from './_pdf4-common.js';
import { copyInfo } from './_pdf1-pages.js';

/** Grid for N pages per sheet: [cols, rows] for a landscape-ish and a portrait-ish sheet. */
const GRIDS = { 2: [[2, 1], [1, 2]], 4: [[2, 2], [2, 2]], 6: [[3, 2], [2, 3]], 8: [[4, 2], [2, 4]], 9: [[3, 3], [3, 3]], 16: [[4, 4], [4, 4]] };

/** Cell (col, row-from-top) for slot k. */
export function cellOf(k, cols, rows, order) {
  return order === 'N' ? { col: Math.floor(k / rows), row: k % rows } : { col: k % cols, row: Math.floor(k / cols) };
}

/**
 * Saddle-stitch imposition. n = page count. Returns sides: [{ left, right }] in print order
 * (front of sheet 1, back of sheet 1, front of sheet 2, ...). Indices >= n are blanks (null).
 */
export function bookletOrder(n, rtl = false) {
  const total = Math.max(4, Math.ceil(n / 4) * 4);
  const sheets = total / 4;
  const sides = [];
  const pg = (i) => (i < n ? i : null);
  for (let s = 0; s < sheets; s++) {
    const front = { left: pg(total - 1 - 2 * s), right: pg(2 * s) };
    const back = { left: pg(2 * s + 1), right: pg(total - 2 - 2 * s) };
    for (const side of [front, back]) sides.push(rtl ? { left: side.right, right: side.left } : side);
  }
  return { sides, total, sheets };
}

function sheetSize(o, firstVis, wantLandscape) {
  let [w, hh] = o.sheet === 'auto' ? [firstVis.w, firstVis.h] : sizeByKey[o.sheet];
  if ((w > hh) !== wantLandscape) [w, hh] = [hh, w];
  return [w, hh];
}

/** Draw a schematic of the first output sheet. */
function drawPreview(canvas, o, nPages) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  let land, cells;
  if (o.mode === 'booklet') {
    land = true;
    const { sides } = bookletOrder(nPages || 4, o.rtl);
    cells = [{ col: 0, row: 0, label: sides[0].left }, { col: 1, row: 0, label: sides[0].right }].map((c) => ({ ...c, cols: 2, rows: 1 }));
  } else {
    const [lg, pg] = GRIDS[o.per];
    // Portrait source pages: 2/6/8-up fit best on landscape sheets, 4/9/16-up on portrait ones.
    land = o.orient === 'landscape' || (o.orient === 'auto' && [2, 6, 8].includes(o.per));
    const [cols, rows] = land ? lg : pg;
    cells = Array.from({ length: o.per }, (_, k) => ({ ...cellOf(k, cols, rows, o.order), label: k < (nPages || o.per) ? k : null, cols, rows }));
  }
  const sw = land ? W - 20 : (H - 20) / 1.414, sh = land ? (W - 20) / 1.414 : H - 20;
  const ox = (W - sw) / 2, oy = (H - sh) / 2;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#999'; ctx.lineWidth = 1;
  ctx.fillRect(ox, oy, sw, sh); ctx.strokeRect(ox + 0.5, oy + 0.5, sw - 1, sh - 1);
  const pad = 6;
  for (const c of cells) {
    const cw = (sw - pad * (c.cols + 1)) / c.cols, ch = (sh - pad * (c.rows + 1)) / c.rows;
    const x = ox + pad + c.col * (cw + pad), y = oy + pad + c.row * (ch + pad);
    ctx.fillStyle = c.label == null ? '#f3f3f6' : '#e8ecff';
    ctx.fillRect(x, y, cw, ch);
    ctx.strokeStyle = '#8a90c0'; ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
    ctx.fillStyle = '#333'; ctx.font = `600 ${Math.max(10, Math.min(cw, ch) / 3)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.label == null ? 'blank' : String(c.label + 1), x + cw / 2, y + ch / 2);
  }
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'Print several pages per sheet, or make a folded booklet.',
    defaults: { mode: 'nup', per: 4, order: 'Z', sheet: 'A4', orient: 'auto', margin: 5, gutter: 4, border: false, rtl: false, pages: 0 },
    async onFiles(state) { state.opts.pages = (await pageCount(state.files[0])) || 0; },
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Create PDF',
    options(state) {
      const o = state.opts;
      const canvas = h('canvas', { width: 300, height: 220 });
      const redraw = () => drawPreview(canvas, o, o.pages);
      const nupBox = h('div', { class: 'stack', hidden: o.mode !== 'nup' },
        group('Pages per sheet', segmented([2, 4, 6, 8, 9, 16].map((n) => [n, String(n)]), o.per, (v) => { o.per = v; redraw(); })),
        group('Page order', segmented([['Z', 'Across, then down (Z)'], ['N', 'Down, then across (N)']], o.order, (v) => { o.order = v; redraw(); })),
        group('Sheet orientation', segmented([['auto', 'Best fit'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; redraw(); })));
      const bookBox = h('div', { class: 'stack', hidden: o.mode !== 'booklet' },
        group('Binding', segmented([[false, 'Left (most languages)'], [true, 'Right (Arabic, Hebrew, Japanese...)']], o.rtl, (v) => { o.rtl = v; redraw(); })),
        h('p', { class: 'note' }, 'Print double-sided, flipping on the short edge, then fold the stack in half. Pages are padded with blanks to a multiple of 4.'));
      const info = h('p', { class: 'field-hint' });
      const updInfo = () => {
        if (!o.pages) { info.textContent = ''; return; }
        if (o.mode === 'booklet') { const b = bookletOrder(o.pages); info.textContent = `${o.pages} pages → ${b.sheets} sheet${b.sheets > 1 ? 's' : ''} of paper (${b.sheets * 2} printed sides)${b.total > o.pages ? `, ${b.total - o.pages} blank page${b.total - o.pages > 1 ? 's' : ''} added` : ''}.`; } else { const s = Math.ceil(o.pages / o.per); info.textContent = `${o.pages} pages → ${s} sheet${s > 1 ? 's' : ''}.`; }
      };
      updInfo();
      setTimeout(redraw, 0);
      return h('div', {},
        group('Layout', segmented([['nup', 'N-up (pages per sheet)'], ['booklet', 'Booklet']], o.mode, (v) => { o.mode = v; nupBox.hidden = v !== 'nup'; bookBox.hidden = v !== 'booklet'; updInfo(); redraw(); })),
        nupBox, bookBox,
        h('div', { class: 'p4-layout' }, canvas),
        info,
        field('Sheet size', select([['auto', 'Same as the original pages'], ...SIZES.map(([k, l]) => [k, l])], o.sheet, (v) => { o.sheet = v; })),
        h('div', { class: 'row' },
          field('Outer margin (mm)', numberInput(o.margin, { min: 0, max: 50, onChange: (v) => { o.margin = Number.isFinite(v) && v >= 0 ? v : 0; } })),
          field('Gap between pages (mm)', numberInput(o.gutter, { min: 0, max: 50, onChange: (v) => { o.gutter = Number.isFinite(v) && v >= 0 ? v : 0; } }))),
        checkbox('Draw a thin border around each page', o.border, (v) => { o.border = v; }));
    },
    async run(state, status) {
      const lib = await getPdfLib();
      const { PDFDocument, degrees, rgb } = lib;
      const o = state.opts;
      const f = state.files[0];
      status.busy('Reading PDF...');
      const src = await loadPdfLib(f);
      const pages = src.getPages();
      const n = pages.length;
      const out = await PDFDocument.create();
      status.busy('Embedding pages...');
      const embs = await out.embedPages(pages, pages.map((p) => bboxOf(p.getCropBox())));
      const vis = pages.map(visualBox);
      const m = o.margin * MM, g = o.gutter * MM;

      const place = (sheet, idx, x, y, w, hh) => {
        if (idx == null) return;
        const v = vis[idx];
        const { X, Y, svx, svy } = fitInto(v.w, v.h, x, y, w, hh, 'fit');
        drawPlaced(sheet, embs[idx], v.rot, X, Y, svx, svy, degrees);
        if (o.border) sheet.drawRectangle({ x: X, y: Y, width: v.w * svx, height: v.h * svy, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
      };

      if (o.mode === 'booklet') {
        const { sides } = bookletOrder(n, o.rtl);
        // Sheet: two source pages side by side. "auto" = exactly twice the first page's width.
        let W, H;
        if (o.sheet === 'auto') { W = vis[0].w * 2 + 2 * m + g; H = vis[0].h + 2 * m; } else { [W, H] = sizeByKey[o.sheet]; if (W < H) [W, H] = [H, W]; }
        const cw = (W - 2 * m - g) / 2, ch = H - 2 * m;
        if (cw <= 10 || ch <= 10) throw new Error('The margins are too large for this sheet size.');
        sides.forEach((side, i) => {
          status.progress(i / sides.length, `Sheet side ${i + 1} of ${sides.length}...`);
          const sheet = out.addPage([W, H]);
          place(sheet, side.left, m, m, cw, ch);
          place(sheet, side.right, m + cw + g, m, cw, ch);
        });
      } else {
        const [lg, pg] = GRIDS[o.per];
        const layoutFor = (land) => {
          const [W, H] = sheetSize(o, vis[0], land);
          const [cols, rows] = land ? lg : pg;
          const cw = (W - 2 * m - (cols - 1) * g) / cols, ch = (H - 2 * m - (rows - 1) * g) / rows;
          const s = Math.min(cw / vis[0].w, ch / vis[0].h);
          return { W, H, cols, rows, cw, ch, s };
        };
        let L;
        if (o.orient === 'landscape') L = layoutFor(true);
        else if (o.orient === 'portrait') L = layoutFor(false);
        else { const a = layoutFor(true), b = layoutFor(false); L = a.s >= b.s ? a : b; }
        if (L.cw <= 5 || L.ch <= 5) throw new Error('The margins and gaps are too large for this sheet size.');
        const sheets = Math.ceil(n / o.per);
        for (let s = 0; s < sheets; s++) {
          status.progress(s / sheets, `Sheet ${s + 1} of ${sheets}...`);
          const sheet = out.addPage([L.W, L.H]);
          for (let k = 0; k < o.per; k++) {
            const idx = s * o.per + k;
            if (idx >= n) break;
            const { col, row } = cellOf(k, L.cols, L.rows, o.order);
            const x = m + col * (L.cw + g);
            const y = L.H - m - (row + 1) * L.ch - row * g;
            place(sheet, idx, x, y, L.cw, L.ch);
          }
        }
      }
      copyInfo(src, out);
      status.busy('Saving...', 1);
      const bytes = await out.save({ useObjectStreams: true });
      const suffix = o.mode === 'booklet' ? 'booklet' : `${o.per}-up`;
      return [{ name: `${baseName(f.name)}-${suffix}.pdf`, blob: pdfBlob(bytes), note: `${out.getPageCount()} sheet side${out.getPageCount() > 1 ? 's' : ''}` }];
    },
  });
}
