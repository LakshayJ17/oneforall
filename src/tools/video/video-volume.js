import { h, field, segmented, slider } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, outName, getDuration, ffProbe } from './_media-common.js';
import { audioCodecFor, copyExt } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'db', db: 6, pct: 150 },
    actionLabel: 'Change volume',
    options(state) {
      const s = state.opts;
      const dbBox = field('Gain', slider(s.db, { min: -30, max: 30, step: 1, format: (v) => `${v > 0 ? '+' : ''}${v} dB`, onChange: (v) => { s.db = v; } }), '+6 dB is roughly twice as loud; −6 dB about half.');
      const pctBox = field('Volume', slider(s.pct, { min: 0, max: 500, step: 5, format: (v) => `${v}%`, onChange: (v) => { s.pct = v; } }), '100% keeps the current level. 0% makes it silent.');
      const normBox = h('p', { class: 'note' }, 'Normalize evens out the loudness to the −14 LUFS level used by YouTube and Spotify, without clipping.');
      const show = () => { dbBox.hidden = s.mode !== 'db'; pctBox.hidden = s.mode !== 'pct'; normBox.hidden = s.mode !== 'norm'; };
      show();
      return h('div', { class: 'stack' },
        field('Adjust by', segmented([['db', 'Decibels'], ['pct', 'Percent'], ['norm', 'Normalize']], s.mode, (v) => { s.mode = v; show(); })),
        dbBox, pctBox, normBox,
        h('p', { class: 'note' }, 'Only the sound is processed; the picture is copied without re-encoding.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const p = await ffProbe(f, (m) => status.busy(m));
      if (!p.hasAudio) throw new Error('This video has no audio track to change.');
      const D = await getDuration(f);
      const ext = copyExt(f);
      const name = inName(f);
      let af;
      if (s.mode === 'db') af = `volume=${s.db}dB`;
      else if (s.mode === 'pct') af = `volume=${(s.pct / 100).toFixed(3)}`;
      else af = 'loudnorm=I=-14:TP=-1.5:LRA=11';
      // Prevent clipping when boosting.
      if ((s.mode === 'db' && s.db > 0) || (s.mode === 'pct' && s.pct > 100)) af += ',alimiter=limit=0.97:level=false';
      const args = ['-i', name, '-map', '0:v?', '-map', '0:a:0', '-c:v', 'copy', '-af', af, ...audioCodecFor(ext), '-sn', '-dn'];
      // loudnorm upsamples to 192 kHz internally; bring it back to a normal rate.
      if (s.mode === 'norm') args.push('-ar', '48000');
      if (ext === 'mp4' || ext === 'mov') args.push('-movflags', '+faststart');
      args.push(`out.${ext}`);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: `out.${ext}`, duration: D, label: 'Adjusting volume' });
      return [{ name: outName(f, '-volume', ext), blob: outBlob(res.data, MIME[ext] || 'video/mp4') }];
    },
  });
}
