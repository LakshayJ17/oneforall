import { h, field, select, slider, colorInput, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, videoArgs, outName, getDuration, ffProbe } from './_media-common.js';
import { mediaStage, regionEditor, rectInputs, clamp } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const METHODS = [
  ['delogo', 'Smart fill (blend with surroundings)'],
  ['blur', 'Blur'],
  ['pixelate', 'Pixelate'],
  ['box', 'Solid box'],
];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { method: 'delogo', strength: 50, color: '#000000' },
    actionLabel: 'Remove logo',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.rect = null; s.src = null; }
      const stage = mediaStage(f, ctx.preview, ctx.bag);
      let ed = null;
      const inputs = rectInputs((r) => ed && ed.set(r));
      stage.ready.then(({ w, h: hh }) => {
        s.src = { w, h: hh };
        const init = s.rect || { x: w * 0.78, y: hh * 0.05, w: w * 0.18, h: hh * 0.12 };
        ed = regionEditor({ stage, srcW: w, srcH: hh, rect: init, minSize: 8, label: 'Area to hide', onChange: (r) => { s.rect = r; inputs.update(r); } });
        ctx.bag.push(ed.destroy);
        s.rect = ed.get();
        inputs.update(s.rect);
      });
      const strengthBox = field('Strength', slider(s.strength, { min: 10, max: 100, step: 5, format: (v) => `${v}%`, onChange: (v) => { s.strength = v; } }));
      const colorBox = field('Box color', colorInput(s.color, (v) => { s.color = v; }));
      const show = () => { strengthBox.hidden = !['blur', 'pixelate'].includes(s.method); colorBox.hidden = s.method !== 'box'; };
      show();
      return h('div', { class: 'stack' },
        h('p', { class: 'note' }, 'Draw the box over the logo, watermark or area you want to hide. It applies to the whole video.'),
        inputs.el,
        field('Method', select(METHODS, s.method, (v) => { s.method = v; show(); })),
        strengthBox, colorBox);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.rect || !s.src) throw new Error('The video is still loading. Try again in a moment.');
      const { w: W, h: H } = s.src;
      const r = s.rect;
      // Even, in-frame rectangle (delogo needs a 1px border inside the frame).
      let x = clamp(Math.round(r.x / 2) * 2, 2, W - 6);
      let y = clamp(Math.round(r.y / 2) * 2, 2, H - 6);
      let w = Math.max(4, Math.round(r.w / 2) * 2);
      let hh = Math.max(4, Math.round(r.h / 2) * 2);
      w = Math.min(w, W - x - 2);
      hh = Math.min(hh, H - y - 2);
      let graph;
      if (s.method === 'delogo') graph = `[0:v]delogo=x=${x}:y=${y}:w=${w}:h=${hh}`;
      else if (s.method === 'box') graph = `[0:v]drawbox=x=${x}:y=${y}:w=${w}:h=${hh}:color=${s.color.replace('#', '0x')}@1:t=fill`;
      else if (s.method === 'blur') {
        const maxR = Math.max(1, Math.floor(Math.min(w, hh) / 4) - 1);
        const rad = clamp(Math.round((s.strength / 100) * maxR), 1, Math.min(maxR, 60));
        graph = `[0:v]split[a][b];[b]crop=${w}:${hh}:${x}:${y},boxblur=${rad}:${Math.max(1, Math.round(s.strength / 25))}[bl];[a][bl]overlay=${x}:${y}`;
      } else {
        // Block size grows with strength: 5%-30% of the area's shorter side.
        const block = Math.max(2, Math.round(Math.min(w, hh) * (0.05 + 0.25 * (s.strength / 100))));
        const sw = Math.max(1, Math.round(w / block));
        const sh = Math.max(1, Math.round(hh / block));
        graph = `[0:v]split[a][b];[b]crop=${w}:${hh}:${x}:${y},scale=${sw}:${sh}:flags=area,scale=${w}:${hh}:flags=neighbor[px];[a][px]overlay=${x}:${y}`;
      }
      graph += ',format=yuv420p[v]';
      const ext = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const name = inName(f);
      const D = await getDuration(f, (m) => status.busy(m));
      const p = await ffProbe(f);
      const out = `out.${ext}`;
      const args = ['-i', name, '-filter_complex', graph, '-map', '[v]', '-map', '0:a?', ...videoArgs(ext, 'high', { audio: p.hasAudio }), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: D, label: 'Removing logo' });
      return [{ name: outName(f, '-nologo', ext), blob: outBlob(res.data, MIME[ext]) }];
    },
  });
}
