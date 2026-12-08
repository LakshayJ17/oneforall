import { h, simpleTool, field, select, segmented, checkbox, baseName } from '../../ui.js';
import { decode, encode, availableFormats, describeDims } from './_image-lib.js';
import { group } from './_image2-common.js';
import { isTiff, isPsd, isTga, decodeTiff, decodePsd, decodeTga, encodeTiff } from './_image2-formats.js';
import './_image2.css';

const IN_ACCEPT = '.tif,.tiff,.psd,.psb,.tga,.icb,.vda,.vst,image/tiff,image/vnd.adobe.photoshop,image/x-tga';
const MAKE_ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,.heif,.tif,.tiff,.psd,.tga';

/** Decode any supported "special" file into { kind, pages:[{canvas,label}], layers? } */
async function open(file) {
  const buf = await file.arrayBuffer();
  const u8 = new Uint8Array(buf);
  if (isTiff(u8)) {
    const pages = await decodeTiff(buf);
    return { kind: 'TIFF', pages: pages.map((p, i) => ({ canvas: p.canvas, label: pages.length > 1 ? `page${i + 1}` : '', note: p.note })) };
  }
  if (isPsd(u8)) {
    if (u8[5] === 2) throw new Error(`${file.name} is a PSB (large document) file, which isn't supported. Save it as PSD in Photoshop first.`);
    const p = await decodePsd(buf);
    return { kind: 'PSD', pages: [{ canvas: p.composite, label: '', note: p.composedFromLayers ? 'composited from layers' : '' }], layers: p.layers };
  }
  if (isTga(file.name)) {
    const t = decodeTga(u8);
    return { kind: 'TGA', pages: [{ canvas: t.canvas, label: '' }] };
  }
  throw new Error(`${file.name} is not a TIFF, PSD or TGA file.`);
}

const cache = new WeakMap();
const openCached = (f) => { if (!cache.has(f)) cache.set(f, open(f)); return cache.get(f); };

export async function mount(root) {
  const formats = await availableFormats(['png', 'jpg', 'webp']);
  let mode = 'from';
  const area = h('div');
  const modeSeg = segmented([['from', 'TIFF / PSD / TGA → JPG, PNG...'], ['to', 'Images → TIFF']], mode, (v) => { mode = v; draw(); });
  root.append(h('div', { style: { marginBottom: '16px' } }, modeSeg), area);

  function draw() {
    area.replaceChildren();
    if (mode === 'from') fromTool(area, formats);
    else toTool(area);
  }
  draw();
}

function fromTool(root, formats) {
  simpleTool(root, {
    accept: IN_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose TIFF, PSD or TGA files',
    dropHint: 'Multi-page TIFFs, Photoshop documents (composite + layers) and Targa images.',
    describe: async (f) => {
      try {
        const o = await openCached(f);
        const c = o.pages[0].canvas;
        return `${o.kind} · ${c.width}×${c.height}${o.pages.length > 1 ? ` · ${o.pages.length} pages` : ''}${o.layers ? ` · ${o.layers.length} layers` : ''}`;
      } catch (e) { return `⚠ ${e.message}`; }
    },
    defaults: { format: 'png', pages: 'all', layers: false, quality: 92 },
    actionLabel: 'Convert',
    options: (state) => h('div', {},
      field('Convert to', select(formats, state.opts.format, (v) => { state.opts.format = v; })),
      group('Multi-page TIFFs', segmented([['all', 'All pages'], ['first', 'First page only']], state.opts.pages, (v) => { state.opts.pages = v; })),
      checkbox('PSD: also export each layer as PNG', state.opts.layers, (v) => { state.opts.layers = v; }),
      h('p', { class: 'i2-hint' }, 'PSD files are converted from their saved composite image (what Photoshop shows). Adjustment layers and effects are only approximated if the file was saved without "Maximize compatibility".')),
    async run(state, status) {
      const items = [];
      const fmt = state.opts.format;
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Converting ${f.name}...`, i / state.files.length);
        let o;
        try { o = await openCached(f); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const pages = state.opts.pages === 'first' ? o.pages.slice(0, 1) : o.pages;
        for (const p of pages) {
          items.push({ name: `${baseName(f.name)}${p.label ? `-${p.label}` : ''}.${fmt}`, blob: await encode(p.canvas, fmt, state.opts.quality / 100), note: `${p.canvas.width}×${p.canvas.height}${p.note ? ` · ${p.note}` : ''}` });
        }
        if (state.opts.layers && o.layers && o.layers.length) {
          let n = 0;
          for (const l of o.layers) {
            n++;
            if (!l.canvas.width || !l.canvas.height) continue;
            const safe = l.name.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
            items.push({ name: `${baseName(f.name)}-layer${String(n).padStart(2, '0')}-${safe}.png`, blob: await encode(l.canvas, 'png'), note: `${l.canvas.width}×${l.canvas.height} at ${l.left},${l.top}${l.hidden ? ' · hidden' : ''}`, preview: o.layers.length > 40 ? false : undefined });
          }
        }
      }
      return { items, zipName: 'converted-images.zip' };
    },
  });
}

function toTool(root) {
  simpleTool(root, {
    accept: MAKE_ACCEPT,
    multiple: true,
    dropLabel: 'Choose images',
    dropHint: 'Several images become one multi-page TIFF (drag to set the page order), or one TIFF each.',
    describe: describeDims,
    defaults: { combine: 'one', compression: 'deflate' },
    actionLabel: 'Create TIFF',
    options: (state) => h('div', {},
      group('Output', segmented([['one', 'One multi-page TIFF'], ['each', 'One TIFF per image']], state.opts.combine, (v) => { state.opts.combine = v; })),
      group('Compression', segmented([['deflate', 'Deflate (lossless, smaller)'], ['none', 'None (most compatible)']], state.opts.compression, (v) => { state.opts.compression = v; }))),
    async run(state, status) {
      const canvases = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Reading ${f.name}...`, i / state.files.length);
        const u8 = new Uint8Array(await f.slice(0, 8).arrayBuffer());
        if (isTiff(u8) || isPsd(u8) || isTga(f.name)) {
          const o = await openCached(f);
          o.pages.forEach((p) => canvases.push({ canvas: p.canvas, file: f }));
        } else {
          const d = await decode(f);
          const c = document.createElement('canvas');
          c.width = d.width; c.height = d.height;
          c.getContext('2d').drawImage(d.src, 0, 0);
          d.close();
          canvases.push({ canvas: c, file: f });
        }
      }
      status.busy('Writing TIFF...', 0.95);
      const opt = { compression: state.opts.compression };
      if (state.opts.combine === 'one') {
        const blob = await encodeTiff(canvases.map((x) => x.canvas), opt);
        return [{ name: `${canvases.length > 1 ? 'images' : baseName(canvases[0].file.name)}.tif`, blob, note: `${canvases.length} page${canvases.length > 1 ? 's' : ''}`, preview: false }];
      }
      const items = [];
      for (const x of canvases) items.push({ name: `${baseName(x.file.name)}.tif`, blob: await encodeTiff([x.canvas], opt), note: `${x.canvas.width}×${x.canvas.height}`, preview: false });
      return { items, zipName: 'tiff-images.zip' };
    },
  });
}
