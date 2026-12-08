// Pure DSP for the "media3" batch (no DOM): pitch detection, spectrogram, phase-vocoder pitch shifting,
// voice effects, caption re-flow. Everything here runs in Node too, so it can be unit-tested.
import { fft } from './_audio2-dsp.js';

/* ------------------------------------------------------------------ */
/* Pitch detection (YIN with FFT correlation + multi-period refinement) */
/* ------------------------------------------------------------------ */

const pow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };

/**
 * Fundamental frequency of a mono buffer. Returns { freq, clarity (0..1), rms } or null when no clear pitch.
 * Needs at least ~2 periods of the lowest note in half the buffer: 8192 samples at 44.1/48 kHz covers down to ~25 Hz.
 */
export function detectPitch(x, sampleRate, { fmin = 25, fmax = 2100, threshold = 0.12, minRms = 0.004 } = {}) {
  const n = x.length;
  const W = n >> 1;
  let e = 0;
  for (let i = 0; i < n; i++) e += x[i] * x[i];
  const rms = Math.sqrt(e / n);
  if (rms < minRms) return null;
  const tauMax = Math.min(W - 2, Math.floor(sampleRate / fmin));
  const tauMin = Math.max(2, Math.floor(sampleRate / fmax));
  // r(tau) = Σ_{i<W} x[i]·x[i+tau]  via FFT cross-correlation.
  const N = pow2(n + W);
  const ar = new Float64Array(N), ai = new Float64Array(N), br = new Float64Array(N), bi = new Float64Array(N);
  for (let i = 0; i < W; i++) ar[i] = x[i];
  for (let i = 0; i < n; i++) br[i] = x[i];
  fft(ar, ai); fft(br, bi);
  for (let k = 0; k < N; k++) {
    const re = ar[k] * br[k] + ai[k] * bi[k];
    const im = ar[k] * bi[k] - ai[k] * br[k];
    ar[k] = re; ai[k] = im;
  }
  fft(ar, ai, true);
  // Energy terms via prefix sums.
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + x[i] * x[i];
  const e0 = pre[W];
  const d = new Float64Array(tauMax + 2);
  for (let t = 1; t <= tauMax + 1; t++) d[t] = Math.max(0, e0 + (pre[t + W] - pre[t]) - 2 * ar[t]);
  // Cumulative mean normalised difference.
  const c = new Float64Array(tauMax + 2);
  c[0] = 1;
  let run = 0;
  for (let t = 1; t <= tauMax + 1; t++) { run += d[t]; c[t] = run > 0 ? (d[t] * t) / run : 1; }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (c[t] < threshold) {
      while (t + 1 <= tauMax && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (c[t] < c[best]) best = t;
    if (c[best] > 0.35) return null;
    tau = best;
  }
  const clarity = Math.max(0, 1 - c[tau]);
  const refine = (t) => {
    if (t < 2 || t > tauMax) return t;
    const a = d[t - 1], b = d[t], cc = d[t + 1];
    const den = a - 2 * b + cc;
    return den > 0 ? t + (0.5 * (a - cc)) / den : t;
  };
  let period = refine(tau);
  // Refine on the largest multiple of the period that fits: same absolute error, m× smaller relative error.
  const m = Math.floor(tauMax / period);
  if (m >= 2) {
    const guess = Math.round(m * period);
    let best = guess;
    for (let t = Math.max(2, guess - 2); t <= Math.min(tauMax, guess + 2); t++) if (d[t] < d[best]) best = t;
    period = refine(best) / m;
  }
  return { freq: sampleRate / period, clarity, rms };
}

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Nearest equal-tempered note for a frequency. */
export function noteFromFreq(freq, a4 = 440) {
  const midiF = 69 + 12 * Math.log2(freq / a4);
  const midi = Math.round(midiF);
  return { midi, name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, cents: (midiF - midi) * 100, target: a4 * Math.pow(2, (midi - 69) / 12) };
}
export const midiToFreq = (midi, a4 = 440) => a4 * Math.pow(2, (midi - 69) / 12);
/** "E2", "A#3", "Bb1" → midi number */
export function noteToMidi(s) {
  const m = /^([A-Ga-g])([#♯b♭]?)(-?\d)$/.exec(s.trim());
  if (!m) return NaN;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase()];
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0;
  return (parseInt(m[3], 10) + 1) * 12 + base + acc;
}
export const centsBetween = (f, target) => 1200 * Math.log2(f / target);

/* ------------------------------------------------------------------ */
/* Spectrogram                                                         */
/* ------------------------------------------------------------------ */

function makeWindow(kind, N) {
  const w = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const p = (2 * Math.PI * i) / N;
    w[i] = kind === 'hamming' ? 0.54 - 0.46 * Math.cos(p)
      : kind === 'blackman' ? 0.42 - 0.5 * Math.cos(p) + 0.08 * Math.cos(2 * p)
        : kind === 'rect' ? 1 : 0.5 - 0.5 * Math.cos(p);
  }
  return w;
}

/**
 * Short-time spectrum in dBFS (a full-scale sine reads 0 dB).
 * Returns { db: Float32Array(columns × bins), columns, bins, sampleRate, fftSize, duration }.
 * For long files the hop is larger than the window; up to `avg` frames are power-averaged per column.
 */
export async function spectrogram(x, sampleRate, { fftSize = 2048, columns = 1200, window = 'hann', avg = 4, onProgress, pause } = {}) {
  const N = fftSize;
  const bins = N / 2 + 1;
  const win = makeWindow(window, N);
  let wsum = 0;
  for (let i = 0; i < N; i++) wsum += win[i];
  const scale = 2 / wsum;
  const len = x.length;
  columns = Math.max(1, Math.min(columns, Math.max(1, Math.ceil(len / 8))));
  const db = new Float32Array(columns * bins);
  const re = new Float64Array(N), im = new Float64Array(N), acc = new Float64Array(bins);
  const span = len / columns;
  const frames = Math.max(1, Math.min(avg, Math.round(span / (N / 2))));
  for (let c = 0; c < columns; c++) {
    acc.fill(0);
    for (let f = 0; f < frames; f++) {
      const center = Math.round((c + (f + 0.5) / frames) * span);
      const start = center - (N >> 1);
      for (let i = 0; i < N; i++) { const j = start + i; re[i] = j >= 0 && j < len ? x[j] * win[i] : 0; im[i] = 0; }
      fft(re, im);
      for (let k = 0; k < bins; k++) acc[k] += re[k] * re[k] + im[k] * im[k];
    }
    const o = c * bins;
    for (let k = 0; k < bins; k++) {
      const mag = Math.sqrt(acc[k] / frames) * scale;
      db[o + k] = mag > 1e-10 ? 20 * Math.log10(mag) : -200;
    }
    if (pause && c % 64 === 63) { onProgress && onProgress(c / columns); await pause(); }
  }
  onProgress && onProgress(1);
  return { db, columns, bins, sampleRate, fftSize: N, duration: len / sampleRate };
}

const hzToMel = (f) => 2595 * Math.log10(1 + f / 700);
const melToHz = (m) => 700 * (Math.pow(10, m / 2595) - 1);
/** Frequency at vertical fraction t (0 = bottom, 1 = top) for a scale. */
export function scaleFreq(t, scale, fmin, fmax) {
  if (scale === 'log') return fmin * Math.pow(fmax / fmin, t);
  if (scale === 'mel') return melToHz(hzToMel(fmin) + t * (hzToMel(fmax) - hzToMel(fmin)));
  return fmin + t * (fmax - fmin);
}
/** Inverse of scaleFreq. */
export function scalePos(f, scale, fmin, fmax) {
  if (scale === 'log') return Math.log(f / fmin) / Math.log(fmax / fmin);
  if (scale === 'mel') return (hzToMel(f) - hzToMel(fmin)) / (hzToMel(fmax) - hzToMel(fmin));
  return (f - fmin) / (fmax - fmin);
}

// Colour maps as control points (t, r, g, b).
const MAPS = {
  magma: [[0, 0, 0, 4], [0.13, 28, 16, 68], [0.25, 79, 18, 123], [0.38, 129, 37, 129], [0.5, 181, 54, 122], [0.63, 229, 80, 100], [0.75, 251, 135, 97], [0.88, 254, 194, 135], [1, 252, 253, 191]],
  viridis: [[0, 68, 1, 84], [0.13, 71, 44, 122], [0.25, 59, 81, 139], [0.38, 44, 113, 142], [0.5, 33, 144, 141], [0.63, 39, 173, 129], [0.75, 92, 200, 99], [0.88, 170, 220, 50], [1, 253, 231, 37]],
  inferno: [[0, 0, 0, 4], [0.13, 31, 12, 72], [0.25, 85, 15, 109], [0.38, 136, 34, 106], [0.5, 186, 54, 85], [0.63, 227, 89, 51], [0.75, 249, 140, 10], [0.88, 249, 201, 50], [1, 252, 255, 164]],
  classic: [[0, 0, 0, 0], [0.2, 0, 0, 120], [0.4, 0, 110, 200], [0.6, 180, 30, 60], [0.8, 255, 190, 0], [1, 255, 255, 255]],
  gray: [[0, 0, 0, 0], [1, 255, 255, 255]],
  'gray-inv': [[0, 255, 255, 255], [1, 0, 0, 0]],
};
export const COLOR_MAPS = Object.keys(MAPS);
/** 256-entry RGB lookup table for a colour map. */
export function colorLut(name) {
  const pts = MAPS[name] || MAPS.magma;
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = pts[0], b = pts[pts.length - 1];
    for (let j = 0; j < pts.length - 1; j++) if (t >= pts[j][0] && t <= pts[j + 1][0]) { a = pts[j]; b = pts[j + 1]; break; }
    const u = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
    for (let ch = 0; ch < 3; ch++) lut[i * 3 + ch] = Math.round(a[ch + 1] + u * (b[ch + 1] - a[ch + 1]));
  }
  return lut;
}

/** Paint a spectrogram into RGBA pixels (row 0 = top = fmax). */
export function renderSpectrogram(spec, { width, height, scale = 'log', fmin = 30, fmax, dbMin = -100, dbMax = 0, colormap = 'magma' } = {}) {
  const nyq = spec.sampleRate / 2;
  fmax = Math.min(fmax || nyq, nyq);
  fmin = Math.max(scale === 'linear' ? 0 : 1, Math.min(fmin, fmax / 2));
  const lut = colorLut(colormap);
  const out = new Uint8ClampedArray(width * height * 4);
  const { db, bins, columns } = spec;
  const binHz = nyq / (bins - 1);
  // Per-row bin range (so narrow rows interpolate and wide rows take the max).
  const lo = new Float64Array(height), hi = new Float64Array(height);
  for (let y = 0; y < height; y++) {
    const fTop = scaleFreq(1 - y / height, scale, fmin, fmax);
    const fBot = scaleFreq(1 - (y + 1) / height, scale, fmin, fmax);
    lo[y] = fBot / binHz; hi[y] = fTop / binHz;
  }
  const range = dbMax - dbMin;
  for (let px = 0; px < width; px++) {
    const c0 = Math.floor((px * columns) / width);
    const c1 = Math.max(c0 + 1, Math.floor(((px + 1) * columns) / width));
    for (let y = 0; y < height; y++) {
      let v = -200;
      const a = lo[y], b = hi[y];
      for (let c = c0; c < c1 && c < columns; c++) {
        const o = c * bins;
        if (b - a < 1) {
          const mid = Math.min(bins - 1.001, Math.max(0, (a + b) / 2));
          const k = Math.floor(mid), fr = mid - k;
          const val = db[o + k] * (1 - fr) + db[o + k + 1] * fr;
          if (val > v) v = val;
        } else {
          const k1 = Math.min(bins - 1, Math.floor(b));
          for (let k = Math.max(0, Math.ceil(a)); k <= k1; k++) if (db[o + k] > v) v = db[o + k];
        }
      }
      let t = (v - dbMin) / range;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const li = Math.round(t * 255) * 3;
      const p = (y * width + px) * 4;
      out[p] = lut[li]; out[p + 1] = lut[li + 1]; out[p + 2] = lut[li + 2]; out[p + 3] = 255;
    }
  }
  return out;
}

/** "Nice" tick values for an axis. */
export function freqTicks(scale, fmin, fmax) {
  if (scale === 'linear') {
    const step = [100, 200, 500, 1000, 2000, 5000, 10000].find((s) => (fmax - fmin) / s <= 10) || 20000;
    const t = [];
    for (let f = Math.ceil(fmin / step) * step; f <= fmax; f += step) t.push(f);
    return t;
  }
  return [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((f) => f >= fmin && f <= fmax);
}

/* ------------------------------------------------------------------ */
/* Filters & simple effects                                            */
/* ------------------------------------------------------------------ */

/** RBJ biquad, processed in place. type: lowpass | highpass | bandpass | peaking */
export function biquad(x, sampleRate, type, freq, q = 0.707, gainDb = 0) {
  const w0 = (2 * Math.PI * Math.min(freq, sampleRate * 0.49)) / sampleRate;
  const cos = Math.cos(w0), sin = Math.sin(w0), alpha = sin / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lowpass') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; }
  else if (type === 'highpass') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; }
  else if (type === 'bandpass') { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha; }
  else { const A = Math.pow(10, gainDb / 40); b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}

export function ringMod(x, sampleRate, freq) {
  const w = (2 * Math.PI * freq) / sampleRate;
  for (let i = 0; i < x.length; i++) x[i] *= Math.sin(w * i);
  return x;
}

export function distort(x, drive) {
  const k = 1 + drive * 20;
  const norm = Math.tanh(k);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / norm;
  return x;
}

/** Feedback delay. Returns a new (longer) array including the tail. */
export function echo(x, sampleRate, { delay = 0.28, feedback = 0.45, mix = 0.5 } = {}) {
  const D = Math.max(1, Math.round(delay * sampleRate));
  const tail = Math.min(sampleRate * 6, Math.ceil(D * (Math.log(0.001) / Math.log(Math.max(0.05, feedback)))));
  const out = new Float32Array(x.length + tail);
  const buf = new Float32Array(D);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const dry = i < x.length ? x[i] : 0;
    const wet = buf[p];
    buf[p] = dry + wet * feedback;
    p = (p + 1) % D;
    out[i] = dry + wet * mix;
  }
  return out;
}

/** Small Schroeder reverb (4 combs + 2 all-passes). Returns a new array with the tail. */
export function reverb(x, sampleRate, { size = 0.8, mix = 0.4 } = {}) {
  const s = sampleRate / 44100;
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => Math.round(d * s * (0.6 + size)));
  const alls = [225, 556, 441].map((d) => Math.round(d * s));
  const fb = 0.78 + 0.18 * size;
  const tail = Math.round(sampleRate * (1 + 3 * size));
  const n = x.length + tail;
  const wet = new Float32Array(n);
  for (const D of combs) {
    const buf = new Float32Array(D);
    let p = 0, lp = 0;
    for (let i = 0; i < n; i++) {
      const o = buf[p];
      lp = o * 0.7 + lp * 0.3; // damping
      buf[p] = (i < x.length ? x[i] : 0) + lp * fb;
      p = (p + 1) % D;
      wet[i] += o;
    }
  }
  for (const D of alls) {
    const buf = new Float32Array(D);
    let p = 0;
    for (let i = 0; i < n; i++) {
      const b = buf[p];
      const v = wet[i];
      buf[p] = v + b * 0.5;
      wet[i] = b - v * 0.5;
      p = (p + 1) % D;
    }
  }
  const out = new Float32Array(n);
  const g = mix / combs.length * 1.6;
  for (let i = 0; i < n; i++) out[i] = (i < x.length ? x[i] * (1 - mix * 0.5) : 0) + wet[i] * g;
  return out;
}

/** Slow pitch wobble (variable delay line). */
export function vibrato(x, sampleRate, { rate = 6, depth = 0.004 } = {}) {
  const out = new Float32Array(x.length);
  const d = depth * sampleRate;
  for (let i = 0; i < x.length; i++) {
    const pos = i - d - d * Math.sin((2 * Math.PI * rate * i) / sampleRate);
    const k = Math.floor(pos), f = pos - k;
    const a = k >= 0 && k < x.length ? x[k] : 0;
    const b = k + 1 >= 0 && k + 1 < x.length ? x[k + 1] : 0;
    out[i] = a + (b - a) * f;
  }
  return out;
}

/** Peak-normalise in place to `peak` if louder (or always when force). */
export function normalizePeak(x, peak = 0.97, force = false) {
  let m = 0;
  for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; }
  if (m > 0 && (m > peak || force)) { const g = peak / m; for (let i = 0; i < x.length; i++) x[i] *= g; }
  return x;
}

/* ------------------------------------------------------------------ */
/* STFT processing: phase vocoder, robot, whisper                      */
/* ------------------------------------------------------------------ */

function hann(N) { const w = new Float64Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); return w; }
const wrapPi = (p) => p - 2 * Math.PI * Math.round(p / (2 * Math.PI));

/** Smooth spectral envelope of a half-spectrum magnitude array via cepstral liftering. */
function envelope(mag, N, lifter, re, im) {
  const half = N >> 1;
  for (let k = 0; k <= half; k++) { re[k] = Math.log(mag[k] + 1e-9); im[k] = 0; }
  for (let k = 1; k < half; k++) { re[N - k] = re[k]; im[N - k] = 0; }
  fft(re, im, true);
  for (let q = lifter + 1; q < N - lifter; q++) { re[q] = 0; im[q] = 0; }
  for (let q = 0; q < N; q++) im[q] = 0;
  fft(re, im);
  const env = new Float64Array(half + 1);
  for (let k = 0; k <= half; k++) env[k] = Math.exp(re[k]);
  return env;
}

/**
 * Time-stretch with a phase-locked phase vocoder. factor > 1 → longer. Optional formant warp (ratio applied to the envelope).
 */
async function stretch(x, factor, { N = 2048, envWarp = 1, bandLimit = 1, sampleRate = 44100, pause } = {}) {
  const Hs = N / 4;
  const Ha = Hs / factor;
  const half = N >> 1;
  const win = hann(N);
  const outLen = Math.ceil(x.length * factor) + N;
  const out = new Float32Array(outLen);
  const wsum = new Float32Array(outLen);
  const re = new Float64Array(N), im = new Float64Array(N), er = new Float64Array(N), ei = new Float64Array(N);
  const mag = new Float64Array(half + 1), ph = new Float64Array(half + 1);
  const prevPh = new Float64Array(half + 1), synPh = new Float64Array(half + 1);
  const lifter = Math.max(8, Math.round(sampleRate / 1100));
  const kMax = Math.min(half, Math.floor(half * bandLimit));
  const frames = Math.ceil((x.length + N) / Ha);
  let first = true;
  for (let f = 0; f < frames; f++) {
    const aPos = Math.round(f * Ha) - half;
    for (let i = 0; i < N; i++) { const j = aPos + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= half; k++) { mag[k] = Math.hypot(re[k], im[k]); ph[k] = Math.atan2(im[k], re[k]); }
    if (first) { synPh.set(ph); first = false; } else {
      // Peaks get a proper phase advance; neighbours are locked to their peak (keeps transients/voice clear).
      let lastPeak = -1;
      const peaks = [];
      for (let k = 1; k < half; k++) if (mag[k] > mag[k - 1] && mag[k] >= mag[k + 1] && mag[k] > (mag[k - 2] || 0) && mag[k] >= (mag[k + 2] || 0)) peaks.push(k);
      if (!peaks.length) peaks.push(1);
      const newPh = new Float64Array(half + 1);
      for (const k of peaks) {
        const omega = (2 * Math.PI * k) / N;
        const dphi = wrapPi(ph[k] - prevPh[k] - omega * Ha);
        newPh[k] = synPh[k] + (omega + dphi / Ha) * Hs;
      }
      let pi = 0;
      for (let k = 0; k <= half; k++) {
        while (pi + 1 < peaks.length && Math.abs(peaks[pi + 1] - k) < Math.abs(peaks[pi] - k)) pi++;
        const p = peaks[pi];
        if (k !== p) newPh[k] = newPh[p] + (ph[k] - ph[p]);
        lastPeak = p;
      }
      void lastPeak;
      synPh.set(newPh);
    }
    prevPh.set(ph);
    let m = mag;
    if (Math.abs(envWarp - 1) > 1e-3) {
      const env = envelope(mag, N, lifter, er, ei);
      m = new Float64Array(half + 1);
      for (let k = 0; k <= half; k++) {
        const src = k * envWarp;
        const k0 = Math.floor(src);
        const e2 = k0 >= half ? env[half] * 0.05 : env[k0] + (env[k0 + 1] - env[k0]) * (src - k0);
        m[k] = (mag[k] / (env[k] + 1e-12)) * e2;
      }
    }
    for (let k = 0; k <= half; k++) {
      const a = k > kMax ? 0 : m[k];
      re[k] = a * Math.cos(synPh[k]); im[k] = a * Math.sin(synPh[k]);
      if (k > 0 && k < half) { re[N - k] = re[k]; im[N - k] = -im[k]; }
    }
    fft(re, im, true);
    const sPos = f * Hs - half;
    for (let i = 0; i < N; i++) {
      const j = sPos + i;
      if (j < 0 || j >= outLen) continue;
      out[j] += re[i] * win[i];
      wsum[j] += win[i] * win[i];
    }
    if (pause && f % 200 === 199) await pause(f / frames);
  }
  for (let i = 0; i < outLen; i++) if (wsum[i] > 1e-3) out[i] /= wsum[i];
  return out.subarray(0, Math.ceil(x.length * factor));
}

/** Cubic resample by reading at `ratio` input samples per output sample. */
function resampleBy(x, ratio, outLen) {
  const out = new Float32Array(outLen);
  const n = x.length;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const k = Math.floor(pos), t = pos - k;
    const p0 = x[k - 1 < 0 ? 0 : k - 1] || 0, p1 = k < n ? x[k] : 0, p2 = k + 1 < n ? x[k + 1] : 0, p3 = k + 2 < n ? x[k + 2] : 0;
    out[i] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  return out;
}

/**
 * Change pitch without changing duration.
 * semitones: pitch shift; formant: formant shift in semitones (0 = keep the natural voice character,
 * equal to `semitones` = classic "chipmunk/giant" where everything moves together).
 */
export async function pitchShift(x, sampleRate, { semitones = 0, formant = 0, pause } = {}) {
  const r = Math.pow(2, semitones / 12);
  const fr = Math.pow(2, formant / 12);
  if (Math.abs(r - 1) < 1e-4 && Math.abs(fr - 1) < 1e-4) return Float32Array.from(x);
  const stretched = await stretch(x, r, { envWarp: r / fr, bandLimit: r > 1 ? 1 / r : 1, sampleRate, pause });
  return resampleBy(stretched, r, x.length);
}

/** Monotone "robot": every frame gets zero phase, so the pitch becomes sampleRate / hop. */
export function robot(x, sampleRate, { hz = 110 } = {}) {
  const N = 1024, half = N >> 1;
  const H = Math.max(64, Math.round(sampleRate / hz));
  const win = hann(N);
  const out = new Float32Array(x.length + N), wsum = new Float32Array(x.length + N);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let pos = -half; pos < x.length; pos += H) {
    for (let i = 0; i < N; i++) { const j = pos + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < N; k++) { re[k] = Math.hypot(re[k], im[k]); im[k] = 0; }
    fft(re, im, true);
    // Zero-phase frames peak at index 0: rotate so the pulse sits mid-window.
    for (let i = 0; i < N; i++) {
      const j = pos + i;
      if (j < 0 || j >= out.length) continue;
      const v = re[(i + half) % N] * win[i];
      out[j] += v; wsum[j] += win[i] * win[i];
    }
  }
  const norm = N / (H * 2.667); // Σ hann² per sample ≈ 0.375·N/H
  for (let i = 0; i < out.length; i++) out[i] /= Math.max(norm, wsum[i]);
  return out.subarray(0, x.length);
}

/** Whisper: keep the spectral shape, replace the phase with noise (removes the voiced pitch). */
export function whisper(x, sampleRate, rand = Math.random) {
  const N = 1024, half = N >> 1, H = N / 4;
  const win = hann(N);
  const out = new Float32Array(x.length + N);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let pos = -half; pos < x.length; pos += H) {
    for (let i = 0; i < N; i++) { const j = pos + i; re[i] = j >= 0 && j < x.length ? x[j] * win[i] : 0; im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < half; k++) {
      const m = Math.hypot(re[k], im[k]);
      const p = rand() * 2 * Math.PI;
      re[k] = m * Math.cos(p); im[k] = m * Math.sin(p);
      re[N - k] = re[k]; im[N - k] = -im[k];
    }
    re[0] = 0; im[0] = 0; re[half] = 0; im[half] = 0;
    fft(re, im, true);
    for (let i = 0; i < N; i++) { const j = pos + i; if (j >= 0 && j < out.length) out[j] += (re[i] * win[i]) / 1.5; }
  }
  const o = out.subarray(0, x.length);
  biquad(o, sampleRate, 'highpass', 350, 0.7);
  return o;
}

/* ------------------------------------------------------------------ */
/* Voice presets                                                       */
/* ------------------------------------------------------------------ */

export const VOICE_PRESETS = [
  ['none', 'Custom / none'], ['deep', 'Deep'], ['chipmunk', 'Chipmunk'], ['robot', 'Robot'], ['telephone', 'Telephone'], ['radio', 'Old radio'],
  ['echo', 'Echo'], ['cave', 'Cave / reverb'], ['whisper', 'Whisper'], ['alien', 'Alien'], ['megaphone', 'Megaphone'], ['reverse', 'Reverse'],
  ['giant', 'Giant'], ['child', 'Child'],
];
/** Pitch/formant starting points for each preset (semitones). */
export const PRESET_PITCH = { deep: [-5, -2], chipmunk: [8, 6], giant: [-9, -7], child: [5, 3], alien: [4, -3], robot: [0, 0], none: [0, 0] };

/**
 * Apply a voice effect to one channel. opts: { preset, semitones, formant, amount (0..1), pause(frac) }
 * Returns a Float32Array (may be longer than the input for echo/reverb tails).
 */
export async function voiceEffect(x, sampleRate, { preset = 'none', semitones = 0, formant = 0, amount = 0.5, pause, rand } = {}) {
  let y = Float32Array.from(x);
  if (preset === 'reverse') y.reverse();
  if (semitones || formant) y = await pitchShift(y, sampleRate, { semitones, formant, pause });
  switch (preset) {
    case 'robot': y = Float32Array.from(robot(y, sampleRate, { hz: 80 + amount * 120 })); break;
    case 'telephone': biquad(y, sampleRate, 'highpass', 400, 0.8); biquad(y, sampleRate, 'highpass', 400, 0.8); biquad(y, sampleRate, 'lowpass', 3200, 0.8); biquad(y, sampleRate, 'lowpass', 3200, 0.8); distort(y, 0.05 + amount * 0.15); break;
    case 'radio': {
      biquad(y, sampleRate, 'highpass', 500, 0.9); biquad(y, sampleRate, 'lowpass', 2600, 0.9); biquad(y, sampleRate, 'peaking', 1500, 1.2, 6); distort(y, 0.2 + amount * 0.5);
      const r = rand || Math.random;
      const n = 0.004 + amount * 0.012;
      for (let i = 0; i < y.length; i++) y[i] = y[i] * 0.9 + (r() * 2 - 1) * n;
      break;
    }
    case 'echo': y = echo(y, sampleRate, { delay: 0.18 + amount * 0.3, feedback: 0.3 + amount * 0.35, mix: 0.55 }); break;
    case 'cave': y = reverb(y, sampleRate, { size: 0.5 + amount * 0.5, mix: 0.35 + amount * 0.4 }); break;
    case 'whisper': y = Float32Array.from(whisper(y, sampleRate, rand)); break;
    case 'alien': ringMod(y, sampleRate, 30 + amount * 90); y = vibrato(y, sampleRate, { rate: 7, depth: 0.002 + amount * 0.003 }); break;
    case 'megaphone': biquad(y, sampleRate, 'highpass', 600, 1); biquad(y, sampleRate, 'lowpass', 3800, 1); biquad(y, sampleRate, 'peaking', 2000, 1.5, 8); distort(y, 0.4 + amount * 0.5); y = echo(y, sampleRate, { delay: 0.09, feedback: 0.15, mix: 0.25 }); break;
    default: break;
  }
  return normalizePeak(y, 0.97, preset !== 'none' && preset !== 'reverse');
}

/* ------------------------------------------------------------------ */
/* Captions                                                            */
/* ------------------------------------------------------------------ */

/** Greedy wrap into lines of at most maxChars (words longer than a line stay whole). */
export function wrapLines(text, maxChars) {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Wrap into ≤ lines.length lines but balance their lengths (nicer two-line captions). */
function balance(text, maxChars) {
  const lines = wrapLines(text, maxChars);
  if (lines.length !== 2) return lines;
  const words = text.split(' ');
  let best = lines, bestDiff = Math.abs(lines[0].length - lines[1].length);
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (a.length > maxChars || b.length > maxChars) continue;
    const d = Math.abs(a.length - b.length);
    if (d < bestDiff) { best = [a, b]; bestDiff = d; }
  }
  return best;
}

/**
 * Re-flow captions so none exceeds maxLines × maxChars. Long cues are split at sentence ends / commas where possible,
 * and their time is shared in proportion to the text length.
 */
export function reflowCues(cues, { maxChars = 42, maxLines = 2, minDuration = 0.7 } = {}) {
  const out = [];
  const cap = maxChars * maxLines;
  for (const c of cues) {
    const text = c.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const dur = Math.max(0.05, c.end - c.start);
    if (wrapLines(text, maxChars).length <= maxLines) { out.push({ start: c.start, end: c.end, text: balance(text, maxChars).join('\n') }); continue; }
    // Split into pieces of at most `cap` characters that also wrap within maxLines.
    const words = text.split(' ');
    const pieces = [];
    let cur = [];
    const fits = (arr) => { const s = arr.join(' '); return s.length <= cap && wrapLines(s, maxChars).length <= maxLines; };
    for (let i = 0; i < words.length; i++) {
      const next = [...cur, words[i]];
      if (cur.length && !fits(next)) { pieces.push(cur); cur = [words[i]]; continue; }
      cur = next;
      // Prefer breaking after sentence punctuation once the piece is reasonably full.
      if (/[.!?…]["')\]]?$/.test(words[i]) && cur.join(' ').length >= cap * 0.5 && i < words.length - 1) { pieces.push(cur); cur = []; }
    }
    if (cur.length) pieces.push(cur);
    const total = pieces.reduce((s, p) => s + p.join(' ').length, 0) || 1;
    let t = c.start;
    pieces.forEach((p, i) => {
      const s = p.join(' ');
      const d = (dur * s.length) / total;
      const end = i === pieces.length - 1 ? c.end : t + d;
      out.push({ start: t, end: Math.max(end, t + Math.min(minDuration, d)), text: balance(s, maxChars).join('\n') });
      t = end;
    });
  }
  // Remove overlaps created by the minimum duration.
  for (let i = 0; i < out.length - 1; i++) if (out[i].end > out[i + 1].start) out[i].end = Math.max(out[i].start + 0.05, out[i + 1].start);
  return out;
}

const p2 = (n) => String(n).padStart(2, '0');
export function assTime(sec) {
  const cs = Math.round(Math.max(0, sec) * 100);
  return `${Math.floor(cs / 360000)}:${p2(Math.floor((cs % 360000) / 6000))}:${p2(Math.floor((cs % 6000) / 100))}.${p2(cs % 100)}`;
}
/** "#rrggbb" → ASS &HAABBGGRR */
export const assColor = (hex, alpha = 0) => `&H${alpha.toString(16).padStart(2, '0')}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase();

/** Build a complete .ass file. style: { font, size (px at PlayResY 288), color, outline, boxed, pos: 'bottom'|'top'|'middle', bold } */
export function toAss(cues, style = {}) {
  const s = { font: 'Liberation Sans', size: 20, color: '#ffffff', outline: true, boxed: false, pos: 'bottom', bold: false, ...style };
  const align = s.pos === 'top' ? 8 : s.pos === 'middle' ? 5 : 2;
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: 384\nPlayResY: 288\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\n`
    + 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n'
    + `Style: Default,${s.font},${s.size},${assColor(s.color)},&H000000FF,${s.boxed ? '&H80000000' : '&H00000000'},${s.boxed ? '&H80000000' : '&H00000000'},${s.bold ? -1 : 0},0,0,0,100,100,0,0,${s.boxed ? 3 : 1},${s.boxed ? 3 : s.outline ? 1.5 : 0},0,${align},12,12,14,1\n\n`
    + '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  return head + cues.map((c) => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Default,,0,0,0,,${c.text.replace(/\r?\n/g, '\\N')}`).join('\n') + '\n';
}

function stamp(sec, sep) {
  const ms = Math.round(Math.max(0, sec) * 1000);
  return `${p2(Math.floor(ms / 3600000))}:${p2(Math.floor((ms % 3600000) / 60000))}:${p2(Math.floor((ms % 60000) / 1000))}${sep}${String(ms % 1000).padStart(3, '0')}`;
}
export const cuesToSrt = (cues) => cues.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text}\n`).join('\n');
export const cuesToVtt = (cues) => `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n')}`;

/* ------------------------------------------------------------------ */
/* Loudness log parsing                                                */
/* ------------------------------------------------------------------ */

/** Pull the JSON block that `loudnorm=print_format=json` prints out of ffmpeg's log lines. */
export function parseLoudnorm(lines) {
  const text = lines.join('\n');
  const i = text.lastIndexOf('{');
  const j = text.indexOf('}', i);
  if (i < 0 || j < 0) return null;
  try {
    const o = JSON.parse(text.slice(i, j + 1));
    const num = (v) => (v === '-inf' ? -Infinity : v === 'inf' ? Infinity : parseFloat(v));
    return { i: num(o.input_i), tp: num(o.input_tp), lra: num(o.input_lra), thresh: num(o.input_thresh), offset: num(o.target_offset) };
  } catch { return null; }
}

/**
 * Speech regions [{start,end}] of a mono signal from its short-time energy (20 ms frames). The threshold sits
 * between the noise floor and the loud parts; gaps shorter than `bridge` s are closed, blips under `minLen` dropped.
 */
export function speechRegions(x, sr, { bridge = 0.3, minLen = 0.12 } = {}) {
  const hop = Math.round(sr * 0.02);
  const n = Math.floor(x.length / hop);
  if (n < 3) return [];
  const db = new Float32Array(n);
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * hop, e = i + hop; i < e; i++) s += x[i] * x[i]; db[f] = 10 * Math.log10(s / hop + 1e-12); }
  const sorted = Float32Array.from(db).sort();
  const floor = sorted[Math.floor(n * 0.1)], loud = sorted[Math.floor(n * 0.95)];
  if (loud - floor < 10) return [{ start: 0, end: x.length / sr }]; // no clear pauses: treat all as speech
  const thr = Math.max(floor + 10, floor + (loud - floor) * 0.3);
  const regs = [];
  for (let f = 0; f < n; f++) {
    if (db[f] < thr) continue;
    const t0 = f * 0.02, t1 = (f + 1) * 0.02;
    const last = regs[regs.length - 1];
    if (last && t0 - last.end <= bridge) last.end = t1; else regs.push({ start: t0, end: t1 });
  }
  return regs.filter((r) => r.end - r.start >= minLen);
}

/**
 * Tighten caption times to the speech actually heard: each cue's start moves to the first speech inside it
 * (or just before), its end to the last. Cues stay in order and never overlap. Text is untouched.
 */
export function snapToSpeech(cues, regions, { lead = 0.05, tail = 0.15, slack = 0.4 } = {}) {
  const out = cues.map((c) => ({ ...c }));
  if (!regions.length || !out.length) return out;
  // Each speech region belongs to the one cue it overlaps most (a long segment must not swallow the next phrase).
  const own = out.map(() => []);
  for (const r of regions) {
    let best = -1, bestOv = 0;
    out.forEach((c, i) => { const ov = Math.min(r.end, c.end + slack) - Math.max(r.start, c.start - slack); if (ov > bestOv) { bestOv = ov; best = i; } });
    if (best >= 0) own[best].push(r);
  }
  out.forEach((c, i) => {
    const hit = own[i];
    if (!hit.length) return;
    const start = Math.max(c.start - slack, hit[0].start - lead);
    const end = Math.min(c.end + slack, hit[hit.length - 1].end + tail);
    if (end - start >= 0.3) { c.start = Math.max(0, start); c.end = end; }
  });
  for (let i = 1; i < out.length; i++) if (out[i].start < out[i - 1].end) { const m = (out[i].start + out[i - 1].end) / 2; out[i - 1].end = Math.max(out[i - 1].start + 0.2, Math.min(out[i - 1].end, m)); out[i].start = Math.max(out[i].start, out[i - 1].end); }
  return out;
}
