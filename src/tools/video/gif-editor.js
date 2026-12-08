import { h, field, select, slider, checkbox, button, formatBytes, formatTime, createStatus, zipFiles, download, errorMessage, results } from '../../ui.js';
import { mediaTool, runJob, outName, parseTime, timeStr } from './_media-common.js';
import { gifInfo, regionEditor, rectInputs, clamp } from './_video2-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: '.gif,image/gif',
    preview: false,
    preload: true,
    dropLabel: 'Choose a GIF',
    dropHint: 'Resize, crop, trim, change speed, reverse, reduce colors or split into frames.',
    describe: async (f) => { const i = gifInfo(await f.arrayBuffer()); return i ? `${i.width}×${i.height} · ${i.frames} frames` : 'not a GIF'; },
    defaults: { width: 0, crop: false, speed: 1, reverse: false, boomerang: false, fps: 0, colors: 256, dither: 'sierra2_4a', loop: 0, start: 0, end: null },
    actionLabel: 'Apply changes',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      const url = URL.createObjectURL(f);
      ctx.bag.push(() => URL.revokeObjectURL(url));
      const img = h('img', { class: 'v2-media', src: url, alt: 'GIF preview', style: { maxHeight: '320px', width: 'auto', margin: '0 auto', background: 'transparent' } });
      const overlay = h('div', { class: 'v2-overlay' });
      const stageEl = h('div', { class: 'v2-stage', style: { background: 'repeating-conic-gradient(var(--bg-sunk) 0 25%, var(--bg-elev) 0 50%) 0 0 / 16px 16px' } }, img, overlay);
      const stats = h('div', { class: 'v2-gifstats' });
      const cropBox = h('div', { class: 'stack' });
      const splitStatus = createStatus();
      const splitOut = h('div');
      let ed = null;
      const stage = {
        el: stageEl, overlay,
        contentRect: () => { const sr = stageEl.getBoundingClientRect(); const r = img.getBoundingClientRect(); return { left: r.left - sr.left, top: r.top - sr.top, width: r.width, height: r.height }; },
      };
      const stat = (v, l) => h('div', { class: 'stat' }, h('div', { class: 'stat-val', style: { fontSize: '18px' } }, v), h('div', { class: 'stat-label' }, l));
      const startIn = h('input', { class: 'input mono', value: timeStr(s.start), onchange: () => { const t = parseTime(startIn.value); if (Number.isFinite(t)) s.start = t; startIn.value = timeStr(s.start); } });
      const endIn = h('input', { class: 'input mono', value: '', onchange: () => { const t = parseTime(endIn.value); if (Number.isFinite(t)) s.end = t; endIn.value = timeStr(s.end); } });
      const widthSel = h('div');

      const ready = (async () => {
        if (s.forFile !== f) { s.forFile = f; s.info = gifInfo(await f.arrayBuffer()); s.rect = null; s.start = 0; s.end = null; s.width = 0; }
        const i = s.info;
        if (!i || !i.frames) { stats.replaceChildren(h('div', { class: 'note warn' }, 'This file is not a valid GIF.')); return; }
        if (s.end == null) s.end = i.duration;
        endIn.value = timeStr(s.end);
        stats.replaceChildren(stat(`${i.width}×${i.height}`, 'Size'), stat(String(i.frames), 'Frames'), stat(formatTime(i.duration), 'Length'), stat(formatBytes(f.size), 'File size'), stat(i.loop === 0 ? '∞' : i.loop == null ? 'Once' : String(i.loop), 'Loops'));
        const widths = [[0, `Original (${i.width}px)`], ...[1200, 960, 800, 640, 480, 400, 320, 240, 160, 120].filter((w) => w < i.width).map((w) => [w, `${w}px wide`])];
        widthSel.replaceChildren(field('Width', select(widths, s.width, (v) => { s.width = +v; })));
        await img.decode().catch(() => {});
        if (!s.rect) s.rect = { x: 0, y: 0, w: i.width, h: i.height };
      })();

      const toggleCrop = async (on) => {
        s.crop = on;
        await ready;
        if (on && !ed && s.info) {
          const inputs = rectInputs((r) => ed && ed.set(r));
          ed = regionEditor({ stage, srcW: s.info.width, srcH: s.info.height, rect: s.rect.w < s.info.width || s.rect.h < s.info.height ? s.rect : { x: s.info.width * 0.1, y: s.info.height * 0.1, w: s.info.width * 0.8, h: s.info.height * 0.8 }, minSize: 8,
            onChange: (r) => { s.rect = r; inputs.update(r); } });
          s.rect = ed.get();
          inputs.update(s.rect);
          ctx.bag.push(() => { if (ed) { ed.destroy(); ed = null; } });
          cropBox.replaceChildren(inputs.el);
        } else if (!on && ed) { ed.destroy(); ed = null; cropBox.replaceChildren(); }
      };
      if (s.crop) toggleCrop(true);

      const splitBtn = button('Split into frames (PNG .zip)', async () => {
        splitBtn.disabled = true;
        try {
          const res = await runJob(splitStatus, { inputs: [{ name: 'in.gif', file: f }], args: ['-i', 'in.gif', '-vsync', '0', 'frame_%04d.png'], output: { pattern: /^frame_\d+\.png$/ }, label: 'Extracting frames' });
          splitStatus.busy('Zipping...');
          const items = res.map((r) => ({ name: r.name, blob: new Blob([r.data], { type: 'image/png' }) }));
          const zip = await zipFiles(items);
          splitStatus.clear();
          splitOut.replaceChildren(results([{ name: outName(f, '-frames', 'zip'), blob: zip, note: `${items.length} PNG frames` }], {}));
          download(zip, outName(f, '-frames', 'zip'));
        } catch (e) { splitStatus.error(errorMessage(e)); } finally { splitBtn.disabled = false; }
      }, { variant: 'secondary', iconName: 'Images' });

      return h('div', { class: 'stack' },
        h('div', { class: 'v2-gifprev' }, stageEl), stats,
        widthSel,
        checkbox('Crop', s.crop, toggleCrop), cropBox,
        h('div', { class: 'grid2' }, field('Start at', startIn), field('End at', endIn)),
        field('Speed', slider(s.speed, { min: 0.25, max: 4, step: 0.25, format: (v) => `${v}×`, onChange: (v) => { s.speed = v; } })),
        h('div', { class: 'v2-row' },
          checkbox('Reverse', s.reverse, (v) => { s.reverse = v; }),
          checkbox('Boomerang (forward then back)', s.boomerang, (v) => { s.boomerang = v; })),
        h('div', { class: 'grid2' },
          field('Frame rate', select([[0, 'Keep original'], [30, '30 fps'], [25, '25 fps'], [20, '20 fps'], [15, '15 fps'], [10, '10 fps'], [5, '5 fps']], s.fps, (v) => { s.fps = +v; }), 'Fewer frames = smaller file.'),
          field('Colors', select([[256, '256 (best)'], [128, '128'], [64, '64'], [32, '32'], [16, '16 (smallest)']], s.colors, (v) => { s.colors = +v; }))),
        h('div', { class: 'grid2' },
          field('Dithering', select([['sierra2_4a', 'Smooth (Sierra)'], ['floyd_steinberg', 'Floyd-Steinberg'], ['bayer:bayer_scale=3', 'Pattern (Bayer, smaller)'], ['none', 'None (smallest)']], s.dither, (v) => { s.dither = v; })),
          field('Loop', select([[0, 'Forever'], [-1, 'Play once'], [1, 'Twice'], [2, '3 times'], [4, '5 times']], s.loop, (v) => { s.loop = +v; }))),
        h('hr', { class: 'sep' }),
        splitBtn, splitStatus.el, splitOut);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const i = s.info;
      if (!i || !i.frames) throw new Error('This file is not a valid GIF.');
      const start = clamp(s.start || 0, 0, i.duration);
      const end = clamp(s.end ?? i.duration, 0, i.duration);
      if (end - start < 0.02) throw new Error('"End at" must be after "Start at".');
      const chain = [];
      if (start > 0 || end < i.duration) chain.push(`trim=start=${start.toFixed(3)}:end=${end.toFixed(3)}`);
      chain.push(`setpts=(PTS-STARTPTS)/${s.speed}`);
      if (s.crop && s.rect) {
        const r = s.rect;
        const w = Math.max(2, Math.round(Math.min(r.w, i.width)));
        const hh = Math.max(2, Math.round(Math.min(r.h, i.height)));
        chain.push(`crop=${w}:${hh}:${clamp(Math.round(r.x), 0, i.width - w)}:${clamp(Math.round(r.y), 0, i.height - hh)}`);
      }
      if (s.fps) chain.push(`fps=${s.fps}`);
      if (s.width) chain.push(`scale=${s.width}:-1:flags=lanczos`);
      if (s.reverse) chain.push('reverse');
      let graph = `[0:v]${chain.join(',')}`;
      if (s.boomerang) graph += ',split[fw][bw0];[bw0]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[bw];[fw][bw]concat=n=2:v=1:a=0';
      graph += `,split[a][b];[a]palettegen=max_colors=${s.colors}:stats_mode=diff[p];[b][p]paletteuse=dither=${s.dither}:diff_mode=rectangle[v]`;
      const len = ((end - start) / s.speed) * (s.boomerang ? 2 : 1);
      const [res] = await runJob(status, { inputs: [{ name: 'in.gif', file: f }], args: ['-i', 'in.gif', '-filter_complex', graph, '-map', '[v]', '-loop', String(s.loop), 'out.gif'], output: 'out.gif', duration: len, label: 'Editing GIF' });
      const blob = outBlob(res.data, 'image/gif');
      const o = gifInfo(res.data.buffer.slice(res.data.byteOffset, res.data.byteOffset + res.data.byteLength));
      return { items: [{ name: outName(f, '-edited', 'gif'), blob, note: o ? `${o.width}×${o.height} · ${o.frames} frames · ${formatTime(o.duration)}` : '' }], originalSize: f.size };
    },
    showOriginalSize: true,
  });
}

