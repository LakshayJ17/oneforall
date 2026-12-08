import { h, field, select, segmented, slider, canvasToBlob, makeCanvas, formatTime, baseName } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, getDuration, runJob } from '../video/_media-common.js';
import { decodeAudio, monoMix, yieldUI } from './_audio2-common.js';
import './_media3-common.js';
import { spectrogram, renderSpectrogram, scalePos, freqTicks, colorLut, COLOR_MAPS } from './_media3-dsp.mjs';

const LONG = 20 * 60; // seconds; longer files are decoded at a lower sample rate by the media engine
const MAP_LABELS = { magma: 'Magma', viridis: 'Viridis', inferno: 'Inferno', classic: 'Classic (blue-red-yellow)', gray: 'Grayscale', 'gray-inv': 'Grayscale (white background)' };

const fmtHz = (f) => (f >= 1000 ? `${+(f / 1000).toFixed(1)}k` : String(f));
function timeTicks(duration) {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  const step = steps.find((s) => duration / s <= 12) || 7200;
  const t = [];
  for (let x = 0; x <= duration + 1e-9; x += step) t.push(Math.round(x * 100) / 100);
  return { step, ticks: t };
}
const fmtT = (t, step) => (step < 1 ? `${t.toFixed(1)}s` : t < 60 && step < 60 ? `${t}s` : formatTime(t));

/** Draw the full figure (plot + axes + colour bar) and return the canvas. */
export function drawFigure(spec, o, title) {
  const W = o.width, H = o.height;
  const m = { l: 64, r: 86, t: title ? 34 : 14, b: 40 };
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const nyq = spec.sampleRate / 2;
  const fmax = Math.min(o.fmax || nyq, nyq);
  const fmin = o.scale === 'linear' ? 0 : Math.min(o.fmin || 30, fmax / 4);
  const light = o.colormap === 'gray-inv';
  const bg = light ? '#ffffff' : '#0c0c10', fg = light ? '#16161a' : '#e8e8ee', dim = light ? '#6a6a75' : '#9a9aa8';
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const px = renderSpectrogram(spec, { width: pw, height: ph, scale: o.scale, fmin, fmax, dbMin: o.dbMin, dbMax: o.dbMax, colormap: o.colormap });
  g.putImageData(new ImageData(px, pw, ph), m.l, m.t);
  g.strokeStyle = dim; g.lineWidth = 1; g.strokeRect(m.l - 0.5, m.t - 0.5, pw + 1, ph + 1);
  g.fillStyle = fg; g.font = '12px system-ui, -apple-system, Segoe UI, sans-serif';
  if (title) { g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '600 14px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillText(title.length > 90 ? `${title.slice(0, 88)}...` : title, m.l, 17); g.font = '12px system-ui, -apple-system, Segoe UI, sans-serif'; }
  // Frequency axis
  g.textAlign = 'right'; g.textBaseline = 'middle';
  let lastY = Infinity;
  for (const f of freqTicks(o.scale === 'mel' ? 'log' : o.scale, Math.max(fmin, o.scale === 'linear' ? 0 : 1), fmax)) {
    const y = m.t + ph * (1 - scalePos(f, o.scale, fmin, fmax));
    if (y < m.t - 1 || y > m.t + ph + 1 || lastY - y < 13) continue;
    lastY = y;
    g.fillStyle = dim; g.fillRect(m.l - 5, Math.round(y), 5, 1);
    g.fillStyle = fg; g.fillText(`${fmtHz(f)} Hz`, m.l - 8, y);
  }
  // Time axis
  g.textAlign = 'center'; g.textBaseline = 'top';
  const tt = timeTicks(spec.duration);
  for (const t of tt.ticks) {
    const x = m.l + (t / spec.duration) * pw;
    g.fillStyle = dim; g.fillRect(Math.round(x), m.t + ph, 1, 5);
    g.fillStyle = fg; g.fillText(fmtT(t, tt.step), x, m.t + ph + 8);
  }
  // Colour bar
  const lut = colorLut(o.colormap);
  const bx = m.l + pw + 16, bw = 12;
  for (let y = 0; y < ph; y++) { const i = Math.round((1 - y / (ph - 1)) * 255) * 3; g.fillStyle = `rgb(${lut[i]},${lut[i + 1]},${lut[i + 2]})`; g.fillRect(bx, m.t + y, bw, 1); }
  g.strokeStyle = dim; g.strokeRect(bx - 0.5, m.t - 0.5, bw + 1, ph + 1);
  g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle';
  const stepDb = (o.dbMax - o.dbMin) / 4;
  for (let i = 0; i <= 4; i++) { const v = o.dbMax - i * stepDb; g.fillText(`${Math.round(v)} dB`, bx + bw + 6, m.t + (i / 4) * ph + (i === 0 ? 5 : i === 4 ? -5 : 0)); }
  return c;
}

/** Mono samples for analysis: browser decoder for normal files, media engine (lower rate) for very long ones. */
async function loadMono(file, status) {
  const D = await getDuration(file, (x) => status.busy(x));
  if (D > LONG) {
    const name = inName(file);
    const sr = 22050;
    const [res] = await runJob(status, { inputs: [{ name, file }], args: ['-i', name, '-map', '0:a:0', '-ac', '1', '-ar', String(sr), '-f', 'f32le', 'spec.raw'], output: 'spec.raw', duration: D, label: 'Decoding (long file, analysed up to 11 kHz)' });
    return { x: new Float32Array(res.data.buffer, res.data.byteOffset, res.data.byteLength >> 2), sr };
  }
  status.busy('Decoding audio...');
  const ab = await decodeAudio(file, (x) => status.busy(x));
  return { x: monoMix(ab), sr: ab.sampleRate };
}

export async function mount(root) {
  const cache = new WeakMap();
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, OGG, FLAC or a video file. Long recordings are supported.',
    defaults: { scale: 'log', fft: 2048, window: 'hann', colormap: 'magma', dbMin: -100, dbMax: 0, fmax: 0, size: '1600x700', title: true },
    actionLabel: 'Create spectrogram',
    options(state) {
      const s = state.opts;
      return h('div', { class: 'stack' },
        field('Frequency scale', segmented([['linear', 'Linear'], ['log', 'Logarithmic'], ['mel', 'Mel']], s.scale, (v) => { s.scale = v; }), 'Logarithmic and Mel give low notes more room, like our hearing does.'),
        h('div', { class: 'grid2' },
          field('Window size', select([[512, '512 (sharp in time)'], [1024, '1024'], [2048, '2048 (balanced)'], [4096, '4096'], [8192, '8192 (sharp in pitch)']], s.fft, (v) => { s.fft = +v; })),
          field('Window', select([['hann', 'Hann'], ['hamming', 'Hamming'], ['blackman', 'Blackman']], s.window, (v) => { s.window = v; }))),
        h('div', { class: 'grid2' },
          field('Colours', select(COLOR_MAPS.map((m) => [m, MAP_LABELS[m]]), s.colormap, (v) => { s.colormap = v; })),
          field('Highest frequency', select([[0, 'Full range'], [20000, '20 kHz'], [16000, '16 kHz'], [10000, '10 kHz'], [8000, '8 kHz'], [5000, '5 kHz'], [2000, '2 kHz']], s.fmax, (v) => { s.fmax = +v; }))),
        field('Quietest level shown', slider(s.dbMin, { min: -140, max: -40, step: 5, format: (v) => `${v} dB`, onChange: (v) => { s.dbMin = v; } })),
        field('Loudest level shown', slider(s.dbMax, { min: -30, max: 0, step: 1, format: (v) => `${v} dB`, onChange: (v) => { s.dbMax = v; } })),
        field('Image size', select([['1200x500', '1200 × 500'], ['1600x700', '1600 × 700'], ['2400x900', '2400 × 900'], ['3840x1200', '3840 × 1200'], ['6000x1400', '6000 × 1400 (long files)']], s.size, (v) => { s.size = v; })));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const [W, H] = s.size.split('x').map(Number);
      let c = cache.get(f);
      if (!c) { c = { mono: await loadMono(f, status), specs: {} }; cache.set(f, c); }
      const cols = W - 150;
      const key = `${s.fft}|${s.window}|${cols}`;
      if (!c.specs[key]) {
        c.specs = {}; // keep only the latest analysis in memory
        c.specs[key] = await spectrogram(c.mono.x, c.mono.sr, { fftSize: s.fft, window: s.window, columns: cols, pause: yieldUI, onProgress: (p) => status.progress(p, `Analysing... ${Math.round(p * 100)}%`) });
      }
      status.busy('Drawing...');
      await yieldUI();
      const canvas = drawFigure(c.specs[key], { width: W, height: H, scale: s.scale, fmax: s.fmax, dbMin: s.dbMin, dbMax: Math.max(s.dbMax, s.dbMin + 10), colormap: s.colormap }, f.name);
      const blob = await canvasToBlob(canvas, 'image/png');
      return [{ name: `${baseName(f.name)}-spectrogram.png`, blob, note: `${W}×${H} · ${s.scale} scale · ${(c.mono.sr / 2000).toFixed(1)} kHz range` }];
    },
  });
}
