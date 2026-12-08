import { h, field, select, segmented, numberInput } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName } from './_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

const LEVELS = [['light', 'Light'], ['medium', 'Recommended'], ['strong', 'Strong']];
const CRF = { light: 24, medium: 28, strong: 33 };
const CAPS = [['0', 'Keep original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']];

/** Scale filter that caps the shorter side at `cap` px and keeps even dimensions. */
function capFilter(cap, w, h) {
  if (!cap || !w || !h || Math.min(w, h) <= cap) return 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  return w >= h ? `scale=-2:${cap}` : `scale=${cap}:-2`;
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'quality', level: 'medium', cap: '0', audio: '128', target: 10 },
    actionLabel: 'Compress video',
    showOriginalSize: true,
    options(state) {
      const s = state.opts;
      const q = h('div', { class: 'stack' }, field('Compression', segmented(LEVELS, s.level, (v) => { s.level = v; })));
      const t = h('div', { class: 'stack' }, field('Target size (MB)', numberInput(s.target, { min: 0.5, step: 0.5, onChange: (v) => { s.target = v; } }), 'Bitrate is calculated from the video length. Very small targets lower quality a lot.'));
      const sync = () => { q.hidden = s.mode !== 'quality'; t.hidden = s.mode !== 'size'; };
      sync();
      return h('div', { class: 'stack' },
        field('Mode', segmented([['quality', 'By quality'], ['size', 'By target size']], s.mode, (v) => { s.mode = v; sync(); })),
        q, t,
        h('div', { class: 'grid2' },
          field('Max resolution', select(CAPS, s.cap, (v) => { s.cap = v; })),
          field('Audio', select([['160', '160 kbps'], ['128', '128 kbps'], ['96', '96 kbps'], ['64', '64 kbps'], ['0', 'Remove audio']], s.audio, (v) => { s.audio = v; }))));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found in this file.');
      const name = inName(f);
      const vf = capFilter(+s.cap, p.width, p.height);
      const audioK = +s.audio;
      const args = ['-i', name, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
      if (s.mode === 'size') {
        if (!(s.target > 0)) throw new Error('Enter a target size above 0 MB.');
        if (!Number.isFinite(p.duration) || p.duration <= 0) throw new Error('Could not read the video length, so a target size can\'t be used. Try "By quality".');
        const totalKbps = (s.target * 8 * 1024 * 1024) / p.duration / 1000 * 0.96; // 4% container overhead
        const vKbps = Math.floor(totalKbps - (p.hasAudio ? audioK : 0));
        if (vKbps < 50) throw new Error(`${s.target} MB is too small for a ${Math.round(p.duration)}s video. Try a larger target or remove the audio.`);
        args.push('-b:v', `${vKbps}k`, '-maxrate', `${Math.round(vKbps * 1.5)}k`, '-bufsize', `${vKbps * 2}k`);
      } else {
        args.push('-crf', String(CRF[s.level]));
      }
      if (audioK && p.hasAudio) args.push('-c:a', 'aac', '-b:a', `${audioK}k`); else args.push('-an');
      args.push('-sn', '-dn', '-movflags', '+faststart', 'out.mp4');
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: 'out.mp4', duration: p.duration, label: 'Compressing' });
      const blob = outBlob(res.data, 'video/mp4');
      const note = blob.size >= f.size ? 'already well compressed: output is not smaller' : '';
      return { items: [{ name: outName(f, '-compressed', 'mp4'), blob, note }] };
    },
  });
}
