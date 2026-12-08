import { h, field, segmented, numberInput } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, outName, audioArgs, rangeEditor, computePeaks } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, OGG, FLAC and more. Great for ringtones and clips.',
    defaults: { mode: 'keep', fadeIn: 0, fadeOut: 0, fmt: 'same', bitrate: 192 },
    actionLabel: 'Trim audio',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.start = 0; s.end = null; s.duration = null; s.peaks = computePeaks(f); }
      const slot = h('div', {}, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Reading audio...'));
      ctx.preview.ready.then((info) => {
        if (!Number.isFinite(info.duration) || info.duration <= 0) { slot.replaceChildren(h('div', { class: 'note warn' }, 'Could not read the audio length.')); return; }
        s.duration = info.duration;
        if (s.end == null || s.end > info.duration) s.end = info.duration;
        const ed = rangeEditor({ duration: info.duration, media: ctx.preview.media && !ctx.preview.media.hidden ? ctx.preview.media : null, peaks: s.peaks, start: s.start, end: s.end, onChange: (a, b) => { s.start = a; s.end = b; } });
        ctx.bag.push(ed.destroy);
        slot.replaceChildren(ed.el);
      });
      return h('div', { class: 'stack' },
        slot,
        field('Selection', segmented([['keep', 'Keep selection'], ['remove', 'Remove selection']], s.mode, (v) => { s.mode = v; })),
        h('div', { class: 'grid2' },
          field('Fade in (s)', numberInput(s.fadeIn, { min: 0, max: 30, step: 0.5, onChange: (v) => { s.fadeIn = v || 0; } })),
          field('Fade out (s)', numberInput(s.fadeOut, { min: 0, max: 30, step: 0.5, onChange: (v) => { s.fadeOut = v || 0; } }))),
        audioOutputFields(s, { allowSame: true }));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (s.duration == null) throw new Error('The audio is still loading. Try again in a moment.');
      const fmt = resolveFormat(s.fmt, f);
      const name = inName(f);
      const a = s.start;
      const b = s.end;
      let len;
      let args;
      const fades = (L) => {
        const fl = [];
        const fi = Math.min(s.fadeIn || 0, L / 2);
        const fo = Math.min(s.fadeOut || 0, L / 2);
        if (fi > 0) fl.push(`afade=t=in:st=0:d=${fi.toFixed(3)}`);
        if (fo > 0) fl.push(`afade=t=out:st=${(L - fo).toFixed(3)}:d=${fo.toFixed(3)}`);
        return fl;
      };
      if (s.mode === 'keep') {
        len = b - a;
        if (!(len > 0.05)) throw new Error('The selection is empty.');
        const fl = fades(len);
        args = ['-ss', a.toFixed(3), '-i', name, '-t', len.toFixed(3), '-map', '0:a:0'];
        if (fl.length) args.push('-af', fl.join(','));
      } else {
        const D = s.duration;
        len = D - (b - a);
        if (!(len > 0.05)) throw new Error('Removing the selection would leave nothing.');
        const segs = [];
        if (a > 0.01) segs.push(`[0:a:0]atrim=0:${a.toFixed(3)},asetpts=PTS-STARTPTS[s0]`);
        if (b < D - 0.01) segs.push(`[0:a:0]atrim=start=${b.toFixed(3)},asetpts=PTS-STARTPTS[s1]`);
        const labels = segs.map((x) => x.slice(x.lastIndexOf('[')));
        const fl = fades(len);
        const tail = fl.length ? `,${fl.join(',')}` : '';
        let graph;
        if (labels.length === 2) graph = `${segs.join(';')};${labels.join('')}concat=n=2:v=0:a=1${tail}[out]`;
        else graph = `${segs[0].replace(/\[s\d\]$/, '')}${tail}[out]`;
        args = ['-i', name, '-filter_complex', graph, '-map', '[out]'];
      }
      const out = `out.${fmt}`;
      args.push(...audioArgs(fmt, { bitrate: s.bitrate }), out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: len, label: 'Trimming' });
      return [{ name: outName(f, '-trimmed', fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}
