import { h, field, segmented, select, numberInput, extOf, formatTime } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, videoArgs, atempoChain, EVEN } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { copyAudioArgs } from '../audio/_media3-common.js';

const METHODS = [['dup', 'Drop / repeat frames (fast, exact)'], ['blend', 'Blend neighbouring frames (smoother)'], ['mci', 'Motion interpolation (smoothest, very slow)']];

/** Build the filter graph. Exported for tests. Returns { v, a (or null), duration, fps }. */
export function plan(s, p) {
  const src = p.fps || 30;
  const interp = (fps, method) => (method === 'blend' ? `framerate=fps=${fps}` : method === 'mci' ? `minterpolate=fps=${fps}:mi_mode=mci:mc_mode=aobmc:vsbmc=1` : `fps=${fps}`);
  if (s.mode === 'timelapse') {
    const n = s.speed;
    const fps = s.outFps === 'same' ? Math.min(60, src) : +s.outFps;
    return { v: `setpts=PTS/${n},fps=${fps}`, a: s.audio === 'keep' ? atempoChain(n) : null, duration: p.duration / n, fps };
  }
  if (s.mode === 'slow') {
    const n = s.slow;
    const fps = Math.min(60, src);
    return { v: `setpts=${n}*PTS,${interp(fps, s.method)}`, a: s.audio === 'keep' ? atempoChain(1 / n) : null, duration: p.duration * n, fps };
  }
  const fps = s.fps === 'custom' ? s.custom : +s.fps;
  return { v: interp(fps, s.method), a: 'copy', duration: p.duration, fps };
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'fps', fps: '30', custom: 15, method: 'dup', speed: 8, outFps: 'same', slow: 2, audio: 'drop' },
    actionLabel: 'Convert',
    options(state, ctx) {
      const s = state.opts;
      const info = h('p', { class: 'note' }, 'Reading the current frame rate...');
      let P = null;
      ffProbe(state.files[0]).then((p) => { P = p; upd(); }).catch(() => { info.textContent = 'Could not read this video.'; });
      const customF = field('Custom frame rate', numberInput(s.custom, { min: 1, max: 120, step: 0.001, onChange: (v) => { s.custom = v; upd(); } }));
      const methodF = field('How new frames are made', select(METHODS, s.method, (v) => { s.method = v; upd(); }));
      const fpsBox = h('div', { class: 'stack' }, field('Frame rate', segmented([['24', '24'], ['25', '25'], ['30', '30'], ['50', '50'], ['60', '60'], ['custom', 'Custom']], s.fps, (v) => { s.fps = v; upd(); })), customF);
      const tlBox = h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('Speed up', select([[2, '2×'], [4, '4×'], [8, '8×'], [16, '16×'], [30, '30×'], [60, '60×'], [120, '120×']], s.speed, (v) => { s.speed = +v; upd(); })),
          field('Output frame rate', select([['same', 'Same as the source'], ['24', '24 fps'], ['30', '30 fps'], ['60', '60 fps']], s.outFps, (v) => { s.outFps = v; upd(); }))));
      const slowBox = h('div', { class: 'stack' }, field('Slow down', segmented([[2, '2× slower'], [4, '4× slower'], [8, '8× slower']], s.slow, (v) => { s.slow = v; upd(); })));
      const audioF = field('Sound', segmented([['drop', 'Remove'], ['keep', 'Keep (same pitch)']], s.audio, (v) => { s.audio = v; upd(); }));
      const warn = h('p', { class: 'note warn', hidden: true }, 'Motion interpolation invents the in-between frames. It can take several minutes per minute of video in a browser, and fast or complex motion may show artefacts.');
      function upd() {
        fpsBox.hidden = s.mode !== 'fps'; tlBox.hidden = s.mode !== 'timelapse'; slowBox.hidden = s.mode !== 'slow';
        customF.hidden = s.fps !== 'custom';
        methodF.hidden = s.mode === 'timelapse';
        audioF.hidden = s.mode === 'fps';
        warn.hidden = !(s.method === 'mci' && s.mode !== 'timelapse');
        if (!P) return;
        const pl = plan(s, P);
        info.textContent = `Now: ${P.fps ? `${P.fps} fps` : 'unknown frame rate'}, ${formatTime(P.duration)}. Result: ${+pl.fps.toFixed(3)} fps, ${formatTime(pl.duration)}.`;
        if (ctx.preview && ctx.preview.media) ctx.preview.media.playbackRate = s.mode === 'timelapse' ? Math.min(16, s.speed) : s.mode === 'slow' ? Math.max(0.0625, 1 / s.slow) : 1;
      }
      upd();
      return h('div', { class: 'stack' },
        field('What to do', segmented([['fps', 'Change frame rate'], ['timelapse', 'Timelapse'], ['slow', 'Slow motion']], s.mode, (v) => { s.mode = v; upd(); })),
        fpsBox, tlBox, slowBox, methodF, audioF, warn, info);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      const pl = plan(s, p);
      if (!(pl.fps >= 1 && pl.fps <= 120)) throw new Error('The frame rate must be between 1 and 120 fps.');
      if (s.mode === 'fps' && p.fps && Math.abs(p.fps - pl.fps) < 0.005) throw new Error(`This video is already ${p.fps} fps.`);
      const name = inName(f);
      const fmt = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const withAudio = p.hasAudio && pl.a;
      const args = ['-i', name, '-map', '0:v:0'];
      if (withAudio) args.push('-map', '0:a:0');
      args.push('-vf', `${pl.v},${EVEN}`);
      if (withAudio && pl.a !== 'copy') args.push('-af', pl.a);
      const enc = videoArgs(fmt, 'high', { audio: !!withAudio });
      // Only the picture changes: copy the sound untouched when the container can hold it.
      if (pl.a === 'copy') copyAudioArgs(enc, fmt, p.acodec);
      args.push(...enc, '-r', String(pl.fps));
      const out = `out.${fmt}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: pl.duration, label: s.mode === 'fps' ? 'Changing frame rate' : s.mode === 'timelapse' ? 'Making timelapse' : 'Making slow motion' });
      const tag = s.mode === 'fps' ? `-${+pl.fps.toFixed(3)}fps` : s.mode === 'timelapse' ? `-timelapse-${s.speed}x` : `-slowmo-${s.slow}x`;
      return [{ name: outName(f, tag, fmt), blob: outBlob(res.data, MIME[fmt]), note: `${+pl.fps.toFixed(3)} fps · ${formatTime(pl.duration)}` }];
    },
  });
}
