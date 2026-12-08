import { simpleTool, h, field, slider, segmented } from '../../ui.js';
import { heicToBlob, decode, drawScaled, encode, outName } from './_image-lib.js';

export async function mount(root) {
  simpleTool(root, {
    accept: '.heic,.heif,image/heic,image/heif',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose HEIC photos',
    dropHint: 'iPhone / iPad photos (.heic, .heif). Converted on your device.',
    actionLabel: 'Convert',
    defaults: { format: 'jpg', quality: 90 },
    options: (state) => {
      const o = state.opts;
      const q = field('Quality', slider(o.quality, { min: 30, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
      q.hidden = o.format === 'png';
      return h('div', {},
        field('Convert to', segmented([['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WEBP']], o.format, (v) => { o.format = v; q.hidden = v === 'png'; })),
        q,
        h('p', { class: 'note' }, 'Decoding HEIC is CPU-intensive; large batches can take a few seconds per photo. Live Photo/burst files convert their primary image.'));
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Decoding ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        // heic2any outputs lossless PNG; we then encode once to the target format (avoids double JPEG loss).
        let blob;
        if (o.format === 'jpg') {
          blob = await heicToBlob(f, 'image/jpeg', o.quality / 100);
        } else {
          const png = await heicToBlob(f, 'image/png');
          if (o.format === 'png') blob = png;
          else {
            const dec = await decode(png);
            try { blob = await encode(drawScaled(dec, dec.width, dec.height), 'webp', o.quality / 100); } finally { dec.close(); }
          }
        }
        items.push({ name: outName(f, o.format), blob });
      }
      return { items, zipName: `heic-to-${o.format}.zip` };
    },
  });
}
