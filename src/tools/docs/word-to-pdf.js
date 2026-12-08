import { simpleTool, h, field, select, segmented, slider, button, baseName, errorMessage } from '../../ui.js';
import { htmlToPdf, printHtml, PAGE_SIZES } from './_docs-htmlpdf.js';
import { docxToHtml } from './_docs-word.js';

export async function mount(root) {
  const cache = new Map(); // File → Promise<{html, messages}>
  const convert = (f) => { if (!cache.has(f)) cache.set(f, docxToHtml(f)); return cache.get(f); };

  const tool = simpleTool(root, {
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose Word documents',
    dropHint: '.docx files. Convert one or many at once.',
    defaults: { page: 'a4', orient: 'portrait', margin: 18, font: 'sans', size: 11 },
    actionLabel: 'Convert to PDF',
    options(state) {
      const o = state.opts;
      const printBtn = button('Print / Save as PDF', async () => {
        const f = state.files[0];
        try {
          printBtn.disabled = true;
          const { html } = await convert(f);
          printHtml(html, { title: baseName(f.name), page: PAGE_SIZES[o.page], marginMm: o.margin, font: o.font, fontSizePt: o.size });
        } catch (e) { tool.status.error(errorMessage(e)); } finally { printBtn.disabled = false; }
      }, { variant: 'secondary', iconName: 'Printer' });
      return h('div', {},
        h('div', { class: 'grid2' },
          field('Page size', select(Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]), o.page, (v) => { o.page = v; })),
          field('Orientation', segmented([['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }))),
        field('Margins', slider(o.margin, { min: 5, max: 40, step: 1, format: (v) => `${v} mm`, onChange: (v) => { o.margin = v; } })),
        h('div', { class: 'grid2' },
          field('Font', select([['sans', 'Sans-serif (Helvetica)'], ['serif', 'Serif (Times)']], o.font, (v) => { o.font = v; })),
          field('Base font size', select([9, 10, 11, 12, 13, 14].map((n) => [n, `${n} pt`]), o.size, (v) => { o.size = +v; }))),
        h('p', { class: 'note' }, 'Text stays selectable and searchable. Complex layouts (text boxes, columns, headers/footers) are simplified. For documents in non-Latin scripts, use ',
          h('strong', {}, 'Print / Save as PDF'), ', which keeps every character.'),
        state.files.length === 1 ? printBtn : null);
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      const warnings = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const pre = state.files.length > 1 ? `(${i + 1}/${state.files.length}) ` : '';
        status.busy(`${pre}Reading ${f.name}...`, i / state.files.length);
        let res;
        try { res = await convert(f); } catch (e) { cache.delete(f); throw e; }
        if (!res.html.trim()) throw new Error(`"${f.name}" has no readable content.`);
        status.busy(`${pre}Laying out pages...`, i / state.files.length);
        const out = await htmlToPdf(res.html, {
          page: PAGE_SIZES[o.page], landscape: o.orient === 'landscape', marginMm: o.margin, font: o.font, fontSizePt: o.size, title: baseName(f.name),
          onProgress: (p) => status.progress((i + p) / state.files.length),
        });
        if (out.unsupported) warnings.push(`${f.name}: ${out.unsupported} character(s) like "${out.samples.join(' ')}" can't be shown with standard PDF fonts and were replaced with "?". Use Print / Save as PDF instead.`);
        items.push({ name: `${baseName(f.name)}.pdf`, blob: out.blob, note: `${out.pages} page${out.pages > 1 ? 's' : ''}` });
      }
      if (warnings.length) setTimeout(() => tool.status.info(warnings.join(' ')), 0);
      return { items, zipName: 'word-to-pdf.zip' };
    },
  });
}
