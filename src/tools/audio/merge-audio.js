import { h, field, segmented, numberInput } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, ffProbe, audioArgs } from '../video/_media-common.js';
import { audioOutputFields } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose audio files',
    dropHint: 'Select two or more files, then drag to set the order. Formats can be mixed.',
    defaults: { join: 'concat', xfade: 2, gap: 0, fmt: 'mp3', bitrate: 192 },
    actionLabel: 'Merge audio',
    options(state) {
      const s = state.opts;
      const xf = field('Crossfade length (s)', numberInput(s.xfade, { min: 0.1, max: 15, step: 0.5, onChange: (v) => { s.xfade = v; } }));
      const gap = field('Silence between files (s)', numberInput(s.gap, { min: 0, max: 30, step: 0.5, onChange: (v) => { s.gap = v || 0; } }));
      const sync = () => { xf.hidden = s.join !== 'xfade'; gap.hidden = s.join !== 'concat'; };
      sync();
      return h('div', { class: 'stack' },
        field('Transition', segmented([['concat', 'Back to back'], ['xfade', 'Crossfade']], s.join, (v) => { s.join = v; sync(); })),
        xf, gap,
        audioOutputFields(s));
    },
    async run(state, status) {
      const s = state.opts;
      const files = state.files;
      const probes = [];
      for (const f of files) {
        status.busy(`Reading ${f.name}...`);
        const p = await ffProbe(f, (x) => status.busy(x));
        if (!p.hasAudio) throw new Error(`"${f.name}" has no audio track.`);
        probes.push(p);
      }
      const inputs = files.map((f, i) => ({ name: inName(f, i), file: f }));
      const norm = (i) => `[${i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[n${i}]`;
      const parts = files.map((_, i) => norm(i));
      let total = probes.reduce((a, p) => a + (p.duration || 0), 0);
      if (s.join === 'xfade') {
        const d = s.xfade;
        if (!(d > 0)) throw new Error('Enter a crossfade length above 0.');
        const shortest = Math.min(...probes.map((p) => p.duration || Infinity));
        if (d >= shortest) throw new Error(`The crossfade (${d}s) must be shorter than the shortest file (${shortest.toFixed(1)}s).`);
        let prev = 'n0';
        for (let i = 1; i < files.length; i++) {
          const lab = i === files.length - 1 ? 'out' : `x${i}`;
          parts.push(`[${prev}][n${i}]acrossfade=d=${d}:c1=tri:c2=tri[${lab}]`);
          prev = lab;
        }
        total -= d * (files.length - 1);
      } else {
        let seq = '';
        let n = 0;
        files.forEach((_, i) => {
          if (i > 0 && s.gap > 0) {
            parts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${s.gap},aformat=sample_fmts=fltp:channel_layouts=stereo[g${i}]`);
            seq += `[g${i}]`;
            n++;
          }
          seq += `[n${i}]`;
          n++;
        });
        parts.push(`${seq}concat=n=${n}:v=0:a=1[out]`);
        total += s.gap * (files.length - 1);
      }
      const fmt = s.fmt;
      const out = `out.${fmt}`;
      const args = [...inputs.flatMap((i) => ['-i', i.name]), '-filter_complex', parts.join(';'), '-map', '[out]', ...audioArgs(fmt, { bitrate: s.bitrate }), out];
      const [res] = await runJob(status, { inputs, args, output: out, duration: total, label: 'Merging' });
      return [{ name: `merged.${fmt}`, blob: outBlob(res.data, MIME[fmt]), note: `${files.length} files` }];
    },
  });
}
