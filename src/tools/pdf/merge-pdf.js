import { simpleTool, h } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose PDF files',
    dropHint: 'Select two or more PDFs. Drag to set the order.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Merge PDFs',
    options: () => h('div', {}, h('p', { class: 'note' }, 'Files are merged top to bottom. Drag them or use the arrows to change the order.')),
    async run(state, status) {
      const { PDFDocument } = await getPdfLib();
      const out = await PDFDocument.create();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Adding ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        let src;
        try { src = await loadPdfLib(f); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      }
      status.busy('Saving...', 1);
      const bytes = await out.save();
      return [{ name: 'merged.pdf', blob: pdfBlob(bytes), note: `${out.getPageCount()} pages` }];
    },
  });
}
