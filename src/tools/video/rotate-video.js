import { h, field, segmented, checkbox, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, getDuration, outName, videoArgs } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const ROT = [['0', 'None'], ['90', '90° right'], ['180', '180°'], ['270', '90° left']];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { rot: '90', hflip: false, vflip: false },
    actionLabel: 'Rotate video',
    options(state, ctx) {
      const s = state.opts;
      const apply = () => {
        const v = ctx.preview && ctx.preview.media;
        if (!v) return;
        const r = +s.rot;
        // Shrink when turned sideways so the rotated frame stays inside the player box.
        const W = v.clientWidth || 1;
        const H = v.clientHeight || 1;
        const k = r % 180 ? Math.min(W / H, H / W) : 1;
        // Rotate first, then mirror in screen space: same order as the ffmpeg filters below.
        v.style.transform = `scale(${s.hflip ? -1 : 1}, ${s.vflip ? -1 : 1}) rotate(${r}deg) scale(${k})`;
        v.style.transition = 'transform .25s';
        v.parentElement.style.overflow = 'hidden';
      };
      ctx.preview.ready.then(() => setTimeout(apply, 50));
      return h('div', { class: 'stack' },
        field('Rotate', segmented(ROT, s.rot, (v) => { s.rot = v; apply(); })),
        h('div', { class: 'row' },
          checkbox('Flip horizontally (mirror)', s.hflip, (v) => { s.hflip = v; apply(); }),
          checkbox('Flip vertically', s.vflip, (v) => { s.vflip = v; apply(); })),
        h('p', { class: 'note' }, 'The preview shows the result. The video is re-encoded at high quality.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const filters = [];
      if (s.rot === '90') filters.push('transpose=1');
      else if (s.rot === '180') filters.push('hflip', 'vflip');
      else if (s.rot === '270') filters.push('transpose=2');
      if (s.hflip) filters.push('hflip');
      if (s.vflip) filters.push('vflip');
      if (!filters.length) throw new Error('Choose a rotation or flip first.');
      filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
      const fmt = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const duration = await getDuration(f, (x) => status.busy(x));
      const name = inName(f);
      const out = `out.${fmt}`;
      const args = ['-i', name, '-vf', filters.join(','), ...videoArgs(fmt, 'high'), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: 'Rotating' });
      return [{ name: outName(f, '-rotated', fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}
