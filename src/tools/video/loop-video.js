import { h, field, segmented, numberInput, formatTime } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, outName, getDuration, videoArgs, parseTime, timeStr, EVEN } from './_media-common.js';
import { copyExt } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { by: 'times', times: 3, target: 60, method: 'copy' },
    actionLabel: 'Loop video',
    options(state, ctx) {
      const s = state.opts;
      const sum = h('div', { class: 'mt-len' });
      const upd = () => {
        if (!Number.isFinite(s.duration)) { sum.textContent = ''; return; }
        const total = s.by === 'times' ? s.duration * s.times : s.target;
        sum.replaceChildren(h('span', {}, 'Result length: ', h('strong', { class: 'mono' }, formatTime(total))));
      };
      ctx.preview.ready.then((i) => { s.duration = i.duration; upd(); });
      const timesBox = field('Number of plays', numberInput(s.times, { min: 2, max: 100, onChange: (v) => { if (Number.isFinite(v)) s.times = Math.round(v); upd(); } }), 'Total number of times the clip plays, including the first.');
      const targetIn = h('input', { class: 'input mono', value: timeStr(s.target), onchange: () => { const t = parseTime(targetIn.value); if (Number.isFinite(t) && t > 0) s.target = t; targetIn.value = timeStr(s.target); upd(); } });
      const targetBox = field('Target length', targetIn, 'For example 60, 1:30 or 0:10:00. The last loop is cut off at this point.');
      timesBox.hidden = s.by !== 'times';
      targetBox.hidden = s.by === 'times';
      upd();
      return h('div', { class: 'stack' },
        field('Loop', segmented([['times', 'A number of times'], ['target', 'To a target length']], s.by, (v) => { s.by = v; timesBox.hidden = v !== 'times'; targetBox.hidden = v === 'times'; upd(); })),
        timesBox, targetBox, sum,
        field('Method', segmented([['copy', 'Fast (no re-encode)'], ['encode', 'Re-encode (most compatible)']], s.method, (v) => { s.method = v; })),
        h('p', { class: 'note' }, 'Fast copies the original video and audio, so quality is unchanged. Choose re-encode if the result stutters at the loop points in your player.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const d = await getDuration(f, (m) => status.busy(m));
      if (!Number.isFinite(d) || d <= 0) throw new Error('Could not read the video length.');
      const total = s.by === 'times' ? d * s.times : s.target;
      if (total > 6 * 3600) throw new Error('That would make a video longer than 6 hours. Choose fewer loops.');
      const name = inName(f);
      const loops = s.by === 'times' ? String(Math.max(1, s.times) - 1) : '-1';
      let ext;
      const args = ['-stream_loop', loops, '-i', name];
      if (s.by === 'target') args.push('-t', total.toFixed(3));
      if (s.method === 'copy') {
        ext = copyExt(f);
        args.push('-map', '0:v?', '-map', '0:a?', '-c', 'copy', '-sn', '-dn');
        if (ext === 'mp4' || ext === 'mov') args.push('-movflags', '+faststart');
      } else {
        ext = copyExt(f) === 'webm' ? 'webm' : 'mp4';
        args.push('-vf', EVEN, ...videoArgs(ext, 'high'));
      }
      const out = `out.${ext}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: total, label: 'Looping' });
      return [{ name: outName(f, s.by === 'times' ? `-x${s.times}` : '-looped', ext), blob: outBlob(res.data, MIME[ext] || 'video/mp4'), note: formatTime(total) }];
    },
  });
}
