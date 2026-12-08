import { h, field, select, slider, checkbox } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, inName, runJob, rangeEditor, outName } from './_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

const WIDTHS = [['240', '240 px'], ['320', '320 px'], ['480', '480 px'], ['640', '640 px'], ['800', '800 px'], ['0', 'Original']];
const DITHER = [['sierra2_4a', 'Smooth (dithered)'], ['bayer:bayer_scale=3', 'Patterned'], ['none', 'Flat colors (smallest)']];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: 'Short clips (under ~30 seconds) make the best GIFs.',
    defaults: { fps: 12, width: '480', dither: 'sierra2_4a', loop: true },
    actionLabel: 'Create GIF',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.start = 0; s.end = null; s.duration = null; }
      const slot = h('div', {}, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Reading video...'));
      ctx.preview.ready.then((info) => {
        if (!Number.isFinite(info.duration) || info.duration <= 0) { slot.replaceChildren(h('div', { class: 'note warn' }, 'Could not read the video length.')); return; }
        s.duration = info.duration;
        if (s.end == null) s.end = Math.min(info.duration, s.start + 5);
        const ed = rangeEditor({ duration: info.duration, media: ctx.preview.media && !ctx.preview.media.hidden ? ctx.preview.media : null, start: s.start, end: s.end, onChange: (a, b) => { s.start = a; s.end = b; }, lengthLabel: 'GIF length' });
        ctx.bag.push(ed.destroy);
        slot.replaceChildren(ed.el);
      });
      return h('div', { class: 'stack' },
        slot,
        h('div', { class: 'grid2' },
          field('Width', select(WIDTHS, s.width, (v) => { s.width = v; })),
          field('Colors', select(DITHER, s.dither, (v) => { s.dither = v; }))),
        field('Frame rate', slider(s.fps, { min: 5, max: 30, step: 1, format: (v) => `${v} fps`, onChange: (v) => { s.fps = v; } })),
        checkbox('Loop forever', s.loop, (v) => { s.loop = v; }),
        h('p', { class: 'note' }, 'Higher frame rates and widths look smoother but make bigger files.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (s.duration == null) throw new Error('The video is still loading. Try again in a moment.');
      const len = s.end - s.start;
      if (!(len > 0.05)) throw new Error('The selection is empty.');
      const w = +s.width;
      const scale = w ? `scale='min(${w},iw)':-2:flags=lanczos` : 'scale=trunc(iw/2)*2:-2:flags=lanczos';
      const graph = `[0:v]fps=${s.fps},${scale},split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=${s.dither}`;
      const name = inName(f);
      const args = ['-ss', s.start.toFixed(3), '-t', len.toFixed(3), '-i', name, '-filter_complex', graph, '-loop', s.loop ? '0' : '-1', 'out.gif'];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: 'out.gif', duration: len, label: 'Creating GIF' });
      return [{ name: outName(f, '', 'gif'), blob: outBlob(res.data, 'image/gif') }];
    },
  });
}
