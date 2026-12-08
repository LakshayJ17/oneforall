import { h, field, segmented, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, rangeEditor, videoArgs, outName, EVEN } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const COPY_EXT = ['mp4', 'mov', 'mkv', 'webm', 'm4v', 'avi', 'ts', 'flv'];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'precise' },
    actionLabel: 'Trim video',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.start = 0; s.end = null; s.duration = null; }
      const slot = h('div', { class: 'mt-range-slot' }, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Reading video...'));
      ctx.preview.ready.then((info) => {
        if (!Number.isFinite(info.duration) || info.duration <= 0) { slot.replaceChildren(h('div', { class: 'note warn' }, 'Could not read the video length.')); return; }
        s.duration = info.duration;
        if (s.end == null || s.end > info.duration) s.end = info.duration;
        const ed = rangeEditor({ duration: info.duration, media: ctx.preview.media && !ctx.preview.media.hidden ? ctx.preview.media : null, start: s.start, end: s.end, onChange: (a, b) => { s.start = a; s.end = b; }, lengthLabel: 'New length' });
        ctx.bag.push(ed.destroy);
        slot.replaceChildren(ed.el);
      });
      return h('div', { class: 'stack' },
        slot,
        field('Cutting mode', segmented([['precise', 'Precise (re-encode)'], ['fast', 'Fast (no re-encode)']], s.mode, (v) => { s.mode = v; })),
        h('p', { class: 'note' }, 'Precise cuts on the exact frame. Fast keeps the original quality and is much quicker, but cuts start at the nearest keyframe, so the clip may begin slightly earlier.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (s.duration == null) throw new Error('The video is still loading. Try again in a moment.');
      const start = s.start;
      const len = s.end - s.start;
      if (!(len > 0.05)) throw new Error('The selection is empty. Move the end handle after the start.');
      const name = inName(f);
      let ext, args;
      if (s.mode === 'fast') {
        const e = extOf(f.name);
        ext = COPY_EXT.includes(e) ? (e === 'm4v' ? 'mp4' : e) : 'mkv';
        args = ['-ss', start.toFixed(3), '-i', name, '-t', len.toFixed(3), '-map', '0:v?', '-map', '0:a?', '-c', 'copy', '-avoid_negative_ts', 'make_zero', '-sn', '-dn'];
        if (ext === 'mp4' || ext === 'mov') args.push('-movflags', '+faststart');
      } else {
        ext = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
        args = ['-ss', start.toFixed(3), '-i', name, '-t', len.toFixed(3), '-vf', EVEN, ...videoArgs(ext, 'high')];
      }
      const out = `out.${ext}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: len, label: 'Trimming' });
      return [{ name: outName(f, '-trimmed', ext), blob: outBlob(res.data, MIME[ext] || 'video/mp4') }];
    },
  });
}
