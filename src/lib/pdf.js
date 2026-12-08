// PDF helpers shared by PDF/document tools.
// pdf-lib (@cantoo fork: adds encryption/decryption) for editing, pdf.js for rendering/text.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

let pdfjsPromise;
/** Lazy-load pdf.js with its worker configured. */
export function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((m) => {
      m.GlobalWorkerOptions.workerSrc = workerUrl;
      return m;
    });
  }
  return pdfjsPromise;
}

/** Lazy-load pdf-lib. */
export const getPdfLib = () => import('@cantoo/pdf-lib');

/**
 * Open a PDF with pdf.js for rendering / text extraction.
 * data: ArrayBuffer | Uint8Array | File. Returns PDFDocumentProxy. Caller should call doc.destroy() when done.
 */
export async function openPdfjs(data, password) {
  const pdfjs = await getPdfjs();
  if (data instanceof Blob) data = await data.arrayBuffer();
  // pdf.js transfers (detaches) the buffer it is given, so always hand it a copy.
  const bytes = new Uint8Array(data instanceof ArrayBuffer ? data.slice(0) : data.slice());
  const task = pdfjs.getDocument({ data: bytes, password, isEvalSupported: false });
  try {
    const doc = await task.promise;
    // pdf.js v6 moved destroy() to the loading task; keep a uniform API.
    if (typeof doc.destroy !== 'function') doc.destroy = () => task.destroy();
    return doc;
  } catch (e) {
    if (e && e.name === 'PasswordException') {
      const err = new Error(password ? 'Incorrect password.' : 'This PDF is password-protected. Unlock it first with the Unlock PDF tool.');
      err.code = password ? 'BAD_PASSWORD' : 'NEEDS_PASSWORD';
      throw err;
    }
    if (e && e.name === 'InvalidPDFException') throw new Error('This file does not look like a valid PDF.');
    throw e;
  }
}

/**
 * Load a PDF with pdf-lib for editing. Throws a friendly error for encrypted files.
 * opts.password → decrypt.
 */
export async function loadPdfLib(data, { password } = {}) {
  const { PDFDocument } = await getPdfLib();
  if (data instanceof Blob) data = await data.arrayBuffer();
  try {
    if (password != null) return await PDFDocument.load(data, { password, updateMetadata: false });
    return await PDFDocument.load(data, { updateMetadata: false });
  } catch (e) {
    const m = (e && e.message) || '';
    if (e && (e.name === 'EncryptedPDFError' || /is encrypted/i.test(m))) {
      const err = new Error('This PDF is password-protected. Unlock it first with the Unlock PDF tool.');
      err.code = 'NEEDS_PASSWORD';
      throw err;
    }
    if (password != null && /password/i.test(m)) {
      const err = new Error('Incorrect password.');
      err.code = 'BAD_PASSWORD';
      throw err;
    }
    if (/No PDF header|Failed to parse|Invalid/i.test(m)) throw new Error('This file does not look like a valid PDF.');
    throw e;
  }
}

/** Page count without fully parsing via pdf-lib (uses pdf.js; works for most files). */
export async function pageCount(file) {
  try {
    const doc = await openPdfjs(file);
    const n = doc.numPages;
    doc.destroy();
    return n;
  } catch {
    return null;
  }
}

/**
 * Render one pdf.js page to a canvas.
 * scale 1 = 72 DPI. For a target DPI use dpi/72.
 * background: fill color behind the page (PDFs are transparent by default).
 */
export async function renderPage(page, scale = 1, { background = '#ffffff', maxPixels = 40_000_000 } = {}) {
  let viewport = page.getViewport({ scale });
  const px = viewport.width * viewport.height;
  if (px > maxPixels) viewport = page.getViewport({ scale: scale * Math.sqrt(maxPixels / px) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvas;
}

/** Render a small thumbnail canvas of a page that fits in `size` px. */
export async function renderThumb(page, size = 160) {
  const vp = page.getViewport({ scale: 1 });
  const scale = size / Math.max(vp.width, vp.height);
  return renderPage(page, scale * (window.devicePixelRatio > 1 ? 2 : 1));
}

/** Extract text from all pages. Returns array of strings (one per page), preserving line breaks. */
export async function extractText(doc, onProgress) {
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let text = '';
    let lastY = null;
    for (const item of tc.items) {
      if (!('str' in item)) continue;
      const y = item.transform ? item.transform[5] : null;
      if (lastY != null && y != null && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n';
      text += item.str;
      if (item.hasEOL) text += '\n';
      lastY = y;
    }
    pages.push(text.replace(/[ \t]+\n/g, '\n').trim());
    page.cleanup();
    onProgress && onProgress(i / doc.numPages);
  }
  return pages;
}

export const pdfBlob = (bytes) => new Blob([bytes], { type: 'application/pdf' });

/** Standard paper sizes in PDF points (1pt = 1/72in). */
export const PAPER = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
};
