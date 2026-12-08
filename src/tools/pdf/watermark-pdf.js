import './_pdf1.css';
import { simpleTool, h, field, select, input, numberInput, colorInput, slider, segmented, checkbox, button, dropzone, baseName, parseRanges, loadImage, canvasToBlob, makeCanvas, errorMessage } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob, openPdfjs, renderPage, pageCount } from '../../lib/pdf.js';
import { visualFrame, anchorCenter, positionGrid, hexToRgb, FONTS, group, canEncode } from './_pdf1-place.js';

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: {
      type: 'text', text: 'CONFIDENTIAL', font: 'HelveticaBold', size: 60, color: '#d93036', opacity: 0.3, angle: 45,
      pos: 'middle-center', tile: false, pages: '', image: null, imgScale: 40,
    },
    options(state) {
      const o = state.opts;
      const textBox = h('div', { class: 'stack' },
        field('Text', input({ value: o.text, oninput: (e) => { o.text = e.target.value; } })),
        h('div', { class: 'grid2' },
          field('Font', select(FONTS, o.font, (v) => { o.font = v; })),
          field('Font size', numberInput(o.size, { min: 4, max: 400, onChange: (v) => { o.size = v; } }))),
        field('Color', colorInput(o.color, (v) => { o.color = v; })));
      const imgName = h('span', { class: 'muted small' }, o.image ? o.image.name : 'No image chosen');
      const imgBox = h('div', { class: 'stack' },
        dropzone({ accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,image/bmp', compact: true, label: 'Choose watermark image', onFiles: ([f]) => { o.image = f; imgName.textContent = f.name; } }),
        imgName,
        field('Size (% of page width)', slider(o.imgScale, { min: 5, max: 100, onChange: (v) => { o.imgScale = v; }, format: (v) => `${v}%` })));
      const showType = () => { textBox.hidden = o.type !== 'text'; imgBox.hidden = o.type !== 'image'; };
      showType();
      const previewBox = h('div', { class: 'p1-preview', hidden: true });
      const previewBtn = button('Preview first page', async () => {
        previewBtn.disabled = true;
        try {
          const canvas = await preview(state.files[0], o);
          previewBox.replaceChildren(canvas);
        } catch (e) {
          previewBox.replaceChildren(h('span', { class: 'dz-error' }, errorMessage(e)));
        } finally { previewBox.hidden = false; previewBtn.disabled = false; }
      }, { variant: 'secondary', iconName: 'Eye' });
      return h('div', {},
        group('Watermark type', segmented([['text', 'Text'], ['image', 'Image']], o.type, (v) => { o.type = v; showType(); })),
        textBox, imgBox,
        field('Opacity', slider(Math.round(o.opacity * 100), { min: 5, max: 100, onChange: (v) => { o.opacity = v / 100; }, format: (v) => `${v}%` })),
        field('Rotation', slider(o.angle, { min: -90, max: 90, step: 5, onChange: (v) => { o.angle = v; }, format: (v) => `${v}°` })),
        h('div', { class: 'row', style: { alignItems: 'flex-start' } },
          group('Position', positionGrid(o.pos, (v) => { o.pos = v; })),
          h('div', { class: 'stack', style: { paddingTop: '24px' } }, checkbox('Tile across the page', o.tile, (v) => { o.tile = v; }))),
        field('Pages', input({ value: o.pages, placeholder: 'All pages (or e.g. 1-3)', oninput: (e) => { o.pages = e.target.value; } })),
        previewBtn, previewBox);
    },
    actionLabel: 'Add watermark',
    async run(state, status) {
      const f = state.files[0];
      const doc = await loadPdfLib(f);
      const total = doc.getPageCount();
      const idx = state.opts.pages.trim() ? parseRanges(state.opts.pages, total) : [...Array(total).keys()];
      await applyWatermark(doc, idx, state.opts, (k) => status.progress(k / idx.length, `Watermarking page ${idx[k] + 1}...`));
      status.busy('Saving...', 1);
      const bytes = await doc.save({ useObjectStreams: true });
      return [{ name: `${baseName(f.name)}_watermarked.pdf`, blob: pdfBlob(bytes), note: `${idx.length} page${idx.length > 1 ? 's' : ''}` }];
    },
  });
}

async function preview(file, o) {
  const doc = await loadPdfLib(file);
  const { PDFDocument } = await getPdfLib();
  const one = await PDFDocument.create();
  const [p] = await one.copyPages(doc, [0]);
  one.addPage(p);
  await applyWatermark(one, [0], o);
  const pdf = await openPdfjs(await one.save());
  try {
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    return await renderPage(page, Math.min(2, 520 / Math.max(vp.width, vp.height)));
  } finally { pdf.destroy(); }
}

async function applyWatermark(doc, idx, o, onPage) {
  const { StandardFonts, rgb, degrees } = await getPdfLib();
  const opacity = Math.min(1, Math.max(0.01, o.opacity));
  const angle = Number.isFinite(o.angle) ? o.angle : 0;
  let mark; // { kind:'text', text, font, size } | { kind:'image', ref, aspect, widthFrac | wPt }
  if (o.type === 'image') {
    if (!o.image) throw new Error('Choose an image to use as the watermark.');
    const ref = await embedAnyImage(doc, o.image);
    mark = { kind: 'image', ref, aspect: ref.height / ref.width, widthFrac: o.imgScale / 100 };
  } else {
    const text = (o.text || '').trim();
    if (!text) throw new Error('Enter the watermark text.');
    const size = Number.isFinite(o.size) && o.size > 0 ? o.size : 60;
    const font = await doc.embedFont(StandardFonts[o.font] || StandardFonts.HelveticaBold);
    if (canEncode(font, text)) {
      mark = { kind: 'text', text, font, size, w: font.widthOfTextAtSize(text, size), h: font.heightAtSize(size, { descender: false }) };
    } else {
      // Non-Latin text: render it with the browser's fonts and embed as an image.
      const { bytes, w, hgt } = await textToPng(text, size, o.color, o.font);
      const ref = await doc.embedPng(bytes);
      mark = { kind: 'image', ref, wPt: w, hPt: hgt };
    }
  }
  const color = hexToRgb(rgb, o.color);
  const pages = doc.getPages();
  idx.forEach((pi, k) => {
    onPage && onPage(k);
    const page = pages[pi];
    const fr = visualFrame(page, degrees);
    let bw, bh;
    if (mark.kind === 'text') { bw = mark.w; bh = mark.h; } else if (mark.wPt) { bw = mark.wPt; bh = mark.hPt; } else { bw = fr.W * mark.widthFrac; bh = bw * mark.aspect; }
    const centers = [];
    if (o.tile) {
      const a = (Math.abs(angle) * Math.PI) / 180;
      const ew = Math.abs(Math.cos(a)) * bw + Math.abs(Math.sin(a)) * bh;
      const eh = Math.abs(Math.sin(a)) * bw + Math.abs(Math.cos(a)) * bh;
      const sx = ew + Math.max(40, ew * 0.35);
      const sy = eh + Math.max(40, eh * 0.6);
      let row = 0;
      for (let y = fr.H / 2 - Math.ceil(fr.H / 2 / sy + 1) * sy; y <= fr.H + sy; y += sy, row++) {
        const off = row % 2 ? sx / 2 : 0;
        for (let x = fr.W / 2 - Math.ceil(fr.W / 2 / sx + 1) * sx + off; x <= fr.W + sx; x += sx) {
          if (x + ew / 2 < 0 || x - ew / 2 > fr.W || y + eh / 2 < 0 || y - eh / 2 > fr.H) continue;
          centers.push([x, y]);
        }
      }
    } else {
      const { cx, cy } = anchorCenter(o.pos, fr.W, fr.H, bw, bh, Math.min(36, fr.W * 0.05), angle);
      centers.push([cx, cy]);
    }
    for (const [cx, cy] of centers) {
      const p = fr.place(cx, cy, bw, bh, angle);
      if (mark.kind === 'text') page.drawText(mark.text, { x: p.x, y: p.y, size: mark.size, font: mark.font, color, opacity, rotate: p.rotate });
      else page.drawImage(mark.ref, { x: p.x, y: p.y, width: bw, height: bh, opacity, rotate: p.rotate });
    }
  });
}

async function embedAnyImage(doc, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x89 && bytes[1] === 0x50) { try { return await doc.embedPng(bytes); } catch { /* fall through */ } }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) { try { return await doc.embedJpg(bytes); } catch { /* fall through */ } }
  const img = await loadImage(file);
  const w = img.naturalWidth || 600;
  const hh = img.naturalHeight || 600;
  const c = makeCanvas(w, hh);
  c.getContext('2d').drawImage(img, 0, 0, w, hh);
  return doc.embedPng(new Uint8Array(await (await canvasToBlob(c, 'image/png')).arrayBuffer()));
}

async function textToPng(text, size, color, fontKey) {
  const S = 4; // render at 4× for sharpness
  const family = /Times/.test(fontKey) ? 'Georgia, "Times New Roman", serif' : /Courier/.test(fontKey) ? '"Courier New", monospace' : 'Helvetica, Arial, sans-serif';
  const weight = /Bold/.test(fontKey) ? 'bold' : 'normal';
  const fontCss = `${weight} ${size * S}px ${family}`;
  const probe = makeCanvas(1, 1).getContext('2d');
  probe.font = fontCss;
  const m = probe.measureText(text);
  const asc = m.actualBoundingBoxAscent || size * S * 0.8;
  const desc = m.actualBoundingBoxDescent || size * S * 0.2;
  const c = makeCanvas(Math.ceil(m.width) + 4, Math.ceil(asc + desc) + 4);
  const g = c.getContext('2d');
  g.font = fontCss;
  g.fillStyle = color;
  g.textBaseline = 'alphabetic';
  g.fillText(text, 2, 2 + asc);
  const blob = await canvasToBlob(c, 'image/png');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width / S, hgt: c.height / S };
}
