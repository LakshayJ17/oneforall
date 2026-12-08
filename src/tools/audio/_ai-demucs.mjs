// HTDemucs (Hybrid Transformer Demucs v4) host-side DSP: a faithful JS port of demucs' `_spec`, `_ispec`
// and `apply_model` (segmenting + triangular-weighted overlap-add). The neural network itself runs in ONNX
// (Ghilda/htdemucs-onnx), which takes the raw stereo segment plus its complex spectrogram and returns the
// frequency-branch spectrogram and time-branch waveform for each of the 4 sources.
// Pure JS (no DOM), so it runs in a Web Worker and in Node for validation.

export const SR = 44100;
export const SEG = 343980; // 7.8 s training segment
export const NFFT = 4096;
export const HOP = 1024;
export const BINS = 2048; // NFFT/2, last (Nyquist) bin dropped like demucs
export const FRAMES = Math.ceil(SEG / HOP); // 336
export const SOURCES = ['drums', 'bass', 'other', 'vocals'];

/* ------------------------------------------------------------------ */
/* FFT (radix-2, precomputed tables, size 4096)                        */
/* ------------------------------------------------------------------ */

const N = NFFT;
const LOG2N = Math.log2(N);
const REV = new Uint16Array(N);
for (let i = 0; i < N; i++) {
  let r = 0;
  for (let b = 0; b < LOG2N; b++) r |= ((i >> b) & 1) << (LOG2N - 1 - b);
  REV[i] = r;
}
const COS = new Float64Array(N / 2);
const SIN = new Float64Array(N / 2);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SIN[i] = Math.sin((2 * Math.PI * i) / N); }
// Periodic Hann window (torch.hann_window default).
export const WIN = new Float64Array(N);
for (let i = 0; i < N; i++) WIN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);

/** In-place complex FFT of length 4096. sign -1 = forward, +1 = inverse (unscaled). */
function fft(re, im, sign) {
  for (let i = 0; i < N; i++) {
    const j = REV[i];
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    const step = N / size;
    for (let i = 0; i < N; i += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const wr = COS[t], wi = sign * SIN[t];
        const a = i + k, b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Padding helpers (torch semantics)                                   */
/* ------------------------------------------------------------------ */

/** Reflect-pad (edge sample not repeated), like F.pad(mode='reflect'). */
function reflectPad(x, left, right) {
  const n = x.length;
  const out = new Float32Array(n + left + right);
  out.set(x, left);
  for (let i = 0; i < left; i++) out[left - 1 - i] = x[reflectIdx(i + 1, n)];
  for (let j = 0; j < right; j++) out[left + n + j] = x[reflectIdx(n - 2 - j, n)];
  return out;
}
function reflectIdx(i, n) {
  if (n === 1) return 0;
  const p = 2 * (n - 1);
  i = ((i % p) + p) % p;
  return i < n ? i : p - i;
}

/* ------------------------------------------------------------------ */
/* Spectrogram (HTDemucs._spec) and inverse (HTDemucs._ispec)          */
/* ------------------------------------------------------------------ */

/**
 * Complex spectrogram of a stereo segment (length SEG) as CAC channels [L.re, L.im, R.re, R.im],
 * shape [4, BINS, FRAMES] flattened (channel-major, then freq, then time). Un-normalised.
 */
export function spec(L, R) {
  const n = L.length;
  const le = Math.ceil(n / HOP);
  const pad = (HOP / 2) * 3;
  // demucs pad1d reflect, then torch.stft(center=True) reflect-pads NFFT/2 on both sides.
  const pl = reflectPad(reflectPad(L, pad, pad + le * HOP - n), N / 2, N / 2);
  const pr = reflectPad(reflectPad(R, pad, pad + le * HOP - n), N / 2, N / 2);
  const out = new Float32Array(4 * BINS * le);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const norm = 1 / Math.sqrt(N);
  const plane = BINS * le;
  for (let t = 0; t < le; t++) {
    const off = (t + 2) * HOP; // frames 2..2+le of the le+4 centred frames
    for (let m = 0; m < N; m++) { re[m] = pl[off + m] * WIN[m]; im[m] = pr[off + m] * WIN[m]; }
    fft(re, im, -1);
    // Unpack two real FFTs from one complex FFT (z = l + i r).
    for (let k = 0; k < BINS; k++) {
      const nk = (N - k) & (N - 1);
      const zr = re[k], zi = im[k], cr = re[nk], ci = -im[nk];
      const lr = 0.5 * (zr + cr), li = 0.5 * (zi + ci);
      const rr = 0.5 * (zi - ci), ri = -0.5 * (zr - cr);
      const idx = k * le + t;
      out[idx] = lr * norm;
      out[plane + idx] = li * norm;
      out[2 * plane + idx] = rr * norm;
      out[3 * plane + idx] = ri * norm;
    }
  }
  return out;
}

/**
 * Inverse of `spec` for one source: z = Float32Array [4, BINS, frames] CAC → [L, R] of `length` samples.
 * Mirrors HTDemucs._ispec: pad a zero Nyquist bin and 2 empty frames on each side, istft(normalized, center).
 */
export function ispec(z, length, frames = FRAMES) {
  const T = frames + 4;
  const bufLen = N + HOP * (T - 1);
  const yl = new Float64Array(bufLen);
  const yr = new Float64Array(bufLen);
  const env = new Float64Array(bufLen);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const plane = BINS * frames;
  const scale = Math.sqrt(N) / N; // undo normalized=True, and the 1/N of the inverse DFT
  for (let t = 0; t < T; t++) {
    const off = t * HOP;
    for (let m = 0; m < N; m++) env[off + m] += WIN[m] * WIN[m];
    const ft = t - 2;
    if (ft < 0 || ft >= frames) continue; // empty padding frames contribute nothing but window energy
    // Build A + iB where A, B are the Hermitian spectra of L and R → ifft gives l + i r.
    re.fill(0); im.fill(0);
    for (let k = 0; k < BINS; k++) {
      const idx = k * frames + ft;
      const ar = z[idx], ai = z[plane + idx], br = z[2 * plane + idx], bi = z[3 * plane + idx];
      // X[k] = A[k] + i B[k]
      re[k] += ar - bi; im[k] += ai + br;
      if (k > 0) {
        // X[N-k] = conj(A[k]) + i conj(B[k])
        const nk = N - k;
        re[nk] += ar + bi; im[nk] += -ai + br;
      }
    }
    fft(re, im, +1);
    for (let m = 0; m < N; m++) {
      const w = WIN[m] * scale;
      yl[off + m] += re[m] * w;
      yr[off + m] += im[m] * w;
    }
  }
  const pad = (HOP / 2) * 3;
  const start = N / 2 + pad;
  const L = new Float32Array(length);
  const R = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const j = start + i;
    const e = env[j] > 1e-11 ? env[j] : 1;
    L[i] = yl[j] / e;
    R[i] = yr[j] / e;
  }
  return [L, R];
}

/* ------------------------------------------------------------------ */
/* apply_model: segmenting + weighted overlap-add                      */
/* ------------------------------------------------------------------ */

/** Triangular transition weights (demucs apply_model, transition_power=1). */
function triangle(len) {
  const w = new Float32Array(len);
  const half = Math.floor(len / 2);
  for (let i = 0; i < half; i++) w[i] = i + 1;
  for (let i = half, v = len - half; i < len; i++, v--) w[i] = v;
  let mx = 0;
  for (let i = 0; i < len; i++) if (w[i] > mx) mx = w[i];
  for (let i = 0; i < len; i++) w[i] /= mx;
  return w;
}

/** Plan the segments for a track of `total` samples (overlap 0.25 like demucs). */
export function planSegments(total, overlap = 0.25) {
  const stride = Math.floor((1 - overlap) * SEG);
  const offs = [];
  for (let o = 0; o < total; o += stride) offs.push(o);
  return offs;
}

/**
 * Separate a stereo track.
 * run(mix: Float32Array[2*SEG], mag: Float32Array[4*BINS*FRAMES]) → Promise<{ freq: Float32Array[4*4*BINS*FRAMES], time: Float32Array[4*2*SEG] }>
 * onProgress(done, total), shouldStop() → bool.
 * Returns { drums:[L,R], bass:[L,R], other:[L,R], vocals:[L,R] }.
 */
export async function separate(L, R, run, { onProgress, shouldStop } = {}) {
  const total = L.length;
  // Global normalisation (demucs.separate): ref = mono mix.
  let mean = 0;
  for (let i = 0; i < total; i++) mean += (L[i] + R[i]) * 0.5;
  mean /= total || 1;
  let v = 0;
  for (let i = 0; i < total; i++) { const d = (L[i] + R[i]) * 0.5 - mean; v += d * d; }
  const std = Math.sqrt(v / Math.max(1, total - 1)) || 1;
  const nl = new Float32Array(total), nr = new Float32Array(total);
  for (let i = 0; i < total; i++) { nl[i] = (L[i] - mean) / std; nr[i] = (R[i] - mean) / std; }

  const out = SOURCES.map(() => [new Float32Array(total), new Float32Array(total)]);
  const sumW = new Float32Array(total);
  const weight = triangle(SEG);
  const offs = planSegments(total);
  const mixBuf = new Float32Array(2 * SEG);
  for (let si = 0; si < offs.length; si++) {
    if (shouldStop && shouldStop()) throw new Error('cancelled');
    const offset = offs[si];
    const chunkLen = Math.min(SEG, total - offset);
    // TensorChunk.padded(SEG): centred, zero-padded window around the chunk.
    const delta = SEG - chunkLen;
    const start = offset - Math.floor(delta / 2);
    mixBuf.fill(0);
    for (let i = 0; i < SEG; i++) {
      const src = start + i;
      if (src >= 0 && src < total) { mixBuf[i] = nl[src]; mixBuf[SEG + i] = nr[src]; }
    }
    const segL = mixBuf.subarray(0, SEG), segR = mixBuf.subarray(SEG);
    const mag = spec(segL, segR);
    const { freq, time } = await run(mixBuf, mag);
    const trim = Math.floor((SEG - chunkLen) / 2); // center_trim
    const fPlane = 4 * BINS * FRAMES;
    for (let s = 0; s < SOURCES.length; s++) {
      const [fl, fr] = ispec(freq.subarray(s * fPlane, (s + 1) * fPlane), SEG);
      const tl = time.subarray((s * 2) * SEG, (s * 2 + 1) * SEG);
      const tr = time.subarray((s * 2 + 1) * SEG, (s * 2 + 2) * SEG);
      const [ol, or] = out[s];
      for (let i = 0; i < chunkLen; i++) {
        const j = trim + i;
        const w = weight[i];
        ol[offset + i] += w * (fl[j] + tl[j]);
        or[offset + i] += w * (fr[j] + tr[j]);
      }
    }
    for (let i = 0; i < chunkLen; i++) sumW[offset + i] += weight[i];
    onProgress && onProgress(si + 1, offs.length);
  }
  const res = {};
  SOURCES.forEach((name, s) => {
    const [ol, or] = out[s];
    for (let i = 0; i < total; i++) {
      const w = sumW[i] || 1;
      ol[i] = (ol[i] / w) * std + mean;
      or[i] = (or[i] / w) * std + mean;
    }
    res[name] = [ol, or];
  });
  return res;
}
