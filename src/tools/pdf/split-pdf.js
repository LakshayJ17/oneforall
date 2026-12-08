import { simpleTool, h, field, input, numberInput, segmented, baseName, parseRangeGroups, checkbox } from '../../ui.js';
import { group } from './_pdf1-place.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';

const label = (g) => (g.length === 1 ? `${g[0] + 1}` : `${g[0] + 1}-${g[g.length - 1] + 1}`);
const isContiguous = (g) => g.every((v, i) => i === 0 || v === g[i - 1] + 1);

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { mode: 'ranges', ranges: '', every: 2, mergeOut: false },
    async onFiles(state) {
      state.total = await pageCount(state.files[0]);
      if (state.total && !state.opts.ranges) {
        const half = Math.ceil(state.total / 2);
        state.opts.ranges = state.total > 1 ? `1-${half}, ${half + 1}-${state.total}`.replace(/(\d+)-\1(?!\d)/g, '$1') : '1';
      }
    },
    options(state) {
      const o = state.opts;
      const total = state.total;
      const preview = h('p', { class: 'note' });
      const update = () => {
        try {
          const groups = makeGroups(o, total);
          preview.textContent = `${groups.length} PDF${groups.length > 1 ? 's' : ''} will be created: ${groups.slice(0, 6).map((g) => `pages ${label(g)}`).join(', ')}${groups.length > 6 ? ', ...' : ''}`;
          preview.classList.remove('warn');
        } catch (e) { preview.textContent = e.message; preview.classList.add('warn'); }
      };
      const body = h('div', { class: 'stack' });
      const renderBody = () => {
        if (o.mode === 'ranges') {
          body.replaceChildren(
            field('Page ranges', input({ value: o.ranges, placeholder: 'e.g. 1-3, 4-6, 7', oninput: (e) => { o.ranges = e.target.value; update(); } }),
              'Each comma-separated range becomes its own PDF.'),
            checkbox('Merge all ranges into one PDF', o.mergeOut, (v) => { o.mergeOut = v; update(); }));
        } else if (o.mode === 'every') {
          body.replaceChildren(field('Pages per file', numberInput(o.every, { min: 1, max: total || 9999, onChange: (v) => { o.every = v; update(); } })));
        } else {
          body.replaceChildren(h('p', { class: 'muted small' }, `Every page becomes a separate PDF${total ? ` (${total} files)` : ''}.`));
        }
        update();
      };
      renderBody();
      return h('div', {},
        group('Split mode', segmented([['ranges', 'By ranges'], ['every', 'Every N pages'], ['each', 'Every page']], o.mode, (v) => { o.mode = v; renderBody(); })),
        body, preview);
    },
    actionLabel: 'Split PDF',
    async run(state, status) {
      const f = state.files[0];
      const src = await loadPdfLib(f);
      const total = src.getPageCount();
      const groups = makeGroups(state.opts, total);
      const { PDFDocument } = await getPdfLib();
      const base = baseName(f.name);
      const out = [];
      for (let i = 0; i < groups.length; i++) {
        status.progress(i / groups.length, `Creating file ${i + 1} of ${groups.length}...`);
        const doc = await PDFDocument.create();
        const pages = await doc.copyPages(src, groups[i]);
        pages.forEach((p) => doc.addPage(p));
        const bytes = await doc.save({ useObjectStreams: true });
        const lbl = isContiguous(groups[i]) ? label(groups[i]) : `part-${i + 1}`;
        out.push({ name: groups.length === 1 && state.opts.mergeOut ? `${base}_selected.pdf` : `${base}_${groups[i].length === 1 ? 'page' : 'pages'}-${lbl}.pdf`, blob: pdfBlob(bytes), note: `${groups[i].length} page${groups[i].length > 1 ? 's' : ''}` });
      }
      return { items: out, zipName: `${base}_split.zip` };
    },
  });
}

function makeGroups(o, total) {
  if (!total) throw new Error('Could not read the number of pages in this PDF.');
  if (o.mode === 'each') return Array.from({ length: total }, (_, i) => [i]);
  if (o.mode === 'every') {
    const n = Math.floor(o.every);
    if (!Number.isFinite(n) || n < 1) throw new Error('Enter how many pages each file should have.');
    const groups = [];
    for (let i = 0; i < total; i += n) groups.push(Array.from({ length: Math.min(n, total - i) }, (_, k) => i + k));
    return groups;
  }
  const groups = parseRangeGroups(o.ranges, total);
  if (!groups.length) throw new Error('Enter at least one page range.');
  return o.mergeOut ? [groups.flat()] : groups;
}
