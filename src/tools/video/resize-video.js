import { h, field, select, segmented, numberInput, checkbox } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, videoArgs, QUALITIES } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const PRESETS = [['2160', '4K (2160p)'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p'], ['240', '240p'], ['custom', 'Custom size'], ['percent', 'Percentage']];
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { preset: '720', w: 1280, h: 720, keep: true, fit: 'pad', pct: 50, fmt: 'mp4', quality: 'high' },
    actionLabel: 'Resize video',
    options(state, ctx) {
      const s = state.opts;
      const custom = h('div', { class: 'stack' });
      const pct = h('div');
      const info = h('p', { class: 'note' });
      let src = null;
      ctx.preview.ready.then((i) => { if (i.width) { src = i; if (s.forFile !== state.files[0]) { s.forFile = state.files[0]; s.w = i.width; s.h = i.height; } draw(); } });
      const target = () => {
        if (!src) return null;
        const { width: W, height: H } = src;
        if (s.preset === 'percent') return [even(W * s.pct / 100), even(H * s.pct / 100)];
        if (s.preset === 'custom') {
          if (s.keep) return [even(s.w), even(s.w * H / W)];
          return [even(s.w), even(s.h)];
        }
        const p = +s.preset; // applies to the shorter side, so portrait videos work too
        return W >= H ? [even(p * W / H), even(p)] : [even(p), even(p * H / W)];
      };
      const draw = () => {
        custom.hidden = s.preset !== 'custom';
        pct.hidden = s.preset !== 'percent';
        const t = target();
        info.textContent = t && src ? `${src.width}×${src.height} → ${t[0]}×${t[1]}` : 'Reading video size...';
        hField.hidden = s.keep;
        fitField.hidden = s.keep;
      };
      const wIn = numberInput(s.w, { min: 16, max: 7680, onChange: (v) => { s.w = v; draw(); } });
      const hIn = numberInput(s.h, { min: 16, max: 4320, onChange: (v) => { s.h = v; draw(); } });
      const hField = field('Height (px)', hIn);
      const fitField = field('When the aspect ratio changes', segmented([['pad', 'Add black bars'], ['crop', 'Crop to fill'], ['stretch', 'Stretch']], s.fit, (v) => { s.fit = v; }));
      custom.append(h('div', { class: 'grid2' }, field('Width (px)', wIn), hField), checkbox('Keep aspect ratio', s.keep, (v) => { s.keep = v; draw(); }), fitField);
      pct.append(field('Scale', numberInput(s.pct, { min: 5, max: 400, onChange: (v) => { s.pct = v; draw(); } }), 'Percent of the original size.'));
      draw();
      state.getTarget = target;
      return h('div', { class: 'stack' },
        field('New size', select(PRESETS, s.preset, (v) => { s.preset = v; draw(); })),
        custom, pct, info,
        h('div', { class: 'grid2' },
          field('Format', select([['mp4', 'MP4'], ['webm', 'WEBM'], ['mov', 'MOV'], ['mkv', 'MKV']], s.fmt, (v) => { s.fmt = v; })),
          field('Quality', select(QUALITIES, s.quality, (v) => { s.quality = v; }))));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      const t = state.getTarget && state.getTarget();
      if (!t || !(t[0] >= 2 && t[1] >= 2)) throw new Error('Enter a valid size.');
      if (t[0] > 7680 || t[1] > 7680) throw new Error('The new size is too large (max 7680 px).');
      const [W, H] = t;
      let vf;
      if (s.preset === 'custom' && !s.keep) {
        if (s.fit === 'pad') vf = `scale=${W}:${H}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1`;
        else if (s.fit === 'crop') vf = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
        else vf = `scale=${W}:${H},setsar=1`;
      } else vf = `scale=${W}:${H}:flags=lanczos,setsar=1`;
      const name = inName(f);
      const out = `out.${s.fmt}`;
      const args = ['-i', name, '-vf', vf, ...videoArgs(s.fmt, s.quality), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: p.duration, label: 'Resizing' });
      return [{ name: outName(f, `-${W}x${H}`, s.fmt), blob: outBlob(res.data, MIME[s.fmt]), note: `${W}×${H}` }];
    },
  });
}
