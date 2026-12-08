import { h, field, segmented, select } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, outName, videoArgs, rangeEditor, ffProbe } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

// The reverse filter keeps every decoded frame in memory; stay well under the wasm heap limit.
const MEM_LIMIT = 700 * 1024 * 1024;

function frameBytes(w, hh) { return w * hh * 1.5; }

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: 'Reversing works on short clips (up to about a minute at 720p). Longer videos can be shortened with the selection below.',
    defaults: { audio: 'reverse', maxH: '720' },
    actionLabel: 'Reverse video',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.start = 0; s.end = null; s.duration = null; }
      const warn = h('div', { class: 'note warn', hidden: true });
      const slot = h('div', {}, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Reading video...'));
      const check = () => {
        if (!s.duration || !s.info) return;
        const est = estimate(s);
        warn.hidden = est.ok;
        warn.textContent = est.ok ? '' : `This selection is too long to reverse in the browser (about ${Math.round(est.bytes / 1048576)} MB of frames). Choose a shorter part (up to about ${Math.floor(est.maxSecs)} s) or a lower resolution.`;
      };
      ctx.preview.ready.then(async (info) => {
        s.duration = info.duration;
        if (s.end == null) s.end = info.duration;
        s.info = { w: info.width, h: info.height, fps: 30 };
        try { const p = await ffProbe(f); if (p.fps) s.info.fps = p.fps; if (p.width) { s.info.w = p.width; s.info.h = p.height; } } catch { /* use defaults */ }
        const ed = rangeEditor({ duration: info.duration, media: ctx.preview.media && !ctx.preview.media.hidden ? ctx.preview.media : null, start: s.start, end: s.end, onChange: (a, b) => { s.start = a; s.end = b; check(); }, lengthLabel: 'Part to reverse' });
        ctx.bag.push(ed.destroy);
        slot.replaceChildren(ed.el);
        check();
      });
      return h('div', { class: 'stack' },
        slot, warn,
        h('div', { class: 'grid2' },
          field('Audio', select([['reverse', 'Reverse it too'], ['keep', 'Keep it playing forwards'], ['none', 'Remove audio']], s.audio, (v) => { s.audio = v; })),
          field('Max resolution', select([['0', 'Original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']], s.maxH, (v) => { s.maxH = v; check(); }))));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.duration || !s.info) throw new Error('The video is still loading. Try again in a moment.');
      const est = estimate(s);
      if (!est.ok) throw new Error(`This selection is too long to reverse in the browser. Choose a part shorter than about ${Math.floor(est.maxSecs)} seconds, or a lower resolution.`);
      const len = s.end - s.start;
      const name = inName(f);
      const p = await ffProbe(f, (m) => status.busy(m));
      const maxH = +s.maxH;
      const vf = [maxH && est.h < s.info.h ? `scale=-2:${maxH}` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2', 'reverse'].join(',');
      const ext = 'mp4';
      const args = ['-ss', s.start.toFixed(3), '-t', len.toFixed(3), '-i', name];
      const useAudio = s.audio !== 'none' && p.hasAudio;
      if (useAudio) {
        args.push('-filter_complex', `[0:v:0]${vf}[v];[0:a:0]${s.audio === 'reverse' ? 'areverse' : 'anull'}[a]`, '-map', '[v]', '-map', '[a]');
      } else {
        args.push('-filter_complex', `[0:v:0]${vf}[v]`, '-map', '[v]');
      }
      args.push(...videoArgs(ext, 'high', { audio: useAudio }), 'out.mp4');
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: 'out.mp4', duration: len, label: 'Reversing' });
      return [{ name: outName(f, '-reversed', ext), blob: outBlob(res.data, MIME.mp4) }];
    },
  });
}

function estimate(s) {
  const len = (s.end ?? s.duration) - (s.start || 0);
  let w = s.info.w || 1280;
  let hh = s.info.h || 720;
  const maxH = +s.maxH;
  if (maxH && hh > maxH) { w = Math.round((w * maxH) / hh); hh = maxH; }
  const per = frameBytes(w, hh) * (s.info.fps || 30);
  const bytes = per * len;
  return { ok: bytes <= MEM_LIMIT, bytes, maxSecs: MEM_LIMIT / per, h: hh };
}
