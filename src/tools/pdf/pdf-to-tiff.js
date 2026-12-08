import './_pdf4.css';
import { simpleTool, h, field, select, segmented, checkbox, input, parseRanges, baseName, formatBytes } from '../../ui.js';
import { openPdfjs, renderPage, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { fromRGBA, encodeTiff } from './_pdf4-tiff.js';

const tiffBlob = (u8) => new Blob([u8], { type: 'image/tiff' });

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'Creates a multi-page TIFF (or one TIFF per page).',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { dpi: 200, mode: 'rgb', dither: false, comp: 'lzw', pages: '', split: false, n: 0 },
    async onFiles(state) { state.opts.n = (await pageCount(state.files[0])) || 0; },
    actionLabel: 'Convert to TIFF',
    options(state) {
      const o = state.opts;
      const est = h('p', { class: 'field-hint' });
      const ditherBox = checkbox('Dither (better for photos and shading)', o.dither, (v) => { o.dither = v; });
      ditherBox.hidden = o.mode !== 'bw';
      const compOpts = () => (o.mode === 'bw'
        ? [['lzw', 'LZW (most compatible)'], ['packbits', 'PackBits'], ['deflate', 'Deflate / ZIP (smaller)'], ['none', 'None (largest)']]
        : [['lzw', 'LZW (most compatible)'], ['deflate', 'Deflate / ZIP (smaller)'], ['none', 'None (largest)']]);
      const compWrap = h('div');
      const drawComp = () => {
        if (o.mode !== 'bw' && o.comp === 'packbits') o.comp = 'lzw';
        compWrap.replaceChildren(field('Compression', select(compOpts(), o.comp, (v) => { o.comp = v; })));
      };
      const upd = () => {
        const a4px = (8.27 * o.dpi) * (11.69 * o.dpi);
        const bpp = o.mode === 'rgb' ? 3 : o.mode === 'gray' ? 1 : 1 / 8;
        est.textContent = `About ${Math.round(8.27 * o.dpi)} × ${Math.round(11.69 * o.dpi)} px per A4 page · up to ${formatBytes(a4px * bpp)} per page before compression.`;
      };
      drawComp(); upd();
      return h('div', {},
        group('Colour', segmented([['rgb', 'Colour'], ['gray', 'Grayscale'], ['bw', 'Black & white (1-bit)']], o.mode, (v) => { o.mode = v; ditherBox.hidden = v !== 'bw'; drawComp(); upd(); })),
        ditherBox,
        field('Resolution', select([[96, '96 DPI (screen)'], [150, '150 DPI'], [200, '200 DPI (fax / archive)'], [300, '300 DPI (print)'], [400, '400 DPI'], [600, '600 DPI (B&W documents)']], o.dpi, (v) => { o.dpi = +v; upd(); })),
        est,
        compWrap,
        field('Pages', input({ value: o.pages, placeholder: `All pages${o.n ? ` (1-${o.n})` : ''}`, oninput: (e) => { o.pages = e.target.value; } }), 'Leave empty for all pages, or type e.g. 1-3, 5.'),
        checkbox('Save each page as a separate TIFF', o.split, (v) => { o.split = v; }));
    },
    async run(state, status) {
      const o = state.opts;
      const f = state.files[0];
      status.busy('Opening PDF...');
      const doc = await openPdfjs(f);
      try {
        const idx = o.pages.trim() ? parseRanges(o.pages, doc.numPages, { keepOrder: true }) : [...Array(doc.numPages).keys()];
        if (o.mode === 'rgb' && o.dpi >= 400 && idx.length > 20) throw new Error('That many colour pages at this resolution may not fit in memory. Choose 300 DPI or lower, fewer pages, or grayscale.');
        const pages = [];
        const items = [];
        for (let k = 0; k < idx.length; k++) {
          const i = idx[k];
          status.progress(k / idx.length, `Rendering page ${i + 1} (${k + 1} of ${idx.length})...`);
          const page = await doc.getPage(i + 1);
          const canvas = await renderPage(page, o.dpi / 72, { maxPixels: 80_000_000 });
          page.cleanup();
          const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          // If the canvas had to be capped, record the effective DPI so the physical size stays right.
          const vp = page.getViewport({ scale: 1 });
          const effDpi = (canvas.width / vp.width) * 72;
          const pg = fromRGBA(rgba, canvas.width, canvas.height, o.mode, { dither: o.dither });
          pg.dpi = Math.abs(effDpi - o.dpi) / o.dpi < 0.01 ? o.dpi : effDpi; // only differs if the page had to be capped
          canvas.width = canvas.height = 1; // free memory
          if (o.split) {
            const bytes = await encodeTiff([pg], o.comp);
            items.push({ name: `${baseName(f.name)}-page-${i + 1}.tif`, blob: tiffBlob(bytes), note: `${pg.width} × ${pg.height}`, preview: false });
          } else pages.push(pg);
        }
        if (!o.split) {
          status.busy('Encoding TIFF...', 1);
          const bytes = await encodeTiff(pages, o.comp);
          items.push({ name: `${baseName(f.name)}.tif`, blob: tiffBlob(bytes), note: `${pages.length} page${pages.length > 1 ? 's' : ''} · ${Math.round(o.dpi)} DPI`, preview: false });
        }
        return { items, zipName: `${baseName(f.name)}-tiff.zip` };
      } finally {
        doc.destroy();
      }
    },
  });
}
