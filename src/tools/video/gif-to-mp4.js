import { h, field, segmented, numberInput, colorInput, formatTime, uniqueNamer } from '../../ui.js';
import { mediaTool, runJob, outName, videoArgs } from './_media-common.js';
import { gifInfo } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const infoCache = new WeakMap();
const getInfo = (f) => { if (!infoCache.has(f)) infoCache.set(f, f.arrayBuffer().then(gifInfo)); return infoCache.get(f); };

export async function mount(root) {
  return mediaTool(root, {
    accept: '.gif,image/gif',
    multiple: true,
    reorder: false,
    preview: false,
    preload: true,
    dropLabel: 'Choose GIF files',
    dropHint: 'Animated GIFs become much smaller MP4 or WEBM videos.',
    describe: async (f) => { const i = await getInfo(f); return i ? `${i.width}×${i.height} · ${i.frames} frames · ${formatTime(i.duration)}` : 'not a GIF'; },
    defaults: { fmt: 'mp4', loops: 1, bg: '#ffffff', quality: 'high' },
    actionLabel: 'Convert',
    options(state) {
      const s = state.opts;
      return h('div', { class: 'stack' },
        field('Output format', segmented([['mp4', 'MP4 (H.264)'], ['webm', 'WEBM (VP8)']], s.fmt, (v) => { s.fmt = v; })),
        field('Play the animation', numberInput(s.loops, { min: 1, max: 50, onChange: (v) => { if (Number.isFinite(v)) s.loops = Math.max(1, Math.min(50, Math.round(v))); } }), 'Videos don\'t loop by themselves, so you can repeat the animation N times inside the video.'),
        field('Background for transparent areas', colorInput(s.bg, (v) => { s.bg = v; })),
        field('Quality', segmented([['high', 'High'], ['medium', 'Balanced'], ['low', 'Small file']], s.quality, (v) => { s.quality = v; })));
    },
    async run(state, status) {
      const s = state.opts;
      const items = [];
      const uniq = uniqueNamer();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const info = await getInfo(f);
        if (!info || !info.frames) throw new Error(`${f.name} is not a valid GIF.`);
        const name = `in${i}.gif`;
        const fps = Math.max(10, Math.min(50, Math.round(info.frames / Math.max(0.01, info.duration)) || 25));
        const W = info.width + (info.width % 2);
        const H = info.height + (info.height % 2);
        const total = info.duration * s.loops;
        const bg = s.bg.replace('#', '0x');
        // Keep the GIF's own frame timing; a solid background stream at a fixed rate samples it.
        const filter = `color=c=${bg}:s=${W}x${H}:r=${fps}[bg];[bg][0:v]overlay=0:0:shortest=1:format=auto,format=yuv420p[v]`;
        const out = `out.${s.fmt}`;
        const args = ['-stream_loop', String(s.loops - 1), '-ignore_loop', '1', '-i', name, '-filter_complex', filter, '-map', '[v]', ...videoArgs(s.fmt, s.quality, { audio: false }), out];
        const label = state.files.length > 1 ? `Converting (${i + 1}/${state.files.length})` : 'Converting';
        const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: total, label });
        items.push({ name: uniq(outName(f, '', s.fmt)), blob: outBlob(res.data, MIME[s.fmt]), note: `${formatTime(total)} · ${W}×${H}` });
      }
      return { items, zipName: 'gif-videos.zip' };
    },
  });
}
