import { h, simpleTool, field, select, checkbox, input, segmented, formatBytes, makeCanvas, canvasToBlob, tick } from '../../ui.js';
import { getPdfLib, pdfBlob, PAPER } from '../../lib/pdf.js';
import { IMAGE_ACCEPT, describeDims } from './_image-lib.js';
import { fileToCanvas, group } from './_image2-common.js';
import { encodeJpeg } from './_compress-codecs.js';
import { scaleCanvas } from './_image3-common.js';

const SIZES = { ...PAPER, Square: [720, 720], 'Screen 16:9': [960, 540] };

/** Cut text with an ellipsis in the middle so both the start and the extension stay visible. */
export function fitText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let lo = 2, hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2), a = Math.ceil(mid * 0.6), b = mid - a;
    const t = `${text.slice(0, a)}...${b > 0 ? text.slice(-b) : ''}`;
    if (ctx.measureText(t).width <= maxW) lo = mid; else hi = mid - 1;
  }
  const a = Math.ceil(lo * 0.6), b = lo - a;
  return `${text.slice(0, a)}...${b > 0 ? text.slice(-b) : ''}`;
}

/** Geometry of one page in pixels. */
export function sheetLayout(o) {
  const [pw, ph] = SIZES[o.paper] || SIZES.A4;
  const land = o.orientation === 'landscape';
  const ptW = land ? Math.max(pw, ph) : Math.min(pw, ph), ptH = land ? Math.min(pw, ph) : Math.max(pw, ph);
  const k = o.dpi / 72;
  const W = Math.round(ptW * k), H = Math.round(ptH * k);
  const margin = Math.round(Math.min(W, H) * 0.035), gap = Math.round(Math.min(W, H) * 0.012);
  const font = Math.max(8, Math.round(Math.min(W, H) * 0.0125 * (o.cols > 6 ? 0.85 : 1)));
  const titleH = o.title ? Math.round(font * 3.2) : 0, footH = o.pageNumbers ? Math.round(font * 2) : 0;
  const lines = (o.capName ? 1 : 0) + (o.capDims || o.capSize ? 1 : 0);
  const capH = lines ? Math.round(lines * font * 1.35 + font * 0.5) : 0;
  const cellW = (W - margin * 2 - gap * (o.cols - 1)) / o.cols;
  const cellH = (H - margin * 2 - titleH - footH - gap * (o.rows - 1)) / o.rows;
  return { W, H, ptW, ptH, margin, gap, font, titleH, footH, capH, cellW, cellH, perPage: o.cols * o.rows, lines };
}

/** Render one page. entries: [{ canvas, name, dims, size }] */
export function renderSheet(entries, o, L, pageNo, pageCount) {
  const c = makeCanvas(L.W, L.H);
  const ctx = c.getContext('2d');
  const dark = o.background === 'black';
  ctx.fillStyle = dark ? '#000000' : '#ffffff'; ctx.fillRect(0, 0, L.W, L.H);
  const fg = dark ? '#f3f4f6' : '#111827', sub = dark ? '#9ca3af' : '#6b7280';
  const fontFamily = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
  if (o.title) {
    ctx.fillStyle = fg; ctx.font = `600 ${Math.round(L.font * 1.7)}px ${fontFamily}`; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, o.title, L.W - L.margin * 2), L.margin, L.margin);
  }
  entries.forEach((e, i) => {
    const col = i % o.cols, row = Math.floor(i / o.cols);
    const x = L.margin + col * (L.cellW + L.gap), y = L.margin + L.titleH + row * (L.cellH + L.gap);
    const boxH = L.cellH - L.capH;
    const s = Math.min(L.cellW / e.canvas.width, boxH / e.canvas.height);
    const dw = Math.max(1, Math.round(e.canvas.width * s)), dh = Math.max(1, Math.round(e.canvas.height * s));
    const thumb = s < 1 ? scaleCanvas(e.canvas, dw, dh) : e.canvas;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(thumb, Math.round(x + (L.cellW - dw) / 2), Math.round(y + (boxH - dh) / 2), dw, dh);
    let ty = y + boxH + L.font * 0.45;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    if (o.capName) { ctx.fillStyle = fg; ctx.font = `500 ${L.font}px ${fontFamily}`; ctx.fillText(fitText(ctx, e.name, L.cellW), x + L.cellW / 2, ty); ty += L.font * 1.35; }
    const meta = [o.capDims ? e.dims : '', o.capSize ? e.size : ''].filter(Boolean).join(' · ');
    if (meta) { ctx.fillStyle = sub; ctx.font = `${Math.round(L.font * 0.9)}px ${fontFamily}`; ctx.fillText(fitText(ctx, meta, L.cellW), x + L.cellW / 2, ty); }
  });
  if (o.pageNumbers) {
    ctx.fillStyle = sub; ctx.font = `${L.font}px ${fontFamily}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(`${pageNo} / ${pageCount}`, L.W / 2, L.H - L.margin * 0.6);
  }
  return c;
}

export async function mount(root) {
  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    minFiles: 1,
    dropLabel: 'Choose photos',
    dropHint: 'They are laid out as a grid of thumbnails with their file names. Drag to reorder.',
    describe: describeDims,
    defaults: { output: 'pdf', paper: 'A4', orientation: 'portrait', cols: 4, rows: 5, dpi: 200, title: '', capName: true, capDims: true, capSize: false, pageNumbers: true, background: 'white' },
    options: (state) => {
      const o = state.opts;
      const sum = h('p', { class: 'note' });
      const upd = () => { const per = o.cols * o.rows, pages = Math.ceil(state.files.length / per); sum.textContent = `${state.files.length} photo${state.files.length === 1 ? '' : 's'} → ${pages} page${pages === 1 ? '' : 's'} (${per} per page)`; };
      upd();
      const nums = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, String(a + i)]);
      return h('div', { class: 'stack' },
        group('Save as', segmented([['pdf', 'PDF'], ['jpg', 'JPG images'], ['png', 'PNG images']], o.output, (v) => { o.output = v; })),
        field('Page size', select(Object.keys(SIZES), o.paper, (v) => { o.paper = v; })),
        group('Orientation', segmented([['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orientation, (v) => { o.orientation = v; })),
        h('div', { class: 'i3-pair' },
          field('Columns', select(nums(1, 12), o.cols, (v) => { o.cols = +v; upd(); })),
          field('Rows', select(nums(1, 15), o.rows, (v) => { o.rows = +v; upd(); }))),
        sum,
        field('Title (optional)', input({ value: o.title, placeholder: 'e.g. Wedding shoot, 14 June', maxLength: 120, oninput: (e) => { o.title = e.target.value; } })),
        group('Captions',
          checkbox('File name', o.capName, (v) => { o.capName = v; }),
          checkbox('Dimensions', o.capDims, (v) => { o.capDims = v; }),
          checkbox('File size', o.capSize, (v) => { o.capSize = v; }),
          checkbox('Page numbers', o.pageNumbers, (v) => { o.pageNumbers = v; })),
        group('Background', segmented([['white', 'White'], ['black', 'Black']], o.background, (v) => { o.background = v; })),
        field('Print quality', select([[110, 'Screen (110 DPI, small file)'], [200, 'Good (200 DPI)'], [300, 'Best (300 DPI)']], o.dpi, (v) => { o.dpi = +v; })));
    },
    actionLabel: 'Create contact sheet',
    run: async (state, status) => {
      const o = { ...state.opts, title: state.opts.title.trim() };
      const L = sheetLayout(o);
      if (L.cellW < 24 || L.cellH - L.capH < 24) throw new Error('Too many columns or rows for this page size. Use fewer, or a larger page.');
      const pages = Math.ceil(state.files.length / L.perPage);
      const out = [];
      const skipped = [];
      let pdf = null, lib = null;
      if (o.output === 'pdf') { lib = await getPdfLib(); pdf = await lib.PDFDocument.create(); pdf.setTitle(o.title || 'Contact sheet'); pdf.setCreator('OneForAll Contact Sheet Maker'); }
      // Thumbnails only need the cell size: decode with a pixel budget to keep memory flat for big batches.
      const budget = Math.max(1e6, Math.ceil(L.cellW * L.cellH * 6));
      for (let p = 0; p < pages; p++) {
        const entries = [];
        const slice = state.files.slice(p * L.perPage, (p + 1) * L.perPage);
        for (let i = 0; i < slice.length; i++) {
          const f = slice[i], n = p * L.perPage + i;
          status.progress(n / state.files.length, `Reading photo ${n + 1} of ${state.files.length}...`);
          await tick();
          try {
            const full = await fileToCanvas(f, 64e6);
            const dims = `${full.width}×${full.height}`;
            const s = Math.min(1, Math.sqrt(budget / (full.width * full.height)));
            const canvas = s < 1 ? scaleCanvas(full, full.width * s, full.height * s) : full;
            if (canvas !== full) { full.width = 0; full.height = 0; }
            entries.push({ canvas, name: f.name, dims, size: formatBytes(f.size) });
          } catch (e) { console.warn(e); skipped.push(f.name); }
        }
        if (!entries.length) continue;
        const page = renderSheet(entries, o, L, p + 1, pages);
        entries.forEach((e) => { e.canvas.width = 0; e.canvas.height = 0; });
        if (pdf) {
          const jpg = await pdf.embedJpg(new Uint8Array(await (await encodeJpeg(page, 0.88, o.background === 'black' ? '#000000' : '#ffffff')).arrayBuffer()));
          pdf.addPage([L.ptW, L.ptH]).drawImage(jpg, { x: 0, y: 0, width: L.ptW, height: L.ptH });
        } else {
          const name = `contact-sheet${pages > 1 ? `-${String(p + 1).padStart(String(pages).length, '0')}` : ''}.${o.output}`;
          const blob = o.output === 'jpg' ? await encodeJpeg(page, 0.9) : await canvasToBlob(page, 'image/png');
          out.push({ name, blob, note: `${L.W}×${L.H}` });
        }
        page.width = 0; page.height = 0;
      }
      if (pdf) {
        if (!pdf.getPageCount()) throw new Error('None of these files could be read as images.');
        out.push({ name: 'contact-sheet.pdf', blob: pdfBlob(await pdf.save()), note: `${pdf.getPageCount()} page${pdf.getPageCount() === 1 ? '' : 's'} · ${state.files.length - skipped.length} photos` });
      }
      if (!out.length) throw new Error('None of these files could be read as images.');
      if (skipped.length) out[0].note += ` · skipped ${skipped.length} unreadable file${skipped.length > 1 ? 's' : ''}`;
      return { items: out, zipName: 'contact-sheets.zip', title: 'Contact sheet ready' };
    },
  });
}
