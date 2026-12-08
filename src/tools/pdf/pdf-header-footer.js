// Header & Footer: left/center/right text with tokens, page range, Bates numbering.
import { h, simpleTool, field, select, checkbox, input, numberInput, colorInput, parseRanges, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { drawInVisibleFrame, fontCache, drawTextBlock, FONT_OPTIONS } from './_pdf3-common.js';

const SLOTS = ['hl', 'hc', 'hr', 'fl', 'fc', 'fr'];

export async function mount(root) {
  const tool = simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose PDF files',
    dropHint: 'Add headers and footers to one or more PDFs.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: {
      hl: '{filename}', hc: '', hr: '{date}', fl: '', fc: 'Page {page} of {total}', fr: '',
      font: 'Helvetica', size: 9, color: '#333333', margin: 28, range: '', skipFirst: false, start: 1,
      bates: false, batesPrefix: 'ABC', batesDigits: 6, batesStart: 1,
    },
    actionLabel: 'Add header & footer',
    options: (state) => {
      const o = state.opts;
      const preview = h('div', { class: 'p3-hf-preview', 'aria-hidden': 'true' });
      const drawPreview = () => {
        const ctx = { page: 1, total: 12, filename: state.files[0] ? baseName(state.files[0].name) : 'document', bates: o.bates ? batesLabel(o, 0) : '' };
        const row = (keys, pos) => h('div', { class: 'p3-hf-row', style: pos }, keys.map((k) => h('span', { style: { color: o.color, fontFamily: o.font.startsWith('Times') ? 'Times, serif' : o.font.startsWith('Courier') ? 'Courier, monospace' : 'Helvetica, Arial, sans-serif', fontWeight: /Bold/.test(o.font) ? 700 : 400 } }, fill(o[k], ctx))));
        preview.replaceChildren(row(['hl', 'hc', 'hr'], { top: '4%' }), h('div', { class: 'p3-hf-lines' }), row(['fl', 'fc', 'fr'], { bottom: '4%' }));
      };
      const slot = (k, label) => field(label, input({ value: o[k], placeholder: '-', oninput: (e) => { o[k] = e.target.value; drawPreview(); } }));
      drawPreview();
      return h('div', {},
        h('strong', {}, 'Header'),
        h('div', { class: 'p3-hf-grid' }, slot('hl', 'Left'), slot('hc', 'Center'), slot('hr', 'Right')),
        h('strong', {}, 'Footer'),
        h('div', { class: 'p3-hf-grid' }, slot('fl', 'Left'), slot('fc', 'Center'), slot('fr', 'Right')),
        h('p', { class: 'field-hint' }, 'Tokens: {page}, {total}, {date}, {time}, {filename}', o.bates ? ', {bates}' : '', '. Leave a box empty to skip it.'),
        preview,
        h('div', { class: 'grid2' },
          field('Font', select(FONT_OPTIONS, o.font, (v) => { o.font = v; drawPreview(); })),
          field('Size (pt)', numberInput(o.size, { min: 5, max: 36, step: 0.5, onChange: (v) => { o.size = v || 9; } }))),
        h('div', { class: 'grid2' },
          field('Color', colorInput(o.color, (v) => { o.color = v; drawPreview(); })),
          field('Distance from edge (pt)', numberInput(o.margin, { min: 4, max: 144, step: 1, onChange: (v) => { o.margin = v || 28; } }), '72 pt = 1 inch')),
        h('div', { class: 'grid2' },
          field('Pages', input({ value: o.range, placeholder: 'All pages, or e.g. 2-10', oninput: (e) => { o.range = e.target.value; } })),
          field('First page number', numberInput(o.start, { min: 0, max: 100000, onChange: (v) => { o.start = Number.isFinite(v) ? v : 1; } }))),
        checkbox('Skip the first page (cover)', o.skipFirst, (v) => { o.skipFirst = v; }),
        checkbox('Bates numbering ({bates})', o.bates, (v) => { o.bates = v; if (v && !SLOTS.some((k) => o[k].includes('{bates}'))) o.fr = '{bates}'; refresh(); }),
        o.bates ? h('div', { class: 'grid3' },
          field('Prefix', input({ value: o.batesPrefix, oninput: (e) => { o.batesPrefix = e.target.value; drawPreview(); } })),
          field('Digits', numberInput(o.batesDigits, { min: 1, max: 12, onChange: (v) => { o.batesDigits = v || 6; drawPreview(); } })),
          field('Start at', numberInput(o.batesStart, { min: 0, onChange: (v) => { o.batesStart = Number.isFinite(v) ? v : 1; drawPreview(); } }))) : null,
        o.bates && state.files.length > 1 ? h('p', { class: 'field-hint' }, 'Bates numbers continue across files in the order shown.') : null);

      // Rebuild the panel so the Bates fields appear/disappear.
      function refresh() { tool.rerender(); }
    },
    async run(state, status) {
      const o = state.opts;
      if (!SLOTS.some((k) => o[k].trim())) throw new Error('Type some header or footer text first.');
      const lib = await getPdfLib();
      const items = [];
      let batesN = 0;
      const now = new Date();
      for (let fi = 0; fi < state.files.length; fi++) {
        const file = state.files[fi];
        status.busy(`Stamping ${file.name}...`, fi / state.files.length);
        const pdf = await loadPdfLib(file).catch((e) => { throw new Error(`${file.name}: ${e.message}`); });
        const pages = pdf.getPages();
        const total = pages.length;
        let idx = o.range.trim() ? parseRanges(o.range, total) : pages.map((_, i) => i);
        if (o.skipFirst) idx = idx.filter((i) => i !== 0);
        const getFont = fontCache(lib, pdf);
        for (const i of idx) {
          const page = pages[i];
          const ctx = { page: i + o.start, total: total + o.start - 1, filename: baseName(file.name), now, bates: o.bates ? batesLabel(o, batesN) : '' };
          await drawInVisibleFrame(lib, page, async ({ W, H }) => {
            const m = o.margin;
            const rows = [['h', m], ['f', H - m - o.size * 1.05]];
            for (const [r, top] of rows) {
              for (const [k, align, x] of [[`${r}l`, 'left', m], [`${r}c`, 'center', W / 2], [`${r}r`, 'right', W - m]]) {
                const text = fill(o[k], ctx);
                if (!text.trim()) continue;
                await drawTextBlock(lib, pdf, page, getFont, { text: text.replace(/\r?\n/g, ' '), x, top, H, size: o.size, fontKey: o.font, color: o.color, align });
              }
            }
          });
          batesN++;
        }
        const bytes = await pdf.save();
        items.push({ name: `${baseName(file.name)}-stamped.pdf`, blob: pdfBlob(bytes), note: `${idx.length} of ${total} pages stamped` });
      }
      return { items, zipName: 'stamped-pdfs.zip' };
    },
  });
  return undefined;
}

function batesLabel(o, n) {
  return `${o.batesPrefix || ''}${String((o.batesStart || 0) + n).padStart(o.batesDigits || 6, '0')}`;
}

function fill(tpl, ctx) {
  const now = ctx.now || new Date();
  return String(tpl || '')
    .replace(/\{page\}/g, String(ctx.page))
    .replace(/\{total\}/g, String(ctx.total))
    .replace(/\{date\}/g, now.toLocaleDateString())
    .replace(/\{time\}/g, now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
    .replace(/\{filename\}/g, ctx.filename || '')
    .replace(/\{bates\}/g, ctx.bates || '');
}
