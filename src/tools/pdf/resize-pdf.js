import './_pdf4.css';
import { simpleTool, h, select, field, segmented, numberInput, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { SIZES, sizeByKey, MM, visualBox, bboxOf, fitInto, drawPlaced } from './_pdf4-common.js';
import { copyInfo } from './_pdf1-pages.js';

const UNIT = { mm: MM, in: 72, pt: 1 };

/** Target page size in points for a source page of visual size (vw, vh). */
export function targetSize(o, vw, vh) {
  let w, hh;
  if (o.size === 'custom') {
    w = o.cw * UNIT[o.unit];
    hh = o.ch * UNIT[o.unit];
  } else [w, hh] = sizeByKey[o.size];
  if (!(w > 0 && hh > 0)) throw new Error('Enter a valid custom width and height.');
  if (w > 14400 || hh > 14400) throw new Error('That page size is too large (PDF pages are limited to 200 inches).');
  if (o.size !== 'custom') {
    const landscape = o.orient === 'landscape' || (o.orient === 'auto' && vw > vh);
    const isLand = w > hh;
    if (landscape !== isLand) [w, hh] = [hh, w];
  }
  return [w, hh];
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose PDF files',
    dropHint: 'Change the paper size of every page, e.g. Letter → A4.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { size: 'A4', orient: 'auto', mode: 'fit', margin: 0, cw: 210, ch: 297, unit: 'mm' },
    actionLabel: 'Resize pages',
    options(state) {
      const o = state.opts;
      const custom = h('div', { class: 'row', hidden: o.size !== 'custom' },
        field('Width', numberInput(o.cw, { min: 1, step: 'any', onChange: (v) => { o.cw = v; } })),
        field('Height', numberInput(o.ch, { min: 1, step: 'any', onChange: (v) => { o.ch = v; } })),
        field('Unit', select([['mm', 'mm'], ['in', 'inches'], ['pt', 'points']], o.unit, (v) => { o.unit = v; })));
      const orientRow = group('Orientation', segmented([['auto', 'Same as original'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }));
      orientRow.hidden = o.size === 'custom';
      return h('div', {},
        field('New page size', select([...SIZES.map(([k, l]) => [k, l]), ['custom', 'Custom size...']], o.size, (v) => { o.size = v; custom.hidden = v !== 'custom'; orientRow.hidden = v === 'custom'; })),
        custom,
        orientRow,
        group('Content', segmented([['fit', 'Scale to fit'], ['fill', 'Fill page (crop)'], ['stretch', 'Stretch'], ['none', 'Don\'t scale']], o.mode, (v) => { o.mode = v; }),
          'Scale to fit keeps everything visible and centred. Don\'t scale only changes the paper around the content.'),
        field('Margin (mm)', numberInput(o.margin, { min: 0, max: 100, step: 1, onChange: (v) => { o.margin = Number.isFinite(v) && v >= 0 ? v : 0; } })),
        h('p', { class: 'note' }, 'Text and graphics stay sharp (vector). Links, form fields and comments are not carried over.'));
    },
    async run(state, status) {
      const { PDFDocument, degrees, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } = await getPdfLib();
      const o = state.opts;
      const items = [];
      for (let fi = 0; fi < state.files.length; fi++) {
        const f = state.files[fi];
        status.busy(`Reading ${f.name}...`);
        let src;
        try { src = await loadPdfLib(f); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const out = await PDFDocument.create();
        const pages = src.getPages();
        const embs = await out.embedPages(pages, pages.map((p) => bboxOf(p.getCropBox())));
        const m = o.margin * MM;
        pages.forEach((p, i) => {
          status.progress((fi + i / pages.length) / state.files.length, `${f.name}: page ${i + 1} of ${pages.length}...`);
          const { rot, w: vw, h: vh } = visualBox(p);
          const [W, H] = targetSize(o, vw, vh);
          if (2 * m >= Math.min(W, H)) throw new Error('The margin is larger than the page.');
          const np = out.addPage([W, H]);
          const { X, Y, svx, svy } = fitInto(vw, vh, m, m, W - 2 * m, H - 2 * m, o.mode);
          const clipIt = o.mode === 'fill' && m > 0;
          if (clipIt) np.pushOperators(pushGraphicsState(), rectangle(m, m, W - 2 * m, H - 2 * m), clip(), endPath());
          drawPlaced(np, embs[i], rot, X, Y, svx, svy, degrees);
          if (clipIt) np.pushOperators(popGraphicsState());
        });
        copyInfo(src, out);
        status.busy('Saving...');
        const bytes = await out.save({ useObjectStreams: true });
        const first = out.getPage(0).getSize();
        items.push({ name: `${baseName(f.name)}-resized.pdf`, blob: pdfBlob(bytes), note: `${out.getPageCount()} pages · ${Math.round(first.width / MM)} × ${Math.round(first.height / MM)} mm` });
      }
      return { items, zipName: 'resized-pdfs.zip' };
    },
  });
}
