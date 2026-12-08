import { h, field, segmented, select, extOf } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, videoArgs, outName, getDuration } from './_media-common.js';
import { mediaStage, regionEditor, rectInputs, ASPECTS, aspectValue, even } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { aspect: 'free', quality: 'high' },
    actionLabel: 'Crop video',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.rect = null; s.src = null; }
      const stage = mediaStage(f, ctx.preview, ctx.bag);
      const inputs = rectInputs((r) => ed && ed.set({ x: r.x, y: r.y, w: r.w, h: r.h }));
      const sizeOut = h('span', { class: 'pill' }, '...');
      let ed = null;
      stage.ready.then(({ w, h: hh }) => {
        s.src = { w, h: hh };
        const init = s.rect || { x: w * 0.1, y: hh * 0.1, w: w * 0.8, h: hh * 0.8 };
        ed = regionEditor({ stage, srcW: w, srcH: hh, rect: init, aspect: aspectValue(s.aspect),
          onChange: (r) => { s.rect = r; inputs.update(r); sizeOut.textContent = `${even(r.w)} × ${even(r.h)} px`; } });
        ctx.bag.push(ed.destroy);
        if (!s.rect && s.aspect !== 'free') ed.setAspect(aspectValue(s.aspect));
        s.rect = ed.get();
        inputs.update(s.rect);
        sizeOut.textContent = `${even(s.rect.w)} × ${even(s.rect.h)} px`;
      }).catch((e) => { sizeOut.textContent = e.message; });
      return h('div', { class: 'stack' },
        h('p', { class: 'note' }, 'Drag the box or its handles over the video, or type exact pixel values.'),
        field('Aspect ratio', segmented(ASPECTS, s.aspect, (v) => { s.aspect = v; ed && ed.setAspect(aspectValue(v)); })),
        inputs.el,
        h('div', { class: 'mt-len' }, h('span', {}, 'Output size: ', sizeOut)),
        field('Quality', select([['high', 'High'], ['medium', 'Balanced'], ['low', 'Small file']], s.quality, (v) => { s.quality = v; })));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.rect || !s.src) throw new Error('The video is still loading. Try again in a moment.');
      const r = s.rect;
      const w = even(Math.min(r.w, s.src.w));
      const hh = even(Math.min(r.h, s.src.h));
      const x = Math.max(0, Math.min(Math.round(r.x), s.src.w - w));
      const y = Math.max(0, Math.min(Math.round(r.y), s.src.h - hh));
      const ext = extOf(f.name) === 'webm' ? 'webm' : 'mp4';
      const name = inName(f);
      const duration = await getDuration(f, (m) => status.busy(m));
      const out = `out.${ext}`;
      const args = ['-i', name, '-map', '0:v:0', '-map', '0:a?', '-vf', `crop=${w}:${hh}:${x}:${y}`, ...videoArgs(ext, s.quality), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: 'Cropping' });
      return [{ name: outName(f, '-cropped', ext), blob: outBlob(res.data, MIME[ext]), note: `${w}×${hh}` }];
    },
  });
}
