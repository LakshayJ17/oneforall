import './_pdf4.css';
import { simpleTool, h, field, select, checkbox, segmented, baseName, canvasToBlob } from '../../ui.js';
import { getPdfLib, getPdfjs, renderPage, pdfBlob } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';

const HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

function findHeader(bytes) {
  const lim = Math.min(bytes.length - 5, 1 << 20);
  outer: for (let i = 0; i <= lim; i++) {
    for (let k = 0; k < 5; k++) if (bytes[i + k] !== HEADER[k]) continue outer;
    return i;
  }
  return -1;
}

/** Open with pdf.js (very tolerant: rebuilds broken xref tables). Returns doc or null. */
async function tryPdfjs(bytes) {
  const pdfjs = await getPdfjs();
  try {
    const task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, stopAtErrors: false });
    const doc = await task.promise;
    doc._task = task;
    return doc;
  } catch (e) {
    if (e && e.name === 'PasswordException') {
      const err = new Error('This PDF is password-protected. Unlock it first with the Unlock PDF tool, then repair it.');
      err.fatal = true;
      throw err;
    }
    return null;
  }
}

/** Check a produced PDF opens and its pages render. Returns page count or throws. */
async function validate(bytes) {
  const doc = await tryPdfjs(bytes);
  if (!doc) throw new Error('validation failed');
  try {
    const n = doc.numPages;
    const p = await doc.getPage(1);
    await renderPage(p, 0.3);
    return n;
  } finally { doc._task.destroy(); }
}

/** Strategy A: let pdf-lib re-parse every object (it ignores the xref table) and rebuild a clean file. */
async function rebuildStructure(bytes, status) {
  const { PDFDocument } = await getPdfLib();
  status.busy('Rebuilding the file structure...');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false, updateMetadata: false });
  if (src.isEncrypted) {
    const err = new Error('This PDF is password-protected. Unlock it first with the Unlock PDF tool, then repair it.');
    err.fatal = true;
    throw err;
  }
  const n = src.getPageCount();
  if (!n) throw new Error('no pages found');
  const out = await PDFDocument.create({ updateMetadata: false });
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach((p) => out.addPage(p));
  try { const t = src.getTitle(); if (t) out.setTitle(t); const a = src.getAuthor(); if (a) out.setAuthor(a); } catch { /* ignore */ }
  return out.save({ useObjectStreams: false });
}

/** Strategy B: render every page pdf.js can read and rebuild the PDF from images (+ invisible text so it stays searchable). */
async function rebuildFromRender(doc, dpi, keepText, status) {
  const { PDFDocument, StandardFonts } = await getPdfLib();
  const { Util } = await getPdfjs();
  const out = await PDFDocument.create();
  const font = keepText ? await out.embedFont(StandardFonts.Helvetica) : null;
  const charset = font ? new Set(font.getCharacterSet()) : null;
  const lost = [];
  for (let i = 1; i <= doc.numPages; i++) {
    status.progress((i - 1) / doc.numPages, `Recovering page ${i} of ${doc.numPages}...`);
    let page;
    try {
      page = await doc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const canvas = await renderPage(page, dpi / 72);
      const jpg = await canvasToBlob(canvas, 'image/jpeg', 0.88);
      const img = await out.embedJpg(await jpg.arrayBuffer());
      const p = out.addPage([vp1.width, vp1.height]);
      p.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      if (font) {
        try {
          const tc = await page.getTextContent();
          for (const it of tc.items) {
            if (!it.str || !it.str.trim()) continue;
            const t = Util.transform(vp1.transform, it.transform);
            if (Math.abs(t[1]) > 1e-3 || Math.abs(t[2]) > 1e-3) continue; // skip rotated text
            const size = Math.abs(t[3]) || Math.abs(it.height) || 10;
            const text = [...it.str].map((ch) => (charset.has(ch.codePointAt(0)) ? ch : ' ')).join('');
            if (!text.trim()) continue;
            p.drawText(text, { x: t[4], y: vp1.height - t[5], size, font, opacity: 0 });
          }
        } catch { /* text is a bonus */ }
      }
    } catch {
      lost.push(i);
      out.addPage(out.getPageCount() ? [out.getPage(out.getPageCount() - 1).getWidth(), out.getPage(out.getPageCount() - 1).getHeight()] : [595.28, 841.89]);
    } finally {
      if (page) page.cleanup();
    }
  }
  return { bytes: await out.save({ useObjectStreams: true }), lost };
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf,application/octet-stream',
    dropLabel: 'Choose a damaged PDF',
    dropHint: 'Recovers PDFs with broken cross-reference tables, junk bytes or missing ends.',
    defaults: { strategy: 'auto', dpi: 150, keepText: true },
    actionLabel: 'Repair PDF',
    options(state) {
      const o = state.opts;
      const renderOpts = h('div', { class: 'stack' },
        field('Image quality if pages must be re-drawn', select([[110, 'Small file (110 DPI)'], [150, 'Balanced (150 DPI)'], [220, 'High (220 DPI)'], [300, 'Print (300 DPI)']], o.dpi, (v) => { o.dpi = +v; })),
        checkbox('Keep the text searchable (invisible text layer)', o.keepText, (v) => { o.keepText = v; }));
      return h('div', {},
        group('Method', segmented([['auto', 'Automatic'], ['render', 'Re-draw every page']], o.strategy, (v) => { o.strategy = v; })),
        h('p', { class: 'note' }, 'Automatic first rebuilds the file structure without changing any content. Only if that fails does it re-draw the pages as images.'),
        renderOpts);
    },
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      let bytes = new Uint8Array(await f.arrayBuffer());
      const fixes = [];
      const hdr = findHeader(bytes);
      if (hdr < 0) {
        // No header at all: pdf.js may still find objects, but most likely this isn't a PDF.
        fixes.push('no "%PDF" header found');
      } else if (hdr > 0) {
        bytes = bytes.slice(hdr);
        fixes.push(`removed ${hdr} junk byte${hdr > 1 ? 's' : ''} before the PDF header`);
      }

      const origDoc = await tryPdfjs(bytes);
      const origPages = origDoc ? origDoc.numPages : 0;
      let outBytes = null, method = '', note = '';

      if (o.strategy === 'auto') {
        try {
          const rebuilt = await rebuildStructure(bytes, status);
          const n = await validate(rebuilt);
          if (n >= origPages) {
            outBytes = rebuilt;
            method = 'Rebuilt the file structure (content unchanged)';
            note = `${n} page${n > 1 ? 's' : ''} recovered`;
          } else fixes.push(`structure rebuild found only ${n} of ${origPages} pages`);
        } catch (e) {
          if (e.fatal) throw e;
          fixes.push('the file structure could not be rebuilt directly');
        }
      }
      if (!outBytes) {
        if (!origDoc) {
          if (hdr < 0) throw new Error('This file does not look like a PDF, so it cannot be repaired.');
          throw new Error('Sorry, this PDF is too badly damaged to recover any pages.');
        }
        const { bytes: rb, lost } = await rebuildFromRender(origDoc, o.dpi, o.keepText, status);
        await validate(rb);
        outBytes = rb;
        method = 'Re-drew each readable page';
        note = `${origPages - lost.length} of ${origPages} pages recovered${lost.length ? ` (page${lost.length > 1 ? 's' : ''} ${lost.join(', ')} unreadable, left blank)` : ''}`;
      }
      if (origDoc) origDoc._task.destroy();
      return {
        title: method,
        items: [{ name: `${baseName(f.name)}-repaired.pdf`, blob: pdfBlob(outBytes), note: [note, ...fixes].join(' · ') }],
      };
    },
  });
}
