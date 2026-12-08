import './_docs.css';
import { simpleTool, h, field, segmented, checkbox, colorInput, loadImage, canvasToBlob, readDataURL, makeCanvas } from '../../ui.js';

/** EXIF orientation of a JPEG (1 = normal). */
async function jpegOrientation(file) {
  const v = new DataView(await file.slice(0, 128 * 1024).arrayBuffer());
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return 1;
  let off = 2;
  while (off + 4 < v.byteLength) {
    const marker = v.getUint16(off);
    const len = v.getUint16(off + 2);
    if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) {
      const t = off + 10;
      const little = v.getUint16(t) === 0x4949;
      const ifd = t + v.getUint32(t + 4, little);
      const n = v.getUint16(ifd, little);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > v.byteLength) break;
        if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little);
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || len < 2) break;
    off += 2 + len;
  }
  return 1;
}

/** Image data that PowerPoint can embed (PNG/JPEG/GIF), upright, plus natural size. */
async function prepare(file) {
  const img = await loadImage(file);
  const w = img.naturalWidth;
  const hgt = img.naturalHeight;
  const type = (file.type || '').toLowerCase();
  const isJpeg = type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  const isPngGif = type === 'image/png' || type === 'image/gif' || /\.(png|gif)$/i.test(file.name);
  if ((isJpeg && (await jpegOrientation(file)) === 1) || isPngGif) {
    return { data: await readDataURL(file), w, h: hgt };
  }
  // Re-encode other formats (WEBP, BMP, AVIF, SVG...) or rotated JPEGs via canvas (the browser applies EXIF orientation).
  const scale = Math.min(1, 4096 / Math.max(w, hgt));
  const c = makeCanvas(w * scale, hgt * scale);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = isJpeg ? await canvasToBlob(c, 'image/jpeg', 0.92) : await canvasToBlob(c, 'image/png');
  return { data: await readDataURL(blob), w, h: hgt };
}

export async function mount(root) {
  simpleTool(root, {
    accept: 'image/*,.jpg,.jpeg,.png,.gif,.webp,.bmp,.avif,.svg',
    multiple: true,
    dropLabel: 'Choose images',
    dropHint: 'One image per slide. Drag to set the order.',
    describe: async (f) => { try { const i = await loadImage(f); return `${i.naturalWidth}×${i.naturalHeight}`; } catch { return 'unreadable'; } },
    defaults: { ratio: '16x9', fit: 'fit', bg: '#000000', captions: false },
    options(state) {
      const o = state.opts;
      return h('div', {},
        field('Slide size', segmented([['16x9', 'Widescreen 16:9'], ['4x3', 'Standard 4:3']], o.ratio, (v) => { o.ratio = v; })),
        field('Image placement', segmented([['fit', 'Fit (whole image)'], ['fill', 'Fill (crop to slide)']], o.fit, (v) => { o.fit = v; })),
        field('Background color', colorInput(o.bg, (v) => { o.bg = v; })),
        checkbox('Add file name as a caption', o.captions, (v) => { o.captions = v; }));
    },
    actionLabel: 'Create PowerPoint',
    async run(state, status) {
      const o = state.opts;
      const { default: PptxGenJS } = await import('pptxgenjs');
      const pres = new PptxGenJS();
      pres.layout = o.ratio === '4x3' ? 'LAYOUT_4x3' : 'LAYOUT_16x9';
      const SW = 10;
      const SH = o.ratio === '4x3' ? 7.5 : 5.625;
      const bg = o.bg.replace('#', '').toUpperCase();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Adding ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        let im;
        try { im = await prepare(f); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const slide = pres.addSlide();
        slide.background = { color: bg };
        const capH = o.captions ? 0.45 : 0;
        const boxW = SW;
        const boxH = SH - capH;
        const ar = im.w / im.h;
        if (o.fit === 'fill') {
          // Image sized to its own aspect, cropped to the slide by PowerPoint (srcRect).
          const cover = ar > boxW / boxH ? { w: boxH * ar, h: boxH } : { w: boxW, h: boxW / ar };
          slide.addImage({ data: im.data, x: 0, y: 0, w: cover.w, h: cover.h, sizing: { type: 'cover', w: boxW, h: boxH } });
        } else {
          const w = ar > boxW / boxH ? boxW : boxH * ar;
          const hh = ar > boxW / boxH ? boxW / ar : boxH;
          slide.addImage({ data: im.data, x: (boxW - w) / 2, y: (boxH - hh) / 2, w, h: hh });
        }
        if (o.captions) {
          const light = parseInt(bg.slice(0, 2), 16) * 0.299 + parseInt(bg.slice(2, 4), 16) * 0.587 + parseInt(bg.slice(4, 6), 16) * 0.114 > 150;
          slide.addText(f.name.replace(/\.[^.]+$/, ''), { x: 0.2, y: SH - capH, w: SW - 0.4, h: capH, fontSize: 14, align: 'center', valign: 'middle', color: light ? '222222' : 'F2F2F2', fontFace: 'Arial' });
        }
      }
      status.busy('Writing presentation...', 1);
      const blob = await pres.write({ outputType: 'blob', compression: true });
      return [{ name: 'slideshow.pptx', blob: new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), note: `${state.files.length} slide${state.files.length > 1 ? 's' : ''}` }];
    },
  });
}
