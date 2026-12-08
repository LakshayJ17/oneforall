import { simpleTool, h, field, segmented, select, checkbox, baseName, loadImage, canvasToBlob, makeCanvas, tick } from '../../ui.js';
import { group } from './_pdf1-place.js';
import { getPdfLib, pdfBlob, PAPER } from '../../lib/pdf.js';
import { heicToBlob } from '../image/_image-lib.js';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,image/heic,image/heif,.jpg,.jpeg,.jfif,.png,.webp,.gif,.bmp,.avif,.svg,.heic,.heif';
const isHeic = (f) => /\.(heic|heif)$/i.test(f.name || '') || /image\/hei[cf]/i.test(f.type || '');
const MARGINS = { none: 0, small: 18, big: 40 };

export async function mount(root) {
  simpleTool(root, {
    accept: ACCEPT,
    multiple: true,
    dropLabel: 'Choose images',
    dropHint: 'JPG, PNG, WEBP, HEIC (iPhone), GIF, BMP, AVIF or SVG. Drag to set the page order.',
    describe: async (f) => { if (isHeic(f)) return 'HEIC photo'; try { const img = await loadImage(f); return `${img.naturalWidth}×${img.naturalHeight}`; } catch { return 'unreadable'; } },
    defaults: { size: 'A4', orient: 'auto', margin: 'small', single: true },
    options(state) {
      const o = state.opts;
      const orientField = group('Orientation', segmented([['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }));
      orientField.hidden = o.size === 'fit';
      return h('div', {},
        field('Page size', select([['fit', 'Same as image'], ['A4', 'A4 (210 × 297 mm)'], ['Letter', 'US Letter (8.5 × 11 in)'], ['Legal', 'US Legal (8.5 × 14 in)'], ['A3', 'A3'], ['A5', 'A5']], o.size, (v) => { o.size = v; orientField.hidden = v === 'fit'; })),
        orientField,
        group('Margin', segmented([['none', 'None'], ['small', 'Small'], ['big', 'Big']], o.margin, (v) => { o.margin = v; })),
        state.files.length > 1 ? checkbox('Combine all images into one PDF', o.single, (v) => { o.single = v; }) : null);
    },
    actionLabel: 'Convert to PDF',
    async run(state, status) {
      const { PDFDocument } = await getPdfLib();
      const o = state.opts;
      const files = state.files;
      const single = o.single || files.length === 1;
      let doc = single ? await PDFDocument.create() : null;
      const out = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        status.progress(i / files.length, `Adding ${f.name} (${i + 1}/${files.length})...`);
        await tick();
        if (!single) doc = await PDFDocument.create();
        let img;
        try { img = await embedImage(doc, f); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        addImagePage(doc, img, o);
        if (!single) out.push({ name: `${baseName(f.name)}.pdf`, blob: pdfBlob(await doc.save()), note: '1 page' });
      }
      if (single) {
        status.busy('Saving...', 1);
        const name = files.length === 1 ? `${baseName(files[0].name)}.pdf` : 'images.pdf';
        out.push({ name, blob: pdfBlob(await doc.save()), note: `${doc.getPageCount()} page${doc.getPageCount() > 1 ? 's' : ''}` });
      }
      return { items: out, zipName: 'images-pdf.zip' };
    },
  });
}

function addImagePage(doc, img, o) {
  const iw = img.wPt;
  const ih = img.hPt;
  let pw, ph;
  const m = MARGINS[o.margin] ?? 0;
  if (o.size === 'fit') {
    pw = iw + 2 * m; ph = ih + 2 * m;
  } else {
    [pw, ph] = PAPER[o.size] || PAPER.A4;
    const land = o.orient === 'landscape' || (o.orient === 'auto' && iw > ih);
    if (land) [pw, ph] = [ph, pw];
  }
  const page = doc.addPage([pw, ph]);
  const aw = pw - 2 * m;
  const ah = ph - 2 * m;
  // Fit inside the printable area, never upscaling past the page.
  const s = o.size === 'fit' ? 1 : Math.min(aw / iw, ah / ih);
  const w = iw * s;
  const hh = ih * s;
  page.drawImage(img.ref, { x: (pw - w) / 2, y: (ph - hh) / 2, width: w, height: hh });
}

/** Embed an image file; returns {ref, wPt, hPt}. Pixels map to points at 96 DPI (1px = 0.75pt). */
async function embedImage(doc, file) {
  // iPhone HEIC/HEIF: decode to JPEG first (most browsers cannot draw HEIC).
  if (isHeic(file)) {
    const ref = await doc.embedJpg(new Uint8Array(await (await heicToBlob(file, 'image/jpeg', 0.92)).arrayBuffer()));
    return { ref, wPt: ref.width * 0.75, hPt: ref.height * 0.75 };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (kind === 'jpg' && jpegOrientation(bytes) <= 1) {
    try {
      const ref = await doc.embedJpg(bytes);
      return { ref, wPt: ref.width * 0.75, hPt: ref.height * 0.75 };
    } catch { /* fall back to canvas below (e.g. unusual JPEG variants) */ }
  }
  if (kind === 'png') {
    try {
      const ref = await doc.embedPng(bytes);
      return { ref, wPt: ref.width * 0.75, hPt: ref.height * 0.75 };
    } catch { /* fall back to canvas */ }
  }
  // Everything else (WEBP, GIF, BMP, AVIF, SVG, rotated JPEGs): decode with the browser.
  const im = await loadImage(file);
  let w = im.naturalWidth;
  let hh = im.naturalHeight;
  if (!w || !hh) { w = 800; hh = 800; } // SVG without intrinsic size
  const c = makeCanvas(w, hh);
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0, w, hh);
  const transparent = hasAlpha(g, w, hh);
  let ref;
  if (transparent) {
    ref = await doc.embedPng(new Uint8Array(await (await canvasToBlob(c, 'image/png')).arrayBuffer()));
  } else {
    ref = await doc.embedJpg(new Uint8Array(await (await canvasToBlob(c, 'image/jpeg', 0.92)).arrayBuffer()));
  }
  c.width = c.height = 0;
  return { ref, wPt: w * 0.75, hPt: hh * 0.75 };
}

function hasAlpha(g, w, hh) {
  const d = g.getImageData(0, 0, w, hh).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  return 'other';
}

/** Read the EXIF orientation tag (1 = normal) from JPEG bytes. */
export function jpegOrientation(b) {
  let i = 2;
  while (i + 4 < b.length) {
    if (b[i] !== 0xff) return 1;
    const marker = b[i + 1];
    const len = (b[i + 2] << 8) | b[i + 3];
    if (marker === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
      const t = i + 10; // TIFF header
      const le = b[t] === 0x49;
      const u16 = (p) => (le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]);
      const u32 = (p) => (le ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0 : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0);
      const ifd = t + u32(t + 4);
      const n = u16(ifd);
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (e + 10 > b.length) break;
        if (u16(e) === 0x0112) return u16(e + 8);
      }
      return 1;
    }
    if (marker === 0xda) return 1;
    i += 2 + len;
  }
  return 1;
}
