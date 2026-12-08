import { simpleTool, h, field, segmented, numberInput, checkbox, colorInput, slider } from '../../ui.js';
import { prepareSvg, decodeSvg, encode, outName, availableFormats, flatten } from './_image-lib.js';

export async function mount(root) {
  const formats = await availableFormats(['png', 'jpg', 'webp']);
  simpleTool(root, {
    accept: '.svg,image/svg+xml',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose SVG files',
    dropHint: 'Rendered as vectors, so they stay sharp at any size.',
    describe: async (f) => { try { const s = await prepareSvg(f); return `${Math.round(s.width)}×${Math.round(s.height)}`; } catch { return 'invalid SVG'; } },
    actionLabel: 'Convert',
    defaults: { mode: 'scale', scale: 2, width: 1024, format: 'png', transparent: true, bg: '#ffffff', quality: 92 },
    options: (state) => {
      const o = state.opts;
      const scaleF = field('Scale', segmented([[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×'], [8, '8×']], o.scale, (v) => { o.scale = v; }));
      const widthF = field('Width (px)', numberInput(o.width, { min: 1, max: 16000, onChange: (v) => { o.width = v; } }), 'Height follows the SVG\'s aspect ratio.');
      const bgF = field('Background color', colorInput(o.bg, (v) => { o.bg = v; }));
      const tr = checkbox('Transparent background', o.transparent, (v) => { o.transparent = v; sync(); });
      const q = field('Quality', slider(o.quality, { min: 10, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
      const sync = () => {
        scaleF.hidden = o.mode !== 'scale'; widthF.hidden = o.mode !== 'width';
        tr.hidden = o.format === 'jpg'; bgF.hidden = o.transparent && o.format !== 'jpg';
        q.hidden = o.format === 'png';
      };
      sync();
      return h('div', {},
        field('Output format', segmented(formats, o.format, (v) => { o.format = v; sync(); })),
        field('Size', segmented([['scale', 'Scale factor'], ['width', 'Exact width']], o.mode, (v) => { o.mode = v; sync(); })),
        scaleF, widthF, tr, bgF, q);
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Rendering ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const info = await prepareSvg(f);
        const width = o.mode === 'scale' ? info.width * o.scale : o.width;
        if (width * (info.height / info.width) > 16000 || width > 16000) throw new Error(`${f.name}: output would be larger than 16000 px. Choose a smaller size.`);
        const dec = await decodeSvg(f, Math.round(width));
        let canvas = dec.src;
        if (!o.transparent || o.format === 'jpg') canvas = flatten(canvas, o.bg);
        items.push({ name: outName(f, o.format === 'jpg' ? 'jpg' : o.format), blob: await encode(canvas, o.format, o.quality / 100, { background: o.bg }), note: `${canvas.width}×${canvas.height}` });
      }
      return { items, zipName: 'svg-images.zip' };
    },
  });
}
