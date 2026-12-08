import { simpleTool, h, field, segmented, select, slider, input, baseName, parseRanges, canvasToBlob, tick } from '../../ui.js';
import { group } from './_pdf1-place.js';
import { openPdfjs, renderPage, pageCount } from '../../lib/pdf.js';

const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { format: 'jpg', dpi: 150, quality: 0.9, pages: '' },
    options(state) {
      const o = state.opts;
      const q = field('Quality', slider(Math.round(o.quality * 100), { min: 30, max: 100, onChange: (v) => { o.quality = v / 100; }, format: (v) => `${v}%` }));
      q.hidden = o.format === 'png';
      return h('div', {},
        group('Image format', segmented([['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WEBP']], o.format, (v) => { o.format = v; q.hidden = v === 'png'; })),
        field('Resolution', select([[72, '72 DPI (screen, small)'], [150, '150 DPI (standard)'], [200, '200 DPI (high)'], [300, '300 DPI (print)']], o.dpi, (v) => { o.dpi = +v; })),
        q,
        field('Pages', input({ value: o.pages, placeholder: 'All pages (or e.g. 1-3, 7)', oninput: (e) => { o.pages = e.target.value; } })));
    },
    actionLabel: 'Convert to images',
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      const doc = await openPdfjs(f);
      try {
        const idx = o.pages.trim() ? parseRanges(o.pages, doc.numPages) : [...Array(doc.numPages).keys()];
        const type = TYPES[o.format];
        const base = baseName(f.name);
        const pad = String(doc.numPages).length;
        const out = [];
        for (let k = 0; k < idx.length; k++) {
          const i = idx[k];
          status.progress(k / idx.length, `Rendering page ${i + 1} (${k + 1} of ${idx.length})...`);
          await tick();
          const page = await doc.getPage(i + 1);
          const canvas = await renderPage(page, o.dpi / 72);
          page.cleanup();
          const blob = await canvasToBlob(canvas, type, o.format === 'png' ? undefined : o.quality);
          if (blob.type !== type) throw new Error(`Your browser can't create ${o.format.toUpperCase()} images. Choose JPG or PNG instead.`);
          out.push({ name: `${base}-page-${String(i + 1).padStart(pad, '0')}.${o.format}`, blob, note: `${canvas.width}×${canvas.height}` });
          canvas.width = canvas.height = 0;
        }
        return { items: out, zipName: `${base}-images.zip` };
      } finally {
        doc.destroy();
      }
    },
  });
}
