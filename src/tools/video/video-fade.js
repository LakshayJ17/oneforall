import { h, field, numberInput, checkbox, segmented, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, videoArgs, EVEN } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { audioCopyable } from '../audio/_media3-common.js';

/** Filter strings for a fade. Exported for tests. */
export function fadeFilters(s, D) {
  const st = Math.max(0, D - s.fadeOut).toFixed(3);
  const v = [], a = [];
  if (s.fadeIn > 0) { v.push(`fade=t=in:st=0:d=${s.fadeIn}:color=${s.color}`); a.push(`afade=t=in:st=0:d=${s.fadeIn}`); }
  if (s.fadeOut > 0) { v.push(`fade=t=out:st=${st}:d=${s.fadeOut}:color=${s.color}`); a.push(`afade=t=out:st=${st}:d=${s.fadeOut}`); }
  return { v: v.join(','), a: a.join(',') };
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { fadeIn: 1, fadeOut: 1, color: 'black', video: true, audio: true },
    actionLabel: 'Add fade',
    options(state) {
      const s = state.opts;
      return h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('Fade in (seconds)', numberInput(s.fadeIn, { min: 0, step: 0.1, onChange: (v) => { s.fadeIn = v >= 0 ? v : 0; } })),
          field('Fade out (seconds)', numberInput(s.fadeOut, { min: 0, step: 0.1, onChange: (v) => { s.fadeOut = v >= 0 ? v : 0; } }))),
        field('Fade from / to', segmented([['black', 'Black'], ['white', 'White']], s.color, (v) => { s.color = v; })),
        checkbox('Fade the picture', s.video, (v) => { s.video = v; }),
        checkbox('Fade the sound', s.audio, (v) => { s.audio = v; }),
        h('p', { class: 'field-hint' }, 'Set a length to 0 to skip that fade. If you only fade the sound, the picture is copied without re-encoding.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!(s.fadeIn > 0) && !(s.fadeOut > 0)) throw new Error('Set a fade-in or fade-out length above 0.');
      if (!s.video && !s.audio) throw new Error('Choose to fade the picture, the sound, or both.');
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      const D = p.duration;
      if (!(D > 0)) throw new Error('Could not read the length of this video.');
      if (s.fadeIn + s.fadeOut > D + 0.01) throw new Error(`The fades (${(s.fadeIn + s.fadeOut).toFixed(1)} s) are longer than the video (${D.toFixed(1)} s).`);
      const fl = fadeFilters(s, D);
      const name = inName(f);
      const fmt = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const doA = s.audio && p.hasAudio;
      const args = ['-i', name, '-map', '0:v:0', '-map', '0:a:0?'];
      const enc = videoArgs(fmt, 'high', { audio: p.hasAudio });
      const ai = enc.indexOf('-c:a');
      const vEnc = enc.filter((x, i) => ai < 0 || i < ai || i > ai + 3); // video part (+ movflags, -sn/-dn)
      const aEnc = ai >= 0 ? enc.slice(ai, ai + 4) : [];
      // What is not faded is copied untouched: no quality loss, much faster.
      const canCopyAudio = audioCopyable(fmt, p.acodec);
      const canCopyVideo = fmt === 'webm' ? /vp8|vp9|av1/.test(p.vcodec) : /h264|hevc|h265|mpeg4|av1/.test(p.vcodec);
      if (s.video || !canCopyVideo) { args.push('-vf', `${s.video ? `${fl.v},` : ''}${EVEN}`); args.push(...vEnc); } else args.push('-c:v', 'copy', ...vEnc.filter((x, i, l) => !['-c:v', '-preset', '-crf', '-pix_fmt', '-deadline', '-cpu-used', '-b:v'].includes(x) && !['-c:v', '-preset', '-crf', '-pix_fmt', '-deadline', '-cpu-used', '-b:v'].includes(l[i - 1])));
      if (p.hasAudio) {
        if (doA) args.push('-af', fl.a, ...aEnc);
        else if (canCopyAudio) args.push('-c:a', 'copy');
        else args.push(...aEnc);
      }
      const out = `out.${fmt}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: D, label: 'Adding fade' });
      return [{ name: outName(f, '-fade', fmt), blob: outBlob(res.data, MIME[fmt]), note: [s.fadeIn > 0 ? `in ${s.fadeIn}s` : '', s.fadeOut > 0 ? `out ${s.fadeOut}s` : '', s.audio && !p.hasAudio ? 'no sound track' : ''].filter(Boolean).join(' · ') }];
    },
  });
}
