import './_pdf1.css';
import { simpleTool, h, field, select, input, numberInput, colorInput, baseName, parseRanges } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { visualFrame, anchorCenter, positionGrid, hexToRgb, FONTS, group, canEncode } from './_pdf1-place.js';

const FORMATS = [
  ['{n}', '1, 2, 3'],
  ['Page {n}', 'Page 1'],
  ['Page {n} of {total}', 'Page 1 of 10'],
  ['{n} / {total}', '1 / 10'],
  ['- {n} -', '- 1 -'],
  ['custom', 'Custom...'],
];

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { pos: 'bottom-center', format: '{n}', custom: 'Page {n} of {total}', start: 1, size: 11, color: '#333333', font: 'Helvetica', margin: 28, pages: '' },
    options(state) {
      const o = state.opts;
      const customField = field('Custom text', input({ value: o.custom, oninput: (e) => { o.custom = e.target.value; } }), 'Use {n} for the page number and {total} for the page count.');
      customField.hidden = o.format !== 'custom';
      return h('div', {},
        h('div', { class: 'row', style: { alignItems: 'flex-start' } },
          group('Position', positionGrid(o.pos, (v) => { o.pos = v; }, ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'])),
          field('Format', select(FORMATS, o.format, (v) => { o.format = v; customField.hidden = v !== 'custom'; }))),
        customField,
        h('div', { class: 'grid2' },
          field('Start at number', numberInput(o.start, { min: 0, onChange: (v) => { o.start = v; } })),
          field('Font size', numberInput(o.size, { min: 4, max: 96, onChange: (v) => { o.size = v; } }))),
        h('div', { class: 'grid2' },
          field('Font', select(FONTS, o.font, (v) => { o.font = v; })),
          field('Margin (pt)', numberInput(o.margin, { min: 0, max: 300, onChange: (v) => { o.margin = v; } }))),
        h('div', { class: 'row' }, field('Color', colorInput(o.color, (v) => { o.color = v; })),
          field('Pages to number', input({ value: o.pages, placeholder: 'All pages (or e.g. 2-)', oninput: (e) => { o.pages = e.target.value; } }))));
    },
    actionLabel: 'Add page numbers',
    async run(state, status) {
      const { StandardFonts, rgb, degrees } = await getPdfLib();
      const o = state.opts;
      const f = state.files[0];
      const doc = await loadPdfLib(f);
      const pages = doc.getPages();
      const idx = o.pages.trim() ? parseRanges(o.pages, pages.length) : pages.map((_, i) => i);
      const font = await doc.embedFont(StandardFonts[o.font] || StandardFonts.Helvetica);
      const tpl = o.format === 'custom' ? o.custom : o.format;
      if (!tpl.includes('{n}') && !tpl.includes('{total}')) throw new Error('The custom text must include {n} or {total}.');
      const size = Number.isFinite(o.size) && o.size > 0 ? o.size : 11;
      const start = Number.isFinite(o.start) ? Math.floor(o.start) : 1;
      const margin = Number.isFinite(o.margin) ? o.margin : 28;
      const total = idx.length + start - 1;
      const color = hexToRgb(rgb, o.color);
      idx.forEach((pi, k) => {
        status.progress(k / idx.length, `Numbering page ${pi + 1}...`);
        const text = tpl.replaceAll('{n}', String(start + k)).replaceAll('{total}', String(total));
        if (!canEncode(font, text)) { throw new Error('The text contains characters the standard PDF fonts can\'t show. Use Latin letters, numbers and punctuation.'); }
        const page = pages[pi];
        const fr = visualFrame(page, degrees);
        const tw = font.widthOfTextAtSize(text, size);
        const th = font.heightAtSize(size, { descender: false });
        const { cx, cy } = anchorCenter(o.pos, fr.W, fr.H, tw, th, margin);
        const p = fr.place(cx, cy, tw, th, 0);
        page.drawText(text, { x: p.x, y: p.y, size, font, color, rotate: p.rotate });
      });
      status.busy('Saving...', 1);
      const bytes = await doc.save({ useObjectStreams: true });
      return [{ name: `${baseName(f.name)}_numbered.pdf`, blob: pdfBlob(bytes), note: `${idx.length} pages numbered` }];
    },
  });
}
