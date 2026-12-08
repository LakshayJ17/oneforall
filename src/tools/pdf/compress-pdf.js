import { simpleTool, h, field, segmented, select, slider, baseName, tick, formatBytes, numberInput, checkbox } from '../../ui.js';
import { group } from './_pdf1-place.js';
import { loadPdfLib, getPdfLib, openPdfjs, renderPage, pdfBlob } from '../../lib/pdf.js';
import { encodeJpeg } from '../image/_compress-codecs.js';

const MODES = {
  lossless: 'Lossless',
  images: 'Recommended',
  raster: 'Maximum',
  target: 'Target size',
};

// Escalating strategies for target-size mode: gentlest first.
const IMAGE_STEPS = [[0.75, 2000], [0.6, 1600], [0.5, 1200], [0.4, 1000], [0.3, 800], [0.25, 600]];
const RASTER_STEPS = [[150, 0.6], [120, 0.55], [100, 0.5], [85, 0.45], [72, 0.4], [72, 0.3], [60, 0.28], [50, 0.25], [40, 0.2]];

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose PDF files',
    dropHint: 'You can compress several PDFs at once.',
    defaults: { mode: 'images', imgQuality: 0.7, maxPx: 1600, dpi: 110, rasterQuality: 0.6, target: 1, unit: 'MB', allowRaster: true },
    showOriginalSize: true,
    options(state) {
      const o = state.opts;
      const desc = h('p', { class: 'note' });
      const extra = h('div', { class: 'stack' });
      const draw = () => {
        if (o.mode === 'lossless') {
          desc.textContent = 'Repacks the file and compresses uncompressed data. No quality loss at all; savings depend on how the PDF was made.';
          extra.replaceChildren();
        } else if (o.mode === 'images') {
          desc.textContent = 'Lossless repacking plus re-compression of photos inside the PDF. Text and vector graphics stay sharp and selectable.';
          extra.replaceChildren(
            field('Image quality', slider(Math.round(o.imgQuality * 100), { min: 20, max: 95, onChange: (v) => { o.imgQuality = v / 100; }, format: (v) => `${v}%` })),
            field('Max image size', select([[2400, '2400 px (high)'], [1600, '1600 px (balanced)'], [1200, '1200 px (small)'], [800, '800 px (smallest)']], o.maxPx, (v) => { o.maxPx = +v; })));
        } else if (o.mode === 'target') {
          desc.textContent = 'Tries the gentlest compression first and only goes further if needed to get under your size limit.';
          extra.replaceChildren(
            h('div', { class: 'row' },
              field('Maximum file size', numberInput(o.target, { min: 0.01, step: 'any', onChange: (v) => { o.target = v; } })),
              field('Unit', select([['KB', 'KB'], ['MB', 'MB']], o.unit, (v) => { o.unit = v; }))),
            checkbox('If needed, convert pages to images (text will no longer be selectable)', o.allowRaster, (v) => { o.allowRaster = v; }));
        } else {
          desc.textContent = 'Turns every page into a compressed image. Gives the smallest files, but text is no longer selectable or searchable.';
          extra.replaceChildren(
            field('Resolution', select([[72, '72 DPI (smallest)'], [96, '96 DPI (small)'], [110, '110 DPI (balanced)'], [150, '150 DPI (readable print)'], [200, '200 DPI (high)']], o.dpi, (v) => { o.dpi = +v; })),
            field('Image quality', slider(Math.round(o.rasterQuality * 100), { min: 20, max: 95, onChange: (v) => { o.rasterQuality = v / 100; }, format: (v) => `${v}%` })));
        }
      };
      draw();
      return h('div', {},
        group('Compression level', segmented(Object.entries(MODES), o.mode, (v) => { o.mode = v; draw(); })),
        desc, extra);
    },
    actionLabel: 'Compress PDF',
    async run(state, status) {
      const out = [];
      const n = state.files.length;
      for (let i = 0; i < n; i++) {
        const f = state.files[i];
        const prefix = n > 1 ? `${f.name} (${i + 1}/${n}): ` : '';
        const report = (frac, text) => status.progress((i + (frac || 0)) / n, prefix + text);
        let bytes;
        let extraNote = '';
        try {
          if (state.opts.mode === 'target') {
            const r = await toTarget(f, state.opts, report);
            bytes = r.bytes; extraNote = r.note;
          } else {
            bytes = state.opts.mode === 'raster' ? await rasterize(f, state.opts, report) : await optimize(f, state.opts, report);
          }
        } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const name = `${baseName(f.name)}_compressed.pdf`;
        if (extraNote && bytes.length < f.size) {
          out.push({ name, blob: pdfBlob(bytes), note: `${formatBytes(f.size)} → ${formatBytes(bytes.length)} · ${extraNote}` });
        } else if (extraNote) {
          // Target mode, nothing smaller than the original: keep it and say why.
          const why = /^already under/.test(extraNote) ? `${extraNote}, original kept` : `could not reach the target: the original (${formatBytes(f.size)}) is already the smallest version`;
          out.push({ name, blob: new Blob([await f.arrayBuffer()], { type: 'application/pdf' }), note: why });
        } else if (bytes.length >= f.size) {
          // Never hand back a bigger file: keep the original bytes.
          out.push({ name, blob: new Blob([await f.arrayBuffer()], { type: 'application/pdf' }), note: 'already optimized, original kept' });
        } else {
          out.push({ name, blob: pdfBlob(bytes), note: `${formatBytes(f.size)} → ${formatBytes(bytes.length)} (−${pctStr(1 - bytes.length / f.size)})` });
        }
      }
      if (state.opts.mode === 'target') {
        const missed = out.filter((it) => /could not reach/.test(it.note)).length;
        if (missed) return { items: out, zipName: 'compressed-pdfs.zip', title: `${out.length} file${out.length > 1 ? 's' : ''} ready. ${missed} could not reach the target (smallest possible shown)` };
      }
      if (state.opts.mode === 'target' && out.every((it) => /^already under/.test(it.note))) return { items: out, zipName: 'compressed-pdfs.zip', title: 'Already under your target size' };
      const saved = out.reduce((s, it) => s + it.blob.size, 0);
      const orig = state.files.reduce((s, f) => s + f.size, 0);
      return { items: out, zipName: 'compressed-pdfs.zip', title: saved >= orig ? 'This PDF is already well compressed' : undefined };
    },
  });
}

const pctStr = (r) => (r * 100 < 1 ? `${(r * 100).toFixed(1)}%` : `${Math.round(r * 100)}%`);

/* ---------------- lossless + image recompression ---------------- */

async function optimize(file, o, report) {
  const lib = await getPdfLib();
  const { PDFName, PDFRawStream, PDFDict, PDFArray, PDFNumber } = lib;
  report(0, 'Reading PDF...');
  const doc = await loadPdfLib(file);
  const ctx = doc.context;
  const objs = ctx.enumerateIndirectObjects();
  const N = (s) => PDFName.of(s);

  // 1) Re-compress JPEG images (mode "images").
  if (o.mode === 'images') {
    const imgs = objs.filter(([, obj]) => obj instanceof PDFRawStream && isRecompressibleJpeg(obj.dict, ctx, lib));
    for (let k = 0; k < imgs.length; k++) {
      const [, stream] = imgs[k];
      report(0.1 + 0.7 * (k / imgs.length), `Compressing image ${k + 1} of ${imgs.length}...`);
      await tick();
      try {
        const res = await recompressJpeg(stream.contents, o.maxPx, o.imgQuality);
        if (res && res.bytes.length < stream.contents.length * 0.92) {
          stream.updateContents(res.bytes);
          stream.dict.set(N('Width'), PDFNumber.of(res.w));
          stream.dict.set(N('Height'), PDFNumber.of(res.h));
          stream.dict.set(N('ColorSpace'), N('DeviceRGB'));
          stream.dict.set(N('BitsPerComponent'), PDFNumber.of(8));
          stream.dict.set(N('Filter'), N('DCTDecode'));
          stream.dict.delete(N('DecodeParms'));
        }
      } catch { /* undecodable image: leave untouched */ }
    }
  }

  // 2) Deflate streams that are stored without any compression.
  report(0.85, 'Compressing data...');
  for (const [, obj] of objs) {
    if (!(obj instanceof PDFRawStream)) continue;
    const d = obj.dict;
    if (d.get(N('Filter')) || d.get(N('DecodeParms'))) continue;
    const type = d.get(N('Type'));
    if (type && (type === N('Metadata') || type === N('XRef') || type === N('ObjStm'))) continue;
    if (obj.contents.length < 256) continue;
    const z = ctx.flateStream(obj.contents);
    if (z.contents.length < obj.contents.length * 0.95) {
      obj.updateContents(z.contents);
      d.set(N('Filter'), N('FlateDecode'));
    }
  }
  void PDFDict; void PDFArray;
  report(0.95, 'Saving...');
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
}

function resolve(ctx, v) { return v && ctx.lookup ? ctx.lookup(v) : v; }

function isRecompressibleJpeg(dict, ctx, { PDFName, PDFArray, PDFNumber }) {
  const N = (s) => PDFName.of(s);
  if (dict.get(N('Subtype')) !== N('Image')) return false;
  let filter = resolve(ctx, dict.get(N('Filter')));
  if (filter instanceof PDFArray) { if (filter.size() !== 1) return false; filter = resolve(ctx, filter.get(0)); }
  if (filter !== N('DCTDecode')) return false;
  if (dict.get(N('ImageMask')) || dict.get(N('Decode')) || dict.get(N('Mask'))) return false;
  const bpc = resolve(ctx, dict.get(N('BitsPerComponent')));
  if (bpc && bpc instanceof PDFNumber && bpc.asNumber() !== 8) return false;
  const cs = resolve(ctx, dict.get(N('ColorSpace')));
  if (cs === N('DeviceRGB') || cs === N('DeviceGray')) return true;
  if (cs instanceof PDFArray && cs.size() === 2 && resolve(ctx, cs.get(0)) === N('ICCBased')) {
    const icc = resolve(ctx, cs.get(1));
    const n = icc && icc.dict ? resolve(ctx, icc.dict.get(N('N'))) : null;
    return !!n && (n.asNumber() === 3 || n.asNumber() === 1);
  }
  return false;
}

async function recompressJpeg(bytes, maxPx, quality) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const scale = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const hgt = Math.max(1, Math.round(bmp.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, hgt);
  bmp.close();
  const blob = await encodeJpeg(c, quality);
  c.width = c.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h: hgt };
}

/* ---------------- rasterize every page ---------------- */

async function rasterize(file, o, report) {
  const { PDFDocument } = await getPdfLib();
  report(0, 'Reading PDF...');
  // Check encryption with pdf-lib first for a consistent error message.
  const src = await loadPdfLib(file);
  const doc = await openPdfjs(file);
  try {
    const out = await PDFDocument.create();
    try { const t = src.getTitle(); if (t) out.setTitle(t); const a = src.getAuthor(); if (a) out.setAuthor(a); } catch { /* optional */ }
    for (let i = 1; i <= doc.numPages; i++) {
      report((i - 1) / doc.numPages, `Compressing page ${i} of ${doc.numPages}...`);
      await tick();
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const canvas = await renderPage(page, o.dpi / 72);
      page.cleanup();
      const blob = await encodeJpeg(canvas, o.rasterQuality);
      canvas.width = canvas.height = 0;
      const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const p = out.addPage([vp.width, vp.height]);
      p.drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
    }
    report(0.98, 'Saving...');
    return out.save({ useObjectStreams: true });
  } finally {
    doc.destroy();
  }
}

/* ---------------- target size ---------------- */

async function toTarget(file, o, report) {
  const target = Math.floor((o.target || 0) * (o.unit === 'MB' ? 1024 * 1024 : 1024));
  if (!(target >= 1024)) throw new Error('Enter a target size of at least 1 KB.');
  if (file.size <= target) return { bytes: new Uint8Array(await file.arrayBuffer()), note: `already under ${formatBytes(target)}` };
  let best = null;
  const consider = (bytes, note) => { if (!best || bytes.length < best.bytes.length) best = { bytes, note }; return bytes.length <= target; };
  const steps = IMAGE_STEPS.length + (o.allowRaster ? RASTER_STEPS.length : 0) + 1;
  let k = 0;
  const sub = (label) => (frac, text) => report((k + (frac || 0)) / steps, `${label}: ${text}`);

  // 1) Lossless.
  let bytes = await optimize(file, { mode: 'lossless' }, sub('Lossless'));
  if (consider(bytes, 'lossless (no quality loss)')) return best;
  k++;
  // 2) Re-compress embedded images, progressively harder. Stop early if images can't shrink further.
  let last = bytes.length;
  for (const [q, px] of IMAGE_STEPS) {
    bytes = await optimize(file, { mode: 'images', imgQuality: q, maxPx: px }, sub(`Images ${Math.round(q * 100)}%`));
    k++;
    if (consider(bytes, `images at ${Math.round(q * 100)}% quality, max ${px}px, text still selectable`)) return best;
    if (bytes.length > last * 0.97) break; // no meaningful gain: images aren't the bulk of this PDF
    last = bytes.length;
  }
  // 3) Pages as images.
  if (o.allowRaster) {
    for (const [dpi, q] of RASTER_STEPS) {
      bytes = await rasterize(file, { dpi, rasterQuality: q }, sub(`Pages at ${dpi} DPI`));
      k++;
      if (consider(bytes, `pages converted to images at ${dpi} DPI, text not selectable`)) return best;
    }
  }
  return { bytes: best.bytes, note: `could not reach ${formatBytes(target)}; smallest possible: ${best.note}${o.allowRaster ? '' : ' (allow converting pages to images for more)'}` };
}
