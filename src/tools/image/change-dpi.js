import { h, simpleTool, field, numberInput, segmented, select, makeCanvas, canvasToBlob } from '../../ui.js';
import { decode, outName } from './_image-lib.js';
import { group } from './_image2-common.js';
import { readDpi, setJpegDpi, setPngDpi, isJpeg, isPng } from './_image2-dpi.js';

const PRESETS = [[72, '72'], [96, '96'], [150, '150'], [200, '200'], [300, '300'], [600, '600']];
const dimsCache = new WeakMap();

async function info(file) {
  if (dimsCache.has(file)) return dimsCache.get(file);
  const u8 = new Uint8Array(await file.arrayBuffer());
  let w = 0, hh = 0;
  try { const d = await decode(file); w = d.width; hh = d.height; d.close(); } catch { /* ignore */ }
  const r = { w, h: hh, dpi: readDpi(u8), kind: isJpeg(u8) ? 'jpg' : isPng(u8) ? 'png' : 'other' };
  dimsCache.set(file, r);
  return r;
}

export async function mount(root) {
  simpleTool(root, {
    accept: 'image/jpeg,image/png,.jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.heic,.heif',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose JPG or PNG images',
    dropHint: 'DPI is changed in the file header only: pixels and quality stay exactly the same. Other formats are converted to PNG.',
    describe: async (f) => { const i = await info(f); return `${i.w}×${i.h} · ${i.dpi ? `${i.dpi.x} dpi` : 'no DPI set'}`; },
    defaults: { dpi: 300, otherFmt: 'png' },
    actionLabel: 'Change DPI',
    onFiles: async (state) => { await Promise.all(state.files.map(info)); },
    options: (state) => {
      const sizeBox = h('div', { class: 'note' });
      const num = numberInput(state.opts.dpi, { min: 1, max: 65535, onChange: (v) => { if (v >= 1 && v <= 65535) { state.opts.dpi = Math.round(v); upd(); } } });
      const upd = () => {
        const f = state.files[0];
        const i = f && dimsCache.get(f);
        if (!i || !i.w) { sizeBox.textContent = ''; return; }
        const d = state.opts.dpi;
        const win = i.w / d, hin = i.h / d;
        sizeBox.replaceChildren(h('strong', {}, `Print size at ${d} dpi: `), `${win.toFixed(2)} × ${hin.toFixed(2)} in (${(win * 2.54).toFixed(1)} × ${(hin * 2.54).toFixed(1)} cm)`,
          state.files.length > 1 ? h('span', { class: 'i2-hint' }, ` (for ${f.name})`) : null);
      };
      upd();
      const hasOther = state.files.some((f) => dimsCache.get(f) && dimsCache.get(f).kind === 'other');
      return h('div', {},
        group('DPI', segmented(PRESETS, PRESETS.some(([v]) => v === state.opts.dpi) ? state.opts.dpi : null, (v) => { state.opts.dpi = v; num.value = v; upd(); })),
        field('Custom DPI', num, '300 is standard for print; 72/96 for screens.'),
        sizeBox,
        hasOther ? field('Non-JPG/PNG files are saved as', select([['png', 'PNG (lossless)'], ['jpg', 'JPG']], state.opts.otherFmt, (v) => { state.opts.otherFmt = v; })) : null);
    },
    async run(state, status) {
      const dpi = state.opts.dpi;
      if (!(dpi >= 1 && dpi <= 65535)) throw new Error('Enter a DPI between 1 and 65535.');
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Updating ${f.name}...`, i / state.files.length);
        let u8 = new Uint8Array(await f.arrayBuffer());
        let kind = isJpeg(u8) ? 'jpg' : isPng(u8) ? 'png' : null;
        let note = 'lossless (pixels unchanged)';
        if (!kind) {
          const d = await decode(f);
          const c = makeCanvas(d.width, d.height);
          const ctx = c.getContext('2d');
          if (state.opts.otherFmt === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(d.src, 0, 0);
          d.close();
          kind = state.opts.otherFmt;
          u8 = new Uint8Array(await (await canvasToBlob(c, kind === 'jpg' ? 'image/jpeg' : 'image/png', 0.95)).arrayBuffer());
          note = `converted to ${kind.toUpperCase()}`;
        }
        const out = kind === 'jpg' ? setJpegDpi(u8, dpi) : setPngDpi(u8, dpi);
        items.push({ name: outName(f, kind === 'jpg' ? (/\.jpe?g$/i.test(f.name) ? f.name.split('.').pop().toLowerCase() : 'jpg') : 'png', `-${dpi}dpi`), blob: new Blob([out], { type: kind === 'jpg' ? 'image/jpeg' : 'image/png' }), note: `${dpi} dpi · ${note}` });
      }
      return items;
    },
  });
}
