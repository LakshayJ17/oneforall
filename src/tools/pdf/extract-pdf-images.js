import './_pdf4.css';
import { simpleTool, h, field, select, segmented, slider, input, numberInput, checkbox, parseRanges, baseName, canvasToBlob } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, getPdfjs, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { getImageObj, imageDataToCanvas } from './_pdf4-common.js';

/**
 * Find JPEG images stored "as is" in the PDF (DCTDecode only, RGB/Gray, no masks): these can be saved
 * byte-for-byte, without re-encoding. Returns [{ w, h, bytes }].
 */
async function jpegCandidates(file) {
  const lib = await getPdfLib();
  const { PDFRawStream, PDFName, PDFArray, PDFNumber, PDFDict } = lib;
  let doc;
  try { doc = await loadPdfLib(file); } catch { return []; }
  const N = (s) => PDFName.of(s);
  const out = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (d.lookup(N('Subtype')) !== N('Image')) continue;
    let filter = d.lookup(N('Filter'));
    if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : null;
    if (filter !== N('DCTDecode')) continue;
    if (d.has(N('SMask')) || d.has(N('Mask')) || d.has(N('Decode'))) continue;
    const bpc = d.lookup(N('BitsPerComponent'));
    if (bpc instanceof PDFNumber && bpc.asNumber() !== 8) continue;
    let cs = d.lookup(N('ColorSpace'));
    let ok = false;
    if (cs === N('DeviceRGB') || cs === N('DeviceGray')) ok = true;
    else if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) {
      const icc = cs.lookup(1);
      const n = icc && (icc.dict || icc) instanceof PDFDict ? (icc.dict || icc).lookup(N('N')) : null;
      ok = n instanceof PDFNumber && (n.asNumber() === 3 || n.asNumber() === 1);
    }
    if (!ok) continue;
    const w = d.lookup(N('Width')), hh = d.lookup(N('Height'));
    if (!(w instanceof PDFNumber) || !(hh instanceof PDFNumber)) continue;
    const bytes = obj.contents;
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) continue;
    out.push({ w: w.asNumber(), h: hh.asNumber(), bytes });
  }
  return out;
}

/** 16×16 RGB fingerprint of a drawable, for comparing two decodes of the same picture. */
function tiny(src) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 16, 16);
  ctx.drawImage(src, 0, 0, 16, 16);
  return ctx.getImageData(0, 0, 16, 16).data;
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };

/** Cheap content hash of a canvas (dimensions + sampled pixels), for de-duplication. */
function hashCanvas(c) {
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const { width: W, height: H } = c;
  const d = ctx.getImageData(0, 0, W, H).data;
  let hsh = 2166136261;
  const step = Math.max(1, Math.floor((W * H) / 4096));
  for (let i = 0; i < W * H; i += step) { for (let k = 0; k < 4; k++) { hsh ^= d[i * 4 + k]; hsh = Math.imul(hsh, 16777619); } }
  return `${W}x${H}:${(hsh >>> 0).toString(16)}`;
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'Saves the pictures embedded in the PDF at their original resolution.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { format: 'original', quality: 0.92, min: 32, dedupe: true, pages: '' },
    actionLabel: 'Extract images',
    options(state) {
      const o = state.opts;
      const q = h('div', { hidden: o.format !== 'jpg' }, field('JPG quality', slider(o.quality, { min: 0.5, max: 1, step: 0.01, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => { o.quality = v; } })));
      return h('div', {},
        group('Save as', segmented([['original', 'Original (best)'], ['png', 'All PNG'], ['jpg', 'All JPG']], o.format, (v) => { o.format = v; q.hidden = v !== 'jpg'; }),
          'Original keeps JPEG photos byte-for-byte; other images are saved as lossless PNG (with transparency).'),
        q,
        field('Skip images smaller than (px)', numberInput(o.min, { min: 1, max: 2000, onChange: (v) => { o.min = Number.isFinite(v) && v >= 1 ? v : 1; } }), 'Filters out tiny icons, bullets and lines.'),
        checkbox('Skip duplicates (e.g. a logo repeated on every page)', o.dedupe, (v) => { o.dedupe = v; }),
        field('Pages', input({ value: o.pages, placeholder: 'All pages', oninput: (e) => { o.pages = e.target.value; } }), 'Leave empty for all pages, or e.g. 1-3, 7.'));
    },
    async run(state, status) {
      const o = state.opts;
      const f = state.files[0];
      const { OPS } = await getPdfjs();
      status.busy('Opening PDF...');
      const doc = await openPdfjs(f);
      const items = [];
      try {
        const idx = o.pages.trim() ? parseRanges(o.pages, doc.numPages) : [...Array(doc.numPages).keys()];
        const cands = o.format === 'original' ? await jpegCandidates(f) : [];
        const candTiny = new Map();
        const seen = new Set();
        let skippedSmall = 0, skippedDup = 0, n = 0;
        for (let k = 0; k < idx.length; k++) {
          const pno = idx[k] + 1;
          status.progress(k / idx.length, `Scanning page ${pno} (${k + 1} of ${idx.length})... ${items.length} image${items.length === 1 ? '' : 's'} found`);
          const page = await doc.getPage(pno);
          const ops = await page.getOperatorList();
          let onPage = 0;
          for (let i = 0; i < ops.fnArray.length; i++) {
            const fn = ops.fnArray[i];
            const args = ops.argsArray[i];
            let img = null, id = null;
            if (fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat) { id = args[0]; img = await getImageObj(page, id); } else if (fn === OPS.paintInlineImageXObject || fn === OPS.paintInlineImageXObjectGroup) img = args[0];
            if (!img || !img.width || !img.height) continue;
            if (img.width < o.min || img.height < o.min) { skippedSmall++; continue; }
            if (o.dedupe && id && id.startsWith('g_') && seen.has(id)) { skippedDup++; continue; }
            const canvas = imageDataToCanvas(img);
            if (!canvas) continue;
            const key = hashCanvas(canvas);
            if (o.dedupe && seen.has(key)) { skippedDup++; continue; }
            seen.add(key);
            if (id) seen.add(id);
            onPage++;
            n++;
            const base = `${baseName(f.name)}-p${pno}-${onPage}`;
            let blob = null, note = `${img.width} × ${img.height}`;
            if (o.format === 'original') {
              // Lossless passthrough when this picture is a plain JPEG inside the PDF.
              for (const c of cands.filter((x) => x.w === img.width && x.h === img.height)) {
                if (!candTiny.has(c)) {
                  try { const bmp = await createImageBitmap(new Blob([c.bytes], { type: 'image/jpeg' })); candTiny.set(c, tiny(bmp)); bmp.close(); } catch { candTiny.set(c, null); }
                }
                const t = candTiny.get(c);
                if (t && diff(t, tiny(canvas)) < 12) { blob = new Blob([c.bytes], { type: 'image/jpeg' }); note += ' · original JPEG'; break; }
              }
              if (!blob) blob = await canvasToBlob(canvas, 'image/png');
            } else if (o.format === 'jpg') {
              const flat = document.createElement('canvas');
              flat.width = canvas.width; flat.height = canvas.height;
              const fx = flat.getContext('2d');
              fx.fillStyle = '#fff'; fx.fillRect(0, 0, flat.width, flat.height); fx.drawImage(canvas, 0, 0);
              blob = await canvasToBlob(flat, 'image/jpeg', o.quality);
            } else blob = await canvasToBlob(canvas, 'image/png');
            const ext = blob.type === 'image/jpeg' ? 'jpg' : 'png';
            items.push({ name: `${base}.${ext}`, blob, note });
            canvas.width = canvas.height = 1;
          }
          page.cleanup();
        }
        if (!items.length) {
          const why = skippedSmall ? ` (${skippedSmall} smaller than ${o.min}px were skipped)` : '';
          throw new Error(`No images found in ${o.pages.trim() ? 'those pages' : 'this PDF'}${why}. Text and vector drawings are not images. Use PDF to JPG to capture whole pages.`);
        }
        const extra = [skippedDup ? `${skippedDup} duplicate${skippedDup > 1 ? 's' : ''} skipped` : '', skippedSmall ? `${skippedSmall} tiny image${skippedSmall > 1 ? 's' : ''} skipped` : ''].filter(Boolean).join(', ');
        return { items, zipName: `${baseName(f.name)}-images.zip`, title: `${items.length} image${items.length > 1 ? 's' : ''} extracted${extra ? ` (${extra})` : ''}` };
      } finally {
        doc.destroy();
      }
    },
  });
}
