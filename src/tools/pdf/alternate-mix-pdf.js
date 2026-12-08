import './_pdf4.css';
import { simpleTool, h, checkbox, numberInput, field, segmented, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';

/**
 * Interleave page lists. lists: arrays of page indices (already reversed if requested).
 * take: pages taken from each file per turn. onEnd: 'append' (keep going with the files that still have pages) | 'stop'.
 * Returns [{ file, page }].
 */
export function interleave(lists, take = 1, onEnd = 'append') {
  const pos = lists.map(() => 0);
  const out = [];
  for (;;) {
    let any = false;
    for (let f = 0; f < lists.length; f++) {
      if (pos[f] >= lists[f].length) {
        if (onEnd === 'stop') return out;
        continue;
      }
      for (let k = 0; k < take && pos[f] < lists[f].length; k++) { out.push({ file: f, page: lists[f][pos[f]++] }); any = true; }
    }
    if (!any) return out;
  }
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose PDF files',
    dropHint: 'Pick two or more PDFs, e.g. the front-side and back-side scans of a document.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { take: 1, onEnd: 'append', reverse: new Map() },
    actionLabel: 'Mix PDFs',
    options(state) {
      const o = state.opts;
      // Default: reverse the 2nd file is the common duplex-scan case, but only if the user hasn't chosen yet.
      const preview = h('p', { class: 'note' });
      const upd = () => {
        const parts = state.files.map((f, i) => `${i + 1}${o.reverse.get(f) ? '↓' : ''}`);
        preview.textContent = `Order: page 1 of file ${parts[0]}, then ${o.take > 1 ? `${o.take} pages` : 'page 1'} of file ${parts[1]}${state.files.length > 2 ? ', ...' : ''}, then the next pages of each, and so on.`;
      };
      upd();
      return h('div', {},
        group('Reverse page order of', h('div', { class: 'stack' },
          state.files.map((f, i) => checkbox(`File ${i + 1}: ${f.name}`, !!o.reverse.get(f), (v) => { o.reverse.set(f, v); upd(); }))),
        'Tip: when you scan the back sides of a stack, the pages come out last-to-first. Tick that file to fix it.'),
        field('Pages from each file per turn', numberInput(o.take, { min: 1, max: 50, onChange: (v) => { o.take = Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1; upd(); } })),
        group('When a file runs out of pages', segmented([['append', 'Keep adding the rest'], ['stop', 'Stop there']], o.onEnd, (v) => { o.onEnd = v; })),
        preview);
    },
    async run(state, status) {
      const { PDFDocument } = await getPdfLib();
      const o = state.opts;
      const docs = [];
      for (let i = 0; i < state.files.length; i++) {
        status.busy(`Reading ${state.files[i].name}...`, i / state.files.length);
        try { docs.push(await loadPdfLib(state.files[i])); } catch (e) { throw new Error(`${state.files[i].name}: ${e.message}`); }
      }
      const lists = docs.map((d, i) => {
        const idx = d.getPageIndices();
        return o.reverse.get(state.files[i]) ? idx.reverse() : idx;
      });
      const order = interleave(lists, o.take, o.onEnd);
      if (!order.length) throw new Error('No pages to mix.');
      const out = await PDFDocument.create();
      // Copy each file's pages once, then add them in the mixed order.
      const copied = [];
      for (let f = 0; f < docs.length; f++) {
        const need = [...new Set(order.filter((x) => x.file === f).map((x) => x.page))];
        const pages = await out.copyPages(docs[f], need);
        copied.push(new Map(need.map((p, i) => [p, pages[i]])));
      }
      const used = new Set();
      for (const { file, page } of order) {
        let p = copied[file].get(page);
        if (used.has(p)) { [p] = await out.copyPages(docs[file], [page]); }
        used.add(p);
        out.addPage(p);
      }
      status.busy('Saving...', 1);
      const bytes = await out.save({ useObjectStreams: true });
      const dropped = docs.reduce((s, d) => s + d.getPageCount(), 0) - order.length;
      return [{ name: `${baseName(state.files[0].name)}-mixed.pdf`, blob: pdfBlob(bytes), note: `${order.length} pages${dropped > 0 ? ` (${dropped} left out)` : ''}` }];
    },
  });
}
