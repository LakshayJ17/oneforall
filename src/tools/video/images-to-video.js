import { h, field, select, segmented, slider, checkbox, colorInput, loadImage, makeCanvas, canvasToBlob, formatTime } from '../../ui.js';
import { mediaTool, AUDIO_ACCEPT, runJob, videoArgs } from './_media-common.js';
import { even } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const SIZES = [
  ['1920x1080', 'Full HD 1920×1080 (16:9)'],
  ['1280x720', 'HD 1280×720 (16:9)'],
  ['3840x2160', '4K 3840×2160 (16:9)'],
  ['1080x1920', 'Vertical 1080×1920 (9:16, Reels/TikTok)'],
  ['1080x1080', 'Square 1080×1080 (1:1)'],
  ['1080x1350', 'Portrait 1080×1350 (4:5)'],
  ['first', 'Match the first image'],
];
const TRANSITIONS = [
  ['none', 'None (cut)'], ['fade', 'Crossfade'], ['fadeblack', 'Fade through black'], ['dissolve', 'Dissolve'],
  ['slideleft', 'Slide left'], ['slideup', 'Slide up'], ['wipeleft', 'Wipe left'], ['circleopen', 'Circle open'], ['radial', 'Radial'], ['smoothleft', 'Smooth left'],
];

export async function mount(root) {
  return mediaTool(root, {
    accept: 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif',
    multiple: true,
    preview: false,
    dropLabel: 'Choose images',
    dropHint: 'Add photos in the order they should appear (you can reorder them).',
    describe: () => '',
    defaults: { size: '1920x1080', fit: 'contain', bg: '#000000', secs: 3, trans: 'fade', tdur: 0.8, fps: 30, fmt: 'mp4', audio: null, loopAudio: true, fadeOut: true },
    actionLabel: 'Create video',
    options(state) {
      const s = state.opts;
      const total = h('strong', { class: 'mono' });
      const upd = () => { total.textContent = formatTime(state.files.length * s.secs); };
      upd();
      const tdurBox = field('Transition length', slider(s.tdur, { min: 0.2, max: 2, step: 0.1, format: (v) => `${v.toFixed(1)}s`, onChange: (v) => { s.tdur = v; } }));
      tdurBox.hidden = s.trans === 'none';
      const audioIn = h('input', { type: 'file', accept: AUDIO_ACCEPT, class: 'input', style: { paddingTop: '8px' }, onchange: (e) => { s.audio = e.target.files[0] || null; audioOpts.hidden = !s.audio; } });
      const audioOpts = h('div', { class: 'v2-row' },
        checkbox('Loop music if shorter', s.loopAudio, (v) => { s.loopAudio = v; }),
        checkbox('Fade out at the end', s.fadeOut, (v) => { s.fadeOut = v; }));
      audioOpts.hidden = !s.audio;
      return h('div', { class: 'stack' },
        field('Video size', select(SIZES, s.size, (v) => { s.size = v; })),
        h('div', { class: 'grid2' },
          field('Fit', select([['contain', 'Fit (add borders)'], ['cover', 'Fill (crop edges)']], s.fit, (v) => { s.fit = v; })),
          field('Border color', colorInput(s.bg, (v) => { s.bg = v; }))),
        field('Seconds per image', slider(s.secs, { min: 0.5, max: 15, step: 0.5, format: (v) => `${v}s`, onChange: (v) => { s.secs = v; upd(); } })),
        h('div', { class: 'grid2' },
          field('Transition', select(TRANSITIONS, s.trans, (v) => { s.trans = v; tdurBox.hidden = v === 'none'; })),
          tdurBox),
        h('div', { class: 'grid2' },
          field('Frame rate', select([[24, '24 fps'], [30, '30 fps'], [60, '60 fps']], s.fps, (v) => { s.fps = +v; })),
          field('Format', segmented([['mp4', 'MP4'], ['webm', 'WEBM']], s.fmt, (v) => { s.fmt = v; }))),
        field('Background music (optional)', audioIn), audioOpts,
        h('div', { class: 'mt-len' }, h('span', {}, 'Video length: ', total)));
    },
    async run(state, status) {
      const s = state.opts;
      const files = state.files;
      const n = files.length;
      let W; let H;
      status.busy('Preparing images...', 0);
      const first = await loadImage(files[0]);
      if (s.size === 'first') { W = even(Math.min(3840, first.naturalWidth)); H = even(Math.round((first.naturalHeight / first.naturalWidth) * W)); }
      else [W, H] = s.size.split('x').map(Number);
      const D = s.secs;
      const T = s.trans === 'none' || n < 2 ? 0 : Math.min(s.tdur, D * 0.9);
      const inputs = [];
      const args = [];
      for (let i = 0; i < n; i++) {
        status.progress(i / n * 0.3, `Preparing images... ${i + 1}/${n}`);
        const img = i === 0 ? first : await loadImage(files[i]);
        const c = makeCanvas(W, H);
        const cx = c.getContext('2d');
        cx.fillStyle = s.bg;
        cx.fillRect(0, 0, W, H);
        const k = s.fit === 'cover' ? Math.max(W / img.naturalWidth, H / img.naturalHeight) : Math.min(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * k;
        const dh = img.naturalHeight * k;
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        const name = `img${i}.jpg`;
        inputs.push({ name, file: await canvasToBlob(c, 'image/jpeg', 0.95) });
        const len = i < n - 1 ? D + T : D;
        args.push('-loop', '1', '-framerate', String(s.fps), '-t', len.toFixed(3), '-i', name);
      }
      const total = n * D;
      const parts = [];
      for (let i = 0; i < n; i++) parts.push(`[${i}:v]format=yuv420p,setsar=1,fps=${s.fps}[s${i}]`);
      let last = 's0';
      if (n > 1) {
        if (T > 0) {
          for (let i = 1; i < n; i++) {
            const out = i === n - 1 ? 'v' : `x${i}`;
            parts.push(`[${last}][s${i}]xfade=transition=${s.trans}:duration=${T.toFixed(3)}:offset=${(i * D).toFixed(3)}[${out}]`);
            last = out;
          }
        } else {
          parts.push(`${files.map((_, i) => `[s${i}]`).join('')}concat=n=${n}:v=1:a=0[v]`);
          last = 'v';
        }
      }
      const vLabel = last;
      let aMap = [];
      if (s.audio) {
        const aName = `music.${(s.audio.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
        inputs.push({ name: aName, file: s.audio });
        if (s.loopAudio) args.push('-stream_loop', '-1');
        args.push('-i', aName);
        const fo = s.fadeOut ? `,afade=t=out:st=${Math.max(0, total - 2).toFixed(3)}:d=${Math.min(2, total).toFixed(3)}` : '';
        parts.push(`[${n}:a]aresample=48000,apad,atrim=0:${total.toFixed(3)}${fo}[a]`);
        aMap = ['-map', '[a]'];
      }
      const out = `out.${s.fmt}`;
      args.push('-filter_complex', parts.join(';'), '-map', `[${vLabel}]`, ...aMap, ...videoArgs(s.fmt, 'high', { audio: !!s.audio }), '-r', String(s.fps), '-t', total.toFixed(3), out);
      const [res] = await runJob(status, { inputs, args, output: out, duration: total, label: 'Rendering video' });
      return [{ name: `slideshow.${s.fmt}`, blob: outBlob(res.data, MIME[s.fmt]), note: `${formatTime(total)} · ${W}×${H}` }];
    },
  });
}
