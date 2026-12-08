import { h, field, select, segmented, numberInput, button, canvasToBlob, makeCanvas, download, formatTime, loadImage } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName } from './_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

const MAX_FRAMES = 500;

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'interval', interval: 1, count: 10, fmt: 'jpg', width: '0' },
    actionLabel: 'Extract frames',
    options(state, ctx) {
      const s = state.opts;
      const iv = field('One frame every (seconds)', numberInput(s.interval, { min: 0.04, step: 0.5, onChange: (v) => { s.interval = v; est(); } }));
      const ct = field('Number of frames (evenly spaced)', numberInput(s.count, { min: 1, max: MAX_FRAMES, onChange: (v) => { s.count = v; est(); } }));
      const note = h('p', { class: 'note' });
      let dur = NaN;
      const est = () => {
        iv.hidden = s.mode !== 'interval';
        ct.hidden = s.mode !== 'count';
        if (!Number.isFinite(dur)) { note.textContent = ''; return; }
        const n = s.mode === 'interval' ? Math.ceil(dur / Math.max(0.04, s.interval || 1)) : s.count;
        note.textContent = `About ${Math.min(n, MAX_FRAMES)} image${n === 1 ? '' : 's'} from a ${formatTime(dur)} video.` + (n > MAX_FRAMES ? ` Capped at ${MAX_FRAMES}.` : '');
      };
      ctx.preview.ready.then((i) => { dur = i.duration; est(); });
      est();
      // Instant single-frame capture from the player.
      const grab = button('Save current frame', async () => {
        const v = ctx.preview.media;
        if (!v || !v.videoWidth) return;
        const c = makeCanvas(v.videoWidth, v.videoHeight);
        c.getContext('2d').drawImage(v, 0, 0);
        const type = s.fmt === 'png' ? 'image/png' : 'image/jpeg';
        const b = await canvasToBlob(c, type, 0.92);
        download(b, outName(state.files[0], `-${v.currentTime.toFixed(2)}s`, s.fmt === 'png' ? 'png' : 'jpg'));
      }, { variant: 'secondary', iconName: 'Camera' });
      return h('div', { class: 'stack' },
        h('div', { class: 'mt-frame-row' }, grab, h('span', { class: 'field-hint', style: { alignSelf: 'center' } }, 'Pause the player on any frame and save it.')),
        h('hr', { class: 'sep' }),
        field('Extract', segmented([['interval', 'Every N seconds'], ['count', 'A number of frames']], s.mode, (v) => { s.mode = v; est(); })),
        iv, ct,
        h('div', { class: 'grid2' },
          field('Format', select([['jpg', 'JPG'], ['png', 'PNG']], s.fmt, (v) => { s.fmt = v; })),
          field('Width', select([['0', 'Original'], ['1920', '1920 px'], ['1280', '1280 px'], ['640', '640 px'], ['320', '320 px']], s.width, (v) => { s.width = v; }))),
        note);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasVideo) throw new Error('No video stream found.');
      if (!Number.isFinite(p.duration) || p.duration <= 0) throw new Error('Could not read the video length.');
      let rate;
      if (s.mode === 'interval') {
        if (!(s.interval > 0)) throw new Error('Enter an interval above 0.');
        rate = 1 / s.interval;
      } else {
        if (!(s.count >= 1)) throw new Error('Enter at least 1 frame.');
        rate = Math.min(s.count, MAX_FRAMES) / p.duration;
      }
      const filters = [`fps=${rate.toFixed(6)}`];
      if (+s.width) filters.push(`scale='min(${+s.width},iw)':-2`);
      const ext = s.fmt === 'png' ? 'png' : 'jpg';
      const name = inName(f);
      // Frames are always decoded to PNG: the wasm build's MJPEG encoder is unstable, so JPGs are encoded by the browser.
      const args = ['-i', name, '-vf', filters.join(','), '-frames:v', String(MAX_FRAMES), '-an', '-sn', 'frame_%04d.png'];
      let res = await runJob(status, { inputs: [{ name, file: f }], args, output: { pattern: /^frame_\d+\.png$/ }, duration: p.duration, label: 'Extracting frames' });
      if (ext === 'jpg') {
        const conv = [];
        for (let i = 0; i < res.length; i++) {
          status.progress(i / res.length, `Encoding JPG ${i + 1}/${res.length}...`);
          const img = await loadImage(new Blob([res[i].data], { type: 'image/png' }));
          const c = makeCanvas(img.naturalWidth, img.naturalHeight);
          c.getContext('2d').drawImage(img, 0, 0);
          conv.push({ data: await canvasToBlob(c, 'image/jpeg', 0.92) });
        }
        res = conv;
      }
      const base = outName(f, '', '').slice(0, -1);
      const step = 1 / rate;
      const items = res.map((r, i) => ({
        name: `${base}-${String(i + 1).padStart(4, '0')}.${ext}`,
        blob: r.data instanceof Blob ? r.data : outBlob(r.data, 'image/png'),
        note: `~${formatTime(i * step)}`,
      }));
      return { items, zipName: `${base}-frames.zip` };
    },
  });
}
