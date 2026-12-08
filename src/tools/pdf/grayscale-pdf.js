import './_pdf2.css';
import { simpleTool, h, field, select, slider, baseName, canvasToBlob, tick } from '../../ui.js';
import { openPdfjs, getPdfLib, renderPage, pdfBlob, pageCount } from '../../lib/pdf.js';

/** Convert canvas pixels to luminance in place. */
function toGray(canvas, contrast = 0) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const k = contrast ? (259 * (contrast + 255)) / (255 * (259 - contrast)) : 1;
  for (let i = 0; i < d.length; i += 4) {
    let y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (contrast) y = Math.max(0, Math.min(255, k * (y - 128) + 128));
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  ctx.putImageData(img, 0, 0);
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Convert to grayscale',
    defaults: { dpi: 150, quality: 85, contrast: 0 },
    options(state) {
      const o = state.opts;
      return h('div', {},
        field('Resolution', select([[100, '100 DPI (smallest)'], [150, '150 DPI (recommended)'], [200, '200 DPI'], [300, '300 DPI (print quality)']], o.dpi, (v) => { o.dpi = +v; })),
        field('Image quality', slider(o.quality, { min: 40, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` })),
        field('Contrast boost', slider(o.contrast, { min: 0, max: 80, step: 5, onChange: (v) => { o.contrast = v; }, format: (v) => (v ? `+${v}` : 'none') })),
        h('p', { class: 'note' }, 'Each page is rendered as a grayscale image, so text in the result is no longer selectable. Use a higher DPI for sharper text.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      const { PDFDocument } = await getPdfLib();
      const src = await openPdfjs(f);
      const out = await PDFDocument.create();
      try {
        for (let i = 1; i <= src.numPages; i++) {
          status.busy(`Converting page ${i} of ${src.numPages}...`, (i - 1) / src.numPages);
          const page = await src.getPage(i);
          const vp = page.getViewport({ scale: 1 }); // size in points, rotation applied
          const canvas = await renderPage(page, o.dpi / 72);
          toGray(canvas, o.contrast);
          const blob = await canvasToBlob(canvas, 'image/jpeg', o.quality / 100);
          const img = await out.embedJpg(await blob.arrayBuffer());
          const p = out.addPage([vp.width, vp.height]);
          p.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
          canvas.width = canvas.height = 0;
          page.cleanup();
          await tick();
        }
      } finally {
        src.destroy();
      }
      status.busy('Saving...', 1);
      const bytes = await out.save();
      return { items: [{ name: `${baseName(f.name)}-grayscale.pdf`, blob: pdfBlob(bytes), note: `${out.getPageCount()} pages` }], originalSize: f.size };
    },
    showOriginalSize: true,
  });
}
