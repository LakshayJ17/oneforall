// Flatten PDF: merge form fields and annotations into the page content.
import { h, simpleTool, segmented, checkbox, select, field, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, openPdfjs, pdfBlob, pageCount } from '../../lib/pdf.js';
import { renderPdfjsPage, canvasBytes, copyInfo } from './_pdf3-common.js';
import { group } from './_pdf1-place.js';

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose PDF files',
    dropHint: 'Lock form fields, comments, stamps and drawings into the page.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { mode: 'vector', keepLinks: true, dpi: 200 },
    actionLabel: 'Flatten PDF',
    options: (state) => {
      const o = state.opts;
      const explain = h('p', { class: 'note' });
      const extra = h('div', { class: 'stack' });
      const draw = () => {
        explain.textContent = o.mode === 'vector'
          ? 'Merges each field and annotation\'s own appearance into the page. Text stays sharp and selectable, and the file stays small. Annotations without a stored appearance are removed.'
          : 'Re-renders every page exactly as it looks on screen into an image. Guaranteed to look the same everywhere, but text is no longer selectable and the file may be larger.';
        extra.replaceChildren(...(o.mode === 'vector'
          ? [checkbox('Keep clickable links', o.keepLinks, (v) => { o.keepLinks = v; })]
          : [field('Image quality', select([[150, '150 DPI'], [200, '200 DPI (recommended)'], [300, '300 DPI']], o.dpi, (v) => { o.dpi = +v; }))]));
      };
      draw();
      return h('div', {},
        group('Method', segmented([['vector', 'Merge appearances (recommended)'], ['raster', 'Rasterize pages']], o.mode, (v) => { o.mode = v; draw(); })),
        explain, extra);
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let fi = 0; fi < state.files.length; fi++) {
        const file = state.files[fi];
        const prefix = state.files.length > 1 ? `${file.name}: ` : '';
        status.busy(`${prefix}flattening...`, fi / state.files.length);
        let bytes, note;
        try {
          if (o.mode === 'vector') ({ bytes, note } = await flattenVector(file, o));
          else ({ bytes, note } = await flattenRaster(file, o, (f) => status.progress((fi + f) / state.files.length, `${prefix}rendering pages...`)));
        } catch (e) { throw new Error(`${file.name}: ${e.message}`); }
        items.push({ name: `${baseName(file.name)}-flattened.pdf`, blob: pdfBlob(bytes), note });
      }
      return { items, zipName: 'flattened-pdfs.zip' };
    },
  });
}

async function flattenVector(file, o) {
  const lib = await getPdfLib();
  const { PDFName, PDFDict, PDFArray, PDFRef, PDFStream, PDFNumber, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject } = lib;
  const pdf = await loadPdfLib(file);
  let fields = 0;
  try {
    const form = pdf.getForm();
    fields = form.getFields().length;
    if (fields) form.flatten();
  } catch (e) { console.warn('form flatten', e); }

  const num = (x) => (x instanceof PDFNumber ? x.asNumber() : Number(x && x.asNumber ? x.asNumber() : x));
  let merged = 0;
  let dropped = 0;
  let kept = 0;
  for (const page of pdf.getPages()) {
    const annots = page.node.Annots && page.node.Annots();
    if (!annots) continue;
    const refs = [];
    for (let i = 0; i < annots.size(); i++) refs.push(annots.get(i));
    for (const ref of refs) {
      const dict = ref instanceof PDFRef ? pdf.context.lookup(ref) : ref;
      if (!(dict instanceof PDFDict)) continue;
      const sub = dict.get(PDFName.of('Subtype'));
      const subtype = sub ? sub.asString().replace(/^\//, '') : '';
      const flags = dict.get(PDFName.of('F')) ? num(dict.get(PDFName.of('F'))) : 0;
      const remove = () => { if (ref instanceof PDFRef) page.node.removeAnnot(ref); else removeDirect(page, dict, PDFName, PDFArray); };
      if (subtype === 'Link' && o.keepLinks) { kept++; continue; }
      if (subtype === 'Popup' || (flags & 2) || (flags & 32)) { remove(); dropped++; continue; }
      // Normal appearance: a stream, or a dict of states chosen by /AS.
      const ap = dict.lookup(PDFName.of('AP'));
      let nRef = ap instanceof PDFDict ? ap.get(PDFName.of('N')) : null;
      let nObj = nRef instanceof PDFRef ? pdf.context.lookup(nRef) : nRef;
      if (nObj instanceof PDFDict && !(nObj instanceof PDFStream)) {
        const as = dict.get(PDFName.of('AS'));
        nRef = as ? nObj.get(as) : null;
        nObj = nRef instanceof PDFRef ? pdf.context.lookup(nRef) : nRef;
      }
      const rect = dict.lookup(PDFName.of('Rect'));
      if (!(nObj instanceof PDFStream) || !(rect instanceof PDFArray) || !(nRef instanceof PDFRef)) { remove(); dropped++; continue; }
      const [rx0, ry0, rx1, ry1] = [0, 1, 2, 3].map((k) => num(rect.lookup(k)));
      const bboxArr = nObj.dict.lookup(PDFName.of('BBox'));
      const mArr = nObj.dict.lookup(PDFName.of('Matrix'));
      const bb = bboxArr instanceof PDFArray ? [0, 1, 2, 3].map((k) => num(bboxArr.lookup(k))) : [0, 0, rx1 - rx0, ry1 - ry0];
      const m = mArr instanceof PDFArray ? [0, 1, 2, 3, 4, 5].map((k) => num(mArr.lookup(k))) : [1, 0, 0, 1, 0, 0];
      // Transformed bounding box of BBox under Matrix (PDF spec 12.5.5).
      const pts = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[0], bb[3]], [bb[2], bb[3]]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
      const tx0 = Math.min(...pts.map((p) => p[0])); const tx1 = Math.max(...pts.map((p) => p[0]));
      const ty0 = Math.min(...pts.map((p) => p[1])); const ty1 = Math.max(...pts.map((p) => p[1]));
      const x0 = Math.min(rx0, rx1); const y0 = Math.min(ry0, ry1);
      const sx = tx1 - tx0 ? Math.abs(rx1 - rx0) / (tx1 - tx0) : 1;
      const sy = ty1 - ty0 ? Math.abs(ry1 - ry0) / (ty1 - ty0) : 1;
      const name = page.node.newXObject('FlatAnnot', nRef);
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx, 0, 0, sy, x0 - sx * tx0, y0 - sy * ty0), drawObject(name), popGraphicsState());
      remove();
      merged++;
    }
  }
  // Drop an empty AcroForm and NeedAppearances leftovers.
  try { pdf.catalog.delete(PDFName.of('AcroForm')); } catch { /* ignore */ }
  // updateFieldAppearances would recreate the (now empty) AcroForm.
  const bytes = await pdf.save({ updateFieldAppearances: false });
  const parts = [];
  if (fields) parts.push(`${fields} field${fields === 1 ? '' : 's'}`);
  if (merged) parts.push(`${merged} annotation${merged === 1 ? '' : 's'} merged`);
  if (dropped) parts.push(`${dropped} without appearance removed`);
  if (kept) parts.push(`${kept} link${kept === 1 ? '' : 's'} kept`);
  return { bytes, note: parts.join(', ') || 'nothing to flatten' };
}

function removeDirect(page, dict, PDFName, PDFArray) {
  const arr = page.node.lookup(PDFName.of('Annots'), PDFArray);
  if (!arr) return;
  for (let i = 0; i < arr.size(); i++) if (arr.get(i) === dict) { arr.remove(i); return; }
}

async function flattenRaster(file, o, onProgress) {
  const lib = await getPdfLib();
  const src = await loadPdfLib(file);
  const doc = await openPdfjs(file);
  try {
    const out = await lib.PDFDocument.create();
    copyInfo(src, out);
    const scale = o.dpi / 72;
    for (let i = 1; i <= doc.numPages; i++) {
      const p = await doc.getPage(i);
      const vp = p.getViewport({ scale: 1 });
      // pdf.js draws annotation and form appearances by default (AnnotationMode.ENABLE).
      const c = await renderPdfjsPage(p, scale);
      const img = await out.embedJpg(await canvasBytes(c, 'image/jpeg', 0.9));
      out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
      c.width = c.height = 0;
      p.cleanup();
      onProgress && onProgress(i / doc.numPages);
    }
    return { bytes: await out.save(), note: `${doc.numPages} page${doc.numPages === 1 ? '' : 's'} rasterized` };
  } finally {
    doc.destroy();
  }
}
