import './_pdf2.css';
import { simpleTool, h, field, select, baseName, canvasToBlob, readDataURL, tick } from '../../ui.js';
import { openPdfjs, renderPage, pageCount } from '../../lib/pdf.js';

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Convert to PowerPoint',
    defaults: { dpi: 150, format: 'jpeg' },
    options(state) {
      const o = state.opts;
      return h('div', {},
        field('Slide image quality', select([[110, 'Standard (smaller file)'], [150, 'High (recommended)'], [220, 'Very high (large file)']], o.dpi, (v) => { o.dpi = +v; })),
        field('Image format', select([['jpeg', 'JPEG (smaller)'], ['png', 'PNG (sharpest text, larger)']], o.format, (v) => { o.format = v; })),
        h('p', { class: 'note' }, 'Every page becomes one slide showing the page exactly as it looks. The slide size matches the PDF page shape. Text on slides is part of the image and cannot be edited.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      status.busy('Loading PowerPoint engine...');
      const { default: PptxGenJS } = await import('pptxgenjs');
      const src = await openPdfjs(f);
      const numPages = src.numPages;
      const pptx = new PptxGenJS();
      try {
        const first = (await src.getPage(1)).getViewport({ scale: 1 });
        // Slide dimensions in inches (1 pt = 1/72 in). PowerPoint allows 1-56 in; scale large pages down.
        let sw = first.width / 72, sh = first.height / 72;
        const fit = Math.min(1, 56 / Math.max(sw, sh));
        const up = Math.max(1, 1 / Math.min(sw, sh)); // keep at least 1 inch
        sw *= fit * up; sh *= fit * up;
        pptx.defineLayout({ name: 'PDF', width: sw, height: sh });
        pptx.layout = 'PDF';
        pptx.title = baseName(f.name);
        for (let i = 1; i <= src.numPages; i++) {
          status.busy(`Rendering page ${i} of ${src.numPages}...`, (i - 1) / src.numPages);
          const page = await src.getPage(i);
          const vp = page.getViewport({ scale: 1 });
          const canvas = await renderPage(page, o.dpi / 72);
          const blob = await canvasToBlob(canvas, o.format === 'png' ? 'image/png' : 'image/jpeg', 0.9);
          const data = await readDataURL(blob);
          // Fit page into the slide (pages of other sizes are letterboxed and centered).
          const s = Math.min(sw / (vp.width / 72), sh / (vp.height / 72));
          const w = (vp.width / 72) * s, hgt = (vp.height / 72) * s;
          const slide = pptx.addSlide();
          slide.background = { color: 'FFFFFF' };
          slide.addImage({ data, x: (sw - w) / 2, y: (sh - hgt) / 2, w, h: hgt });
          canvas.width = canvas.height = 0;
          page.cleanup();
          await tick();
        }
      } finally {
        src.destroy();
      }
      status.busy('Building PPTX...', 1);
      const blob = await pptx.write({ outputType: 'blob', compression: true });
      const pptxBlob = new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
      return [{ name: `${baseName(f.name)}.pptx`, blob: pptxBlob, note: `${numPages} slides` }];
    },
  });
}
