import { h, field, select, numberInput, checkbox, formatTime } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs, computePeaks, mediaPreview } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { clamp } from './_media3-common.js';

export const CURVES = [['tri', 'Linear'], ['qsin', 'Smooth (equal power)'], ['hsin', 'S-curve'], ['esin', 'Steep S-curve'], ['log', 'Fast start (logarithmic)'], ['exp', 'Slow start (exponential)'], ['qua', 'Quadratic'], ['cub', 'Cubic']];

/** Gain (0..1) at fade progress t (0..1) for an ffmpeg afade curve; same formulas as libavfilter. */
export function curveGain(curve, t) {
  t = clamp(t, 0, 1);
  switch (curve) {
    case 'qsin': return Math.sin((t * Math.PI) / 2);
    case 'hsin': return (1 - Math.cos(t * Math.PI)) / 2;
    case 'esin': return 1 - Math.cos((Math.PI / 4) * (Math.pow(2 * t - 1, 3) + 1));
    case 'log': return clamp(1 + 0.2 * Math.log10(Math.max(t, 1e-10)), 0, 1);
    case 'exp': return Math.exp(-11.5129254649702 * (1 - t));
    case 'qua': return t * t;
    case 'cub': return t * t * t;
    default: return t;
  }
}

/** Waveform with the fade envelope drawn on top and two draggable handles. */
function fadeEditor(file, s, duration, onChange) {
  const canvas = h('canvas');
  const hIn = h('div', { class: 'm3-handle', role: 'slider', tabindex: 0, 'aria-label': 'Fade-in end' });
  const hOut = h('div', { class: 'm3-handle', role: 'slider', tabindex: 0, 'aria-label': 'Fade-out start' });
  const el = h('div', { class: 'm3-wave' }, canvas, hIn, hOut);
  let peaks = null;
  const draw = () => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    const g = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height, mid = H / 2;
    const cs = getComputedStyle(el);
    const env = (x) => {
      const t = (x / W) * duration;
      let a = 1;
      if (s.fadeIn > 0 && t < s.fadeIn) a *= curveGain(s.curveIn, t / s.fadeIn);
      if (s.fadeOut > 0 && t > duration - s.fadeOut) a *= curveGain(s.curveOut, (duration - t) / s.fadeOut);
      return a;
    };
    g.clearRect(0, 0, W, H);
    g.fillStyle = cs.getPropertyValue('--text-3') || '#888';
    if (peaks) {
      for (let x = 0; x < W; x++) {
        const i = Math.min(peaks.length - 1, Math.floor((x / W) * peaks.length));
        const hgt = Math.max(1, peaks[i] * env(x) * H * 0.9);
        g.fillRect(x, mid - hgt / 2, 1, hgt);
      }
    }
    g.strokeStyle = cs.getPropertyValue('--cat') || cs.getPropertyValue('--brand') || '#55f';
    g.lineWidth = 2 * dpr;
    g.beginPath();
    for (let x = 0; x <= W; x += 2) { const y = H - 3 * dpr - env(x) * (H - 6 * dpr); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
    hIn.style.left = `${(s.fadeIn / duration) * 100}%`;
    hOut.style.left = `${(1 - s.fadeOut / duration) * 100}%`;
  };
  const drag = (handle, which) => {
    const setT = (t) => {
      if (which === 'in') s.fadeIn = Math.round(clamp(t, 0, duration - s.fadeOut) * 10) / 10;
      else s.fadeOut = Math.round(clamp(duration - t, 0, duration - s.fadeIn) * 10) / 10;
      draw(); onChange();
    };
    handle.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); handle.setPointerCapture(ev.pointerId);
      const move = (m) => { const r = el.getBoundingClientRect(); setT(((m.clientX - r.left) / r.width) * duration); };
      const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); };
      handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
    });
    handle.addEventListener('keydown', (k) => {
      const d = k.key === 'ArrowLeft' ? -0.1 : k.key === 'ArrowRight' ? 0.1 : 0;
      if (!d) return;
      k.preventDefault();
      setT(which === 'in' ? s.fadeIn + d : duration - s.fadeOut + d);
    });
  };
  drag(hIn, 'in'); drag(hOut, 'out');
  const ro = new ResizeObserver(draw);
  ro.observe(el);
  computePeaks(file, 1600).then((p) => { peaks = p; draw(); });
  return { el, draw, destroy: () => ro.disconnect() };
}

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    multiple: true,
    audioOnly: true,
    preview: false,
    dropLabel: 'Choose audio files',
    dropHint: 'One file to fade in/out, or two or more to join them with crossfades. MP3, WAV, M4A, OGG, FLAC...',
    defaults: { fadeIn: 2, fadeOut: 3, curveIn: 'tri', curveOut: 'tri', cross: 3, crossCurve: 'qsin', edges: true, fmt: 'same', bitrate: 192 },
    actionLabel: 'Apply fade',
    options(state, ctx) {
      const s = state.opts;
      const multi = state.files.length > 1;
      const box = h('div', { class: 'stack' });
      const inIn = numberInput(s.fadeIn, { min: 0, step: 0.1, onChange: (v) => { s.fadeIn = Number.isFinite(v) && v >= 0 ? v : 0; ed && ed.draw(); } });
      const outIn = numberInput(s.fadeOut, { min: 0, step: 0.1, onChange: (v) => { s.fadeOut = Number.isFinite(v) && v >= 0 ? v : 0; ed && ed.draw(); } });
      let ed = null;
      const fadeFields = h('div', { class: 'stack' },
        h('div', { class: 'grid2' }, field('Fade in (seconds)', inIn), field('Fade in curve', select(CURVES, s.curveIn, (v) => { s.curveIn = v; ed && ed.draw(); }))),
        h('div', { class: 'grid2' }, field('Fade out (seconds)', outIn), field('Fade out curve', select(CURVES, s.curveOut, (v) => { s.curveOut = v; ed && ed.draw(); }))));
      if (!multi) {
        const f = state.files[0];
        const pv = mediaPreview(f, ctx.bag, { audioOnly: true });
        const slot = h('div', {});
        pv.ready.then((i) => {
          if (!(i.duration > 0)) return;
          if (s.fadeIn + s.fadeOut > i.duration) { s.fadeIn = Math.min(s.fadeIn, i.duration / 3); s.fadeOut = Math.min(s.fadeOut, i.duration / 3); inIn.value = s.fadeIn.toFixed(1); outIn.value = s.fadeOut.toFixed(1); }
          ed = fadeEditor(f, s, i.duration, () => { inIn.value = s.fadeIn; outIn.value = s.fadeOut; });
          ctx.bag.push(() => ed.destroy());
          slot.replaceChildren(ed.el, h('p', { class: 'field-hint' }, 'Drag the two handles, or type the lengths below. The line shows the volume over time.'));
        });
        box.append(pv.el, slot, fadeFields);
      } else {
        box.append(
          h('p', { class: 'note' }, `${state.files.length} files will be joined in the order shown, each overlapping the next with a crossfade.`),
          h('div', { class: 'grid2' },
            field('Crossfade length (seconds)', numberInput(s.cross, { min: 0.1, step: 0.1, onChange: (v) => { s.cross = v; } })),
            field('Crossfade curve', select(CURVES, s.crossCurve, (v) => { s.crossCurve = v; }))),
          checkbox('Also fade in at the very start and fade out at the end', s.edges, (v) => { s.edges = v; fadeFields.hidden = !v; }),
          fadeFields);
        fadeFields.hidden = !s.edges;
      }
      box.append(audioOutputFields(s, { allowSame: true }));
      return box;
    },
    async run(state, status) {
      const s = state.opts;
      const files = state.files;
      const fmt = resolveFormat(s.fmt, files[0]);
      const out = `out.${fmt}`;
      const durs = [];
      for (const f of files) durs.push(await getDuration(f, (x) => status.busy(x)));
      if (durs.some((d) => !(d > 0))) throw new Error('Could not read the length of one of the files.');
      if (files.length === 1) {
        const D = durs[0];
        if (!(s.fadeIn > 0) && !(s.fadeOut > 0)) throw new Error('Set a fade-in or fade-out length above 0.');
        if (s.fadeIn + s.fadeOut > D + 0.01) throw new Error(`The fades (${(s.fadeIn + s.fadeOut).toFixed(1)} s) are longer than the audio (${D.toFixed(1)} s).`);
        const af = [];
        if (s.fadeIn > 0) af.push(`afade=t=in:st=0:d=${s.fadeIn}:curve=${s.curveIn}`);
        if (s.fadeOut > 0) af.push(`afade=t=out:st=${Math.max(0, D - s.fadeOut).toFixed(3)}:d=${s.fadeOut}:curve=${s.curveOut}`);
        const name = inName(files[0]);
        const [res] = await runJob(status, { inputs: [{ name, file: files[0] }], args: ['-i', name, '-map', '0:a:0', '-af', af.join(','), ...audioArgs(fmt, { bitrate: s.bitrate }), out], output: out, duration: D, label: 'Fading' });
        return [{ name: outName(files[0], '-fade', fmt), blob: outBlob(res.data, MIME[fmt]), note: [s.fadeIn > 0 ? `in ${s.fadeIn}s` : '', s.fadeOut > 0 ? `out ${s.fadeOut}s` : ''].filter(Boolean).join(' · ') }];
      }
      const X = s.cross;
      if (!(X > 0)) throw new Error('Crossfade length must be above 0.');
      const shortest = Math.min(...durs);
      if (X * (files.length > 2 ? 2 : 1) > shortest) throw new Error(`The crossfade (${X} s) is too long for the shortest file (${shortest.toFixed(1)} s).`);
      const inputs = files.map((f, i) => ({ name: inName(f, i), file: f }));
      const args = [];
      inputs.forEach((x) => args.push('-i', x.name));
      // Bring every input to the same sample format/rate/layout, then chain acrossfade.
      let graph = files.map((_, i) => `[${i}:a:0]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`).join(';');
      let last = 'a0';
      for (let i = 1; i < files.length; i++) { graph += `;[${last}][a${i}]acrossfade=d=${X}:c1=${s.crossCurve}:c2=${s.crossCurve}[x${i}]`; last = `x${i}`; }
      const total = durs.reduce((a, b) => a + b, 0) - X * (files.length - 1);
      if (s.edges) {
        const af = [];
        if (s.fadeIn > 0) af.push(`afade=t=in:st=0:d=${s.fadeIn}:curve=${s.curveIn}`);
        if (s.fadeOut > 0) af.push(`afade=t=out:st=${Math.max(0, total - s.fadeOut).toFixed(3)}:d=${s.fadeOut}:curve=${s.curveOut}`);
        if (af.length) { graph += `;[${last}]${af.join(',')}[fin]`; last = 'fin'; }
      }
      args.push('-filter_complex', graph, '-map', `[${last}]`, ...audioArgs(fmt, { bitrate: s.bitrate }), out);
      const [res] = await runJob(status, { inputs, args, output: out, duration: total, label: 'Crossfading' });
      return [{ name: outName(files[0], '-crossfade', fmt), blob: outBlob(res.data, MIME[fmt]), note: `${files.length} files · ${formatTime(total)}` }];
    },
  });
}
