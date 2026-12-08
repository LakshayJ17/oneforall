import { simpleTool, h, field, slider, colorInput, segmented } from '../../ui.js';
import { IMAGE_ACCEPT, decode, drawScaled, encode, outName, describeDims, availableFormats, FORMATS, fitWithin } from './_image-lib.js';

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'png', 'webp', 'avif', 'bmp', 'gif', 'ico']);
  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images',
    dropHint: 'Converts JPG, PNG, WEBP, AVIF, GIF, BMP, SVG, ICO and HEIC.',
    describe: describeDims,
    actionLabel: 'Convert images',
    defaults: { format: 'png', quality: 90, bg: '#ffffff' },
    options: (state) => {
      const o = state.opts;
      const q = field('Quality', slider(o.quality, { min: 10, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
      const bg = field('Background for transparent areas', colorInput(o.bg, (v) => { o.bg = v; }), 'JPG has no transparency, so transparent pixels are filled with this color.');
      const icoNote = h('p', { class: 'note' }, 'ICO output is resized to fit 256×256 (the largest icon size). For a full favicon set, use the Favicon Generator.');
      const gifNote = h('p', { class: 'note' }, 'GIF supports 256 colors, so photos may show some banding.');
      const sync = () => {
        q.hidden = !FORMATS[o.format].lossy;
        bg.hidden = o.format !== 'jpg';
        icoNote.hidden = o.format !== 'ico';
        gifNote.hidden = o.format !== 'gif';
      };
      sync();
      return h('div', {},
        field('Convert to', segmented(formats, o.format, (v) => { o.format = v; sync(); })),
        q, bg, icoNote, gifNote,
        formats.some(([k]) => k === 'avif') ? null : h('p', { class: 'field-hint' }, 'AVIF output is not available in this browser.'));
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Converting ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const dec = await decode(f);
        try {
          let w = dec.width, hh = dec.height;
          if (o.format === 'ico') [w, hh] = fitWithin(w, hh, 256, 256);
          let canvas = drawScaled(dec, w, hh);
          if (o.format === 'ico' && w !== hh) {
            // Icons must be square: center on a transparent square canvas.
            const s = Math.max(w, hh);
            const sq = document.createElement('canvas');
            sq.width = s; sq.height = s;
            sq.getContext('2d').drawImage(canvas, (s - w) / 2, (s - hh) / 2);
            canvas = sq;
          }
          const blob = await encode(canvas, o.format, o.quality / 100, { background: o.bg });
          items.push({ name: outName(f, FORMATS[o.format].ext), blob, note: `${canvas.width}×${canvas.height}` });
        } finally { dec.close(); }
      }
      return { items, zipName: `converted-${o.format}.zip` };
    },
  });
}
