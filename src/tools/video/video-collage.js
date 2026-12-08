import { h, field, select, segmented, slider, colorInput, formatTime } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, inName, runJob, ffProbe, outName, videoArgs } from './_media-common.js';
import { positionPicker, even } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import '../audio/_media3-common.js';

const LAYOUTS = [['side', 'Side by side', '1fr 1fr / 1fr', 2], ['stack', 'Stacked', '1fr / 1fr 1fr', 2], ['grid', 'Grid', '1fr 1fr / 1fr 1fr', 4], ['pip', 'Picture in picture', 'pip', 2]];
const hex = (c) => `0x${c.replace('#', '')}`;

/**
 * Filter graph + output size for a collage. probes: [{width,height,duration,hasAudio}]
 * Exported for tests. Returns { graph, vmap, amap|null, width, height, duration }.
 */
export function buildCollage(s, probes) {
  const n = probes.length;
  const durs = probes.map((p) => p.duration);
  const D = s.length === 'longest' ? Math.max(...durs) : Math.min(...durs);
  const bg = hex(s.bg);
  const g = s.gap > 0 ? even(s.gap) : 0;
  const parts = [];
  const pad = (i) => (s.length === 'longest' && durs[i] < D - 0.02 ? `,tpad=stop_mode=clone:stop_duration=${(D - durs[i]).toFixed(3)}` : '');
  let W, H, vmap;
  if (s.layout === 'pip') {
    H = even(s.height);
    W = even((H * probes[0].width) / probes[0].height);
    const iw = even((W * s.pipSize) / 100);
    const b = s.pipBorder > 0 ? even(s.pipBorder) : 0;
    parts.push(`[0:v]fps=30,scale=${W}:${H},setsar=1${pad(0)}[m]`);
    parts.push(`[1:v]fps=30,scale=${iw}:-2,setsar=1${b ? `,pad=iw+${2 * b}:ih+${2 * b}:${b}:${b}:color=${bg}` : ''}${pad(1)}[p]`);
    const mg = Math.round(W * 0.03);
    const row = s.pipPos[0], col = s.pipPos[1];
    const x = col === 'l' ? mg : col === 'r' ? `main_w-overlay_w-${mg}` : '(main_w-overlay_w)/2';
    const y = row === 't' ? mg : row === 'b' ? `main_h-overlay_h-${mg}` : '(main_h-overlay_h)/2';
    parts.push(`[m][p]overlay=${x}:${y}:eof_action=${s.length === 'longest' ? 'repeat' : 'pass'}[v]`);
    vmap = '[v]';
  } else {
    const ch = even(s.height);
    const cw = even((ch * probes[0].width) / probes[0].height);
    const fit = s.fit === 'fill'
      ? `scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch}`
      : `scale=${cw}:${ch}:force_original_aspect_ratio=decrease,pad=${cw}:${ch}:(ow-iw)/2:(oh-ih)/2:color=${bg}`;
    const cell = (i) => `[${i}:v]fps=30,${fit},setsar=1${g ? `,pad=${cw + g}:${ch + g}:${g / 2}:${g / 2}:color=${bg}` : ''}${pad(i)}[c${i}]`;
    for (let i = 0; i < n; i++) parts.push(cell(i));
    const CW = cw + g, CH = ch + g;
    const names = probes.map((_, i) => `[c${i}]`);
    let cols, rows;
    if (s.layout === 'side') { cols = n; rows = 1; } else if (s.layout === 'stack') { cols = 1; rows = n; } else { cols = n <= 2 ? n : 2; rows = Math.ceil(n / cols); }
    const cells = cols * rows;
    for (let i = n; i < cells; i++) { parts.push(`color=c=${bg}:s=${CW}x${CH}:r=30[c${i}]`); names.push(`[c${i}]`); }
    if (rows === 1) parts.push(`${names.join('')}hstack=inputs=${cells}[st]`);
    else if (cols === 1) parts.push(`${names.join('')}vstack=inputs=${cells}[st]`);
    else {
      const lay = names.map((_, i) => `${(i % cols) * CW}_${Math.floor(i / cols) * CH}`).join('|');
      parts.push(`${names.join('')}xstack=inputs=${cells}:layout=${lay}[st]`);
    }
    W = cols * CW + g; H = rows * CH + g;
    parts.push(g ? `[st]pad=${W}:${H}:${g / 2}:${g / 2}:color=${bg}[v]` : '[st]null[v]');
    vmap = '[v]';
  }
  let amap = null;
  const withAudio = probes.map((p, i) => (p.hasAudio ? i : -1)).filter((i) => i >= 0);
  if (s.audio === 'mix' && withAudio.length > 1) {
    parts.push(`${withAudio.map((i) => `[${i}:a:0]`).join('')}amix=inputs=${withAudio.length}:duration=longest:normalize=0,alimiter=limit=0.97:level=false,apad[a]`);
    amap = '[a]';
  } else {
    // One sound track; silence-padded so it lasts as long as the picture (the output is cut with -t).
    const one = s.audio === 'mix' && withAudio.length === 1 ? withAudio[0] : /^\d+$/.test(String(s.audio)) && probes[+s.audio] && probes[+s.audio].hasAudio ? +s.audio : -1;
    if (one >= 0) { parts.push(`[${one}:a:0]apad[a]`); amap = '[a]'; }
  }
  return { graph: parts.join(';'), vmap, amap, width: W, height: H, duration: D };
}

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose 2 to 4 videos',
    dropHint: 'They are combined in the order shown; drag to reorder. Best with clips under a few minutes.',
    defaults: { layout: 'side', fit: 'fit', height: 480, gap: 0, bg: '#000000', audio: 'mix', length: 'shortest', pipPos: 'br', pipSize: 30, pipBorder: 4 },
    actionLabel: 'Combine videos',
    options(state) {
      const s = state.opts;
      const n = state.files.length;
      const lay = h('div', { class: 'm3-layout', role: 'radiogroup', 'aria-label': 'Layout' });
      const pipBox = h('div', { class: 'stack' },
        h('div', { class: 'm3-row', style: { alignItems: 'flex-start' } }, field('Small video position', positionPicker(s.pipPos, (v) => { s.pipPos = v; })),
          h('div', { class: 'stack m3-grow' },
            field('Small video size', slider(s.pipSize, { min: 10, max: 60, step: 1, format: (v) => `${v}% of the width`, onChange: (v) => { s.pipSize = v; } })),
            field('Border', slider(s.pipBorder, { min: 0, max: 20, step: 2, format: (v) => `${v} px`, onChange: (v) => { s.pipBorder = v; } })))),
        h('p', { class: 'field-hint' }, 'The first video fills the frame; the second sits on top of it.'));
      const gridBox = h('div', { class: 'stack' },
        h('div', { class: 'grid2' },
          field('How each video fits its cell', select([['fit', 'Show everything (may add bars)'], ['fill', 'Fill the cell (crops the edges)']], s.fit, (v) => { s.fit = v; })),
          field('Gap between videos', slider(s.gap, { min: 0, max: 40, step: 2, format: (v) => `${v} px`, onChange: (v) => { s.gap = v; } }))));
      const draw = () => {
        lay.replaceChildren(...LAYOUTS.map(([v, label, tpl]) => {
          const pic = tpl === 'pip'
            ? h('span', { class: 'pic', style: { position: 'relative' } }, h('i', {}), h('i', { style: { position: 'absolute', right: '3px', bottom: '3px', width: '40%', height: '40%', outline: '2px solid var(--bg-elev)' } }))
            : h('span', { class: 'pic', style: { gridTemplate: tpl } }, ...Array.from({ length: v === 'grid' ? 4 : 2 }, () => h('i', {})));
          return h('button', { type: 'button', role: 'radio', 'aria-checked': String(s.layout === v), class: s.layout === v ? 'on' : '', 'data-layout': v, onclick: () => { s.layout = v; draw(); } }, pic, label);
        }));
        pipBox.hidden = s.layout !== 'pip';
        gridBox.hidden = s.layout === 'pip';
      };
      draw();
      const audioOpts = [['mix', 'Mix the sound of all videos'], ...state.files.map((f, i) => [String(i), `Only video ${i + 1} (${f.name.length > 28 ? `${f.name.slice(0, 26)}...` : f.name})`]), ['none', 'No sound']];
      if (!audioOpts.some((o) => o[0] === String(s.audio))) s.audio = 'mix';
      return h('div', { class: 'stack' },
        n > 4 ? h('p', { class: 'note warn' }, 'Only the first 4 videos are used.') : null,
        field('Layout', lay), gridBox, pipBox,
        h('div', { class: 'grid2' },
          field(s.layout === 'pip' ? 'Output height' : 'Height of each video', select([[240, '240 px'], [360, '360 px'], [480, '480 px'], [720, '720 px'], [1080, '1080 px (slow)']], s.height, (v) => { s.height = +v; })),
          field('Background / border colour', colorInput(s.bg, (v) => { s.bg = v; }))),
        field('Sound', select(audioOpts, s.audio, (v) => { s.audio = v; })),
        field('If the videos have different lengths', segmented([['shortest', 'Stop with the shortest'], ['longest', 'Run to the longest (others freeze)']], s.length, (v) => { s.length = v; })));
    },
    async run(state, status) {
      const s = state.opts;
      const files = state.files.slice(0, 4);
      if (s.layout === 'pip' && files.length > 2) throw new Error('Picture in picture uses exactly two videos: the first is the background, the second the small one. Remove the others or pick another layout.');
      const probes = [];
      for (const f of files) {
        const p = await ffProbe(f, (x) => status.busy(x));
        if (!p.hasVideo || !p.width) throw new Error(`${f.name} has no video picture.`);
        if (!(p.duration > 0)) throw new Error(`Could not read the length of ${f.name}.`);
        probes.push(p);
      }
      const c = buildCollage(s, probes);
      if (c.width > 4096 || c.height > 4096) throw new Error(`The result would be ${c.width}×${c.height}, which is too large. Choose a smaller height.`);
      const inputs = files.map((f, i) => ({ name: inName(f, i), file: f }));
      const args = [];
      inputs.forEach((x) => args.push('-i', x.name));
      args.push('-filter_complex', c.graph, '-map', c.vmap);
      if (c.amap) args.push('-map', c.amap);
      args.push('-t', c.duration.toFixed(3), ...videoArgs('mp4', 'high', { audio: !!c.amap }), 'out.mp4');
      const [res] = await runJob(status, { inputs, args, output: 'out.mp4', duration: c.duration, label: 'Combining videos' });
      return [{ name: outName(files[0], `-${s.layout === 'pip' ? 'pip' : s.layout === 'side' ? 'side-by-side' : s.layout === 'stack' ? 'stacked' : 'grid'}`, 'mp4'), blob: outBlob(res.data, MIME.mp4), note: `${c.width}×${c.height} · ${formatTime(c.duration)}` }];
    },
  });
}
