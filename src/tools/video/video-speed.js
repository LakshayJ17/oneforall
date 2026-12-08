import { h, field, segmented, numberInput, checkbox, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, videoArgs, atempoChain } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const SPEEDS = [['0.25', '0.25×'], ['0.5', '0.5×'], ['0.75', '0.75×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×'], ['3', '3×'], ['4', '4×'], ['custom', 'Custom']];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { speed: '2', custom: 1.5, keepAudio: true },
    actionLabel: 'Change speed',
    options(state, ctx) {
      const s = state.opts;
      const customF = field('Custom speed (0.1× - 16×)', numberInput(s.custom, { min: 0.1, max: 16, step: 0.05, onChange: (v) => { s.custom = v; upd(); } }));
      const est = h('p', { class: 'note' });
      let dur = NaN;
      const sp = () => (s.speed === 'custom' ? s.custom : +s.speed);
      const upd = () => {
        customF.hidden = s.speed !== 'custom';
        const v = sp();
        if (ctx.preview && ctx.preview.media && v >= 0.0625 && v <= 16) ctx.preview.media.playbackRate = v;
        est.textContent = Number.isFinite(dur) && v > 0 ? `New length: about ${fmt(dur / v)} (was ${fmt(dur)}). The preview plays at the chosen speed.` : 'The preview plays at the chosen speed.';
      };
      ctx.preview.ready.then((i) => { dur = i.duration; upd(); });
      upd();
      return h('div', { class: 'stack' },
        field('Speed', segmented(SPEEDS, s.speed, (v) => { s.speed = v; upd(); })),
        customF,
        checkbox('Keep audio (pitch is preserved)', s.keepAudio, (v) => { s.keepAudio = v; }),
        est);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const v = s.speed === 'custom' ? s.custom : +s.speed;
      if (!(v >= 0.1 && v <= 16)) throw new Error('Speed must be between 0.1× and 16×.');
      if (v === 1) throw new Error('Speed 1× would not change anything.');
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      const name = inName(f);
      const fmt = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const withAudio = s.keepAudio && p.hasAudio;
      const graph = `[0:v]setpts=PTS/${v},scale=trunc(iw/2)*2:trunc(ih/2)*2[v]` + (withAudio ? `;[0:a]${atempoChain(v)}[a]` : '');
      const args = ['-i', name, '-filter_complex', graph, '-map', '[v]'];
      if (withAudio) args.push('-map', '[a]');
      args.push(...videoArgs(fmt, 'high', { audio: withAudio }));
      // Cap very high output frame rates when speeding up.
      if (v > 1 && p.fps) args.push('-r', String(Math.min(60, Math.round(p.fps * 100) / 100)));
      const out = `out.${fmt}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: p.duration / v, label: 'Changing speed' });
      return [{ name: outName(f, `-${v}x`, fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}

function fmt(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1);
  return m ? `${m}m ${s}s` : `${s}s`;
}
