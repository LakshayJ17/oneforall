import './_pdf1.css';
import './_pdf4.css';
import { h, icon, button, slider, checkbox, results, baseName } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, getPdfjs, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow } from './_pdf2-common.js';
import { group } from './_pdf1-place.js';
import { copyInfo } from './_pdf1-pages.js';

const SIDE = 300; // analysis resolution (long side, px)

/** Fraction of "ink" (non-white) pixels, optionally ignoring a border band (scanner edges / shadows). */
export function inkRatio(img, ignoreEdges) {
  const { width: W, height: H, data } = img;
  const mx = ignoreEdges ? Math.round(W * 0.05) : 0;
  const my = ignoreEdges ? Math.round(H * 0.05) : 0;
  let ink = 0, total = 0;
  for (let y = my; y < H - my; y++) {
    for (let x = mx; x < W - mx; x++) {
      const i = (y * W + x) * 4;
      total++;
      // Darker than light-grey paper counts as ink.
      if (Math.min(data[i], data[i + 1], data[i + 2]) < 225) ink++;
    }
  }
  return total ? ink / total : 0;
}

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF file',
    dropHint: 'Finds empty pages (also in scans) so you can delete them in one go.',
    async onFile(file, area, { reset, status }) {
      const doc = await openPdfjs(file);
      const { OPS } = await getPdfjs();
      const o = { maxInk: 0.15, ignoreEdges: true, keepText: true };
      const pages = []; // { canvas, img, hasText, hasImage, ratio, sel, el }
      let cancelled = false;

      const grid = h('div', { class: 'p1-grid' });
      const count = h('span', { class: 'p1-count' });
      const runBtn = button('Remove selected pages', run, { iconName: 'Trash2', class: 'btn btn-primary btn-lg' });
      const holder = h('div');

      function isBlank(p) {
        if (p.hasText && o.keepText) return false;
        return p.ratio * 100 <= o.maxInk;
      }
      function label(p) {
        const pct = p.ratio * 100;
        return `${pct < 0.01 && pct > 0 ? '<0.01' : pct.toFixed(2)}% ink${p.hasText ? ' · text' : ''}`;
      }
      function sync() {
        for (const p of pages) {
          if (!p.el) continue;
          p.el.classList.toggle('sel', p.sel);
          p.el.setAttribute('aria-pressed', String(p.sel));
          p.tag.classList.toggle('p4-blank', isBlank(p));
        }
        const n = pages.filter((p) => p.sel).length;
        count.textContent = pages.length < doc.numPages ? `Analysing... ${pages.length} of ${doc.numPages}` : `${n} of ${doc.numPages} page${doc.numPages > 1 ? 's' : ''} selected for removal`;
        runBtn.disabled = pages.length < doc.numPages || n === 0 || n === doc.numPages;
        runBtn.title = n === doc.numPages ? 'You can\'t remove every page.' : '';
      }
      function redetect() { for (const p of pages) p.sel = isBlank(p); sync(); }

      const side = h('div', { class: 'panel' },
        group('Maximum ink on a "blank" page', slider(o.maxInk, { min: 0, max: 3, step: 0.05, format: (v) => `${v.toFixed(2)}%`, onChange: (v) => { o.maxInk = v; redetect(); } }),
          'Raise it if blank scanned pages have specks or shadows; lower it if almost-empty pages get caught.'),
        checkbox('Ignore page edges (scanner shadows, punch holes)', o.ignoreEdges, (v) => { o.ignoreEdges = v; for (const p of pages) p.ratio = inkRatio(p.img, v); for (const p of pages) if (p.tag) p.tag.textContent = label(p); redetect(); }),
        checkbox('Never remove pages that contain text', o.keepText, (v) => { o.keepText = v; redetect(); }),
        h('p', { class: 'note' }, 'Detected blank pages are pre-selected (red). Click any page to change it.'),
        h('div', { class: 'run-row' }, runBtn),
        status.el);

      area.replaceChildren(h('div', { class: 'p1-wrap' },
        h('div', { class: 'p1-main' },
          h('div', { class: 'p1-toolbar' },
            button('Select detected blanks', redetect, { variant: 'secondary', class: 'btn btn-secondary btn-sm', iconName: 'ScanSearch' }),
            button('Select none', () => { pages.forEach((p) => { p.sel = false; }); sync(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
            h('span', { class: 'grow' }), count),
          grid),
        h('div', { class: 'p1-side' }, side)), holder);

      status.busy('Analysing pages...', 0);
      for (let i = 1; i <= doc.numPages && !cancelled; i++) {
        status.progress((i - 1) / doc.numPages, `Analysing page ${i} of ${doc.numPages}...`);
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const scale = SIDE / Math.max(vp.width, vp.height);
        const v = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(v.width));
        canvas.height = Math.max(1, Math.round(v.height));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: v }).promise;
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const tc = await page.getTextContent();
        const hasText = tc.items.some((it) => it.str && it.str.trim());
        let hasImage = false;
        try {
          const ops = await page.getOperatorList();
          hasImage = ops.fnArray.some((fn) => fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageXObjectRepeat || fn === OPS.paintInlineImageXObjectGroup);
        } catch { /* ignore */ }
        page.cleanup();
        const p = { canvas, img, hasText, hasImage, ratio: inkRatio(img, o.ignoreEdges), sel: false };
        p.sel = isBlank(p);
        p.tag = h('span', { class: 'p4-ink' }, label(p));
        p.el = h('div', {
          class: 'p1-thumb p1-remove', tabindex: 0, role: 'button', 'aria-pressed': 'false', title: `Page ${i}`,
          onclick: () => { p.sel = !p.sel; sync(); },
          onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); p.sel = !p.sel; sync(); } },
        }, h('span', { class: 'p1-check' }, icon('X', 14)), h('div', { class: 'p1-canvas' }, canvas), h('div', { class: 'p1-label' }, `Page ${i}`), p.tag);
        pages.push(p);
        grid.append(p.el);
        sync();
      }
      status.clear();
      sync();

      async function run() {
        const remove = new Set(pages.map((p, i) => (p.sel ? i : -1)).filter((i) => i >= 0));
        runBtn.disabled = true;
        status.busy('Removing pages...');
        try {
          const { PDFDocument } = await getPdfLib();
          const src = await loadPdfLib(file);
          const keep = src.getPageIndices().filter((i) => !remove.has(i));
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, keep);
          copied.forEach((pg) => out.addPage(pg));
          copyInfo(src, out);
          const bytes = await out.save({ useObjectStreams: true });
          status.clear();
          const res = results([{ name: `${baseName(file.name)}-no-blanks.pdf`, blob: pdfBlob(bytes), note: `${keep.length} pages kept, ${remove.size} removed` }], { onReset: reset });
          holder.replaceChildren(res);
          res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch (e) {
          console.warn(e);
          status.error(e.message || String(e));
        } finally { sync(); }
      }

      return () => { cancelled = true; doc.destroy(); };
    },
  });
}
