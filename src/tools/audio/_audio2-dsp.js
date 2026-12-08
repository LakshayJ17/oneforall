// DSP helpers: FFT, STFT center-channel separation, BPM estimation.

/** In-place iterative radix-2 complex FFT. re/im: Float64Array of length n (power of 2). inverse → scaled by 1/n. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (2 * Math.PI / len) * (inverse ? 1 : -1);
    const wr = Math.cos(ang), wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/**
 * Spectral center-channel processing of a stereo signal.
 * mode 'remove' → subtract the center (karaoke); 'isolate' → keep only the center.
 * opts: { width 0..1 (how different L/R may be and still count as center), lowCut, highCut (Hz), sampleRate, onProgress, signal }
 * Returns [outL, outR] Float32Arrays.
 */
export async function centerSeparate(L, R, { mode = 'remove', width = 0.3, lowCut = 120, highCut = 16000, sampleRate = 44100, onProgress, yieldEvery = 64 } = {}) {
  const N = 4096;
  const hop = N / 4;
  const len = L.length;
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  // Hann analysis + Hann synthesis at 75% overlap sums to 1.5.
  const norm = 1 / 1.5;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const kLo = Math.max(1, Math.floor((lowCut / sampleRate) * N));
  const kHi = Math.min(N / 2, Math.ceil((highCut / sampleRate) * N));
  const w = Math.max(0.02, width);
  const frames = Math.ceil((len + N) / hop);
  const Lr = new Float64Array(N / 2 + 1), Li = new Float64Array(N / 2 + 1), Rr = new Float64Array(N / 2 + 1), Ri = new Float64Array(N / 2 + 1);
  for (let f = 0; f < frames; f++) {
    const start = f * hop - N;
    for (let i = 0; i < N; i++) {
      const idx = start + i;
      const inside = idx >= 0 && idx < len;
      re[i] = inside ? L[idx] * win[i] : 0;
      im[i] = inside ? R[idx] * win[i] : 0;
    }
    fft(re, im);
    // Separate the two real spectra packed in one complex FFT.
    for (let k = 0; k <= N / 2; k++) {
      const nk = (N - k) % N;
      Lr[k] = 0.5 * (re[k] + re[nk]); Li[k] = 0.5 * (im[k] - im[nk]);
      Rr[k] = 0.5 * (im[k] + im[nk]); Ri[k] = -0.5 * (re[k] - re[nk]);
    }
    for (let k = 0; k <= N / 2; k++) {
      let lr = Lr[k], li = Li[k], rr = Rr[k], ri = Ri[k];
      let cr = 0, ci = 0;
      if (k >= kLo && k <= kHi) {
        const dr = lr - rr, di = li - ri;
        const diff = Math.hypot(dr, di);
        const sum = Math.hypot(lr, li) + Math.hypot(rr, ri) + 1e-12;
        const d = diff / sum; // 0 = identical (center), 1 = opposite / one-sided
        let m = 1 - d / w;
        m = m <= 0 ? 0 : m * m * (3 - 2 * m); // smoothstep
        cr = m * 0.5 * (lr + rr);
        ci = m * 0.5 * (li + ri);
      }
      if (mode === 'isolate') { lr = cr; li = ci; rr = cr; ri = ci; } else { lr -= cr; li -= ci; rr -= cr; ri -= ci; }
      Lr[k] = lr; Li[k] = li; Rr[k] = rr; Ri[k] = ri;
    }
    // Repack Z = L + iR (Hermitian-symmetric parts) and inverse FFT.
    for (let k = 0; k <= N / 2; k++) {
      re[k] = Lr[k] - Ri[k]; im[k] = Li[k] + Rr[k];
      if (k > 0 && k < N / 2) {
        const nk = N - k;
        // conj(L_k) + i·conj(R_k)
        re[nk] = Lr[k] + Ri[k]; im[nk] = -Li[k] + Rr[k];
      }
    }
    fft(re, im, true);
    for (let i = 0; i < N; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= len) continue;
      outL[idx] += re[i] * win[i] * norm;
      outR[idx] += im[i] * win[i] * norm;
    }
    if (f % yieldEvery === 0) {
      onProgress && onProgress(f / frames);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  onProgress && onProgress(1);
  return [outL, outR];
}

/** How similar two channels are: returns { identical, correlation } */
export function channelSimilarity(L, R) {
  let maxDiff = 0, peak = 0, sLR = 0, sLL = 0, sRR = 0;
  const step = Math.max(1, Math.floor(L.length / 2_000_000));
  for (let i = 0; i < L.length; i += step) {
    const a = L[i], b = R[i];
    const d = Math.abs(a - b);
    if (d > maxDiff) maxDiff = d;
    const p = Math.max(Math.abs(a), Math.abs(b));
    if (p > peak) peak = p;
    sLR += a * b; sLL += a * a; sRR += b * b;
  }
  return { identical: peak === 0 || maxDiff / peak < 1e-3, correlation: sLR / Math.sqrt(sLL * sRR + 1e-20) };
}

/* ------------------------------------------------------------------ */
/* Tempo                                                               */
/* ------------------------------------------------------------------ */

/**
 * Estimate tempo from a mono signal.
 * Returns { bpm, candidates: [{bpm, score}], confidence 0..1 }.
 */
export function estimateBpm(x, sampleRate, { min = 60, max = 200 } = {}) {
  // Onset strength: positive change of log energy in short frames (~5 ms hop).
  const hop = Math.max(1, Math.round(sampleRate / 200));
  const frame = hop * 4;
  const fps = sampleRate / hop;
  const nF = Math.floor((x.length - frame) / hop);
  if (nF < fps * 4) throw new Error('The audio is too short to detect a tempo (at least 5 seconds are needed).');
  const energy = new Float64Array(nF);
  for (let f = 0; f < nF; f++) {
    let e = 0;
    const o = f * hop;
    for (let i = 0; i < frame; i++) { const v = x[o + i]; e += v * v; }
    energy[f] = Math.log(1e-10 + e / frame);
  }
  const onset = new Float64Array(nF);
  for (let f = 1; f < nF; f++) { const d = energy[f] - energy[f - 1]; onset[f] = d > 0 ? d : 0; }
  // Remove local mean (adaptive threshold) to emphasise peaks.
  const W = Math.round(fps * 0.1);
  const pre = new Float64Array(nF + 1);
  for (let f = 0; f < nF; f++) pre[f + 1] = pre[f] + onset[f];
  const env = new Float64Array(nF);
  for (let f = 0; f < nF; f++) {
    const a = Math.max(0, f - W), b = Math.min(nF, f + W + 1);
    const v = onset[f] - (pre[b] - pre[a]) / (b - a);
    env[f] = v > 0 ? v : 0;
  }
  // Autocorrelation over the lag range we need (up to 4× the slowest beat).
  const maxLag = Math.min(nF - 1, Math.ceil((60 / min) * fps * 4) + 2);
  const acf = new Float64Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let f = lag; f < nF; f++) s += env[f] * env[f - lag];
    acf[lag] = s / (nF - lag);
  }
  const at = (lag) => {
    const i = Math.floor(lag);
    if (i + 1 > maxLag) return 0;
    const t = lag - i;
    return acf[i] * (1 - t) + acf[i + 1] * t;
  };
  // Score candidate tempos by summing the ACF at multiples of the beat period.
  const scores = [];
  for (let bpm = min; bpm <= max + 1e-9; bpm += 0.05) {
    const period = (60 / bpm) * fps;
    let s = 0, wsum = 0;
    for (let k = 1; k <= 4; k++) {
      const lag = period * k;
      if (lag > maxLag) break;
      // Take the best value in a ±1 frame neighbourhood (beats aren't perfectly on the grid).
      const v = Math.max(at(lag - 0.5), at(lag), at(lag + 0.5));
      s += v / k; wsum += 1 / k;
    }
    // Mild prior towards common tempos (log-gaussian around 120 BPM) to settle octave ambiguity.
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 1.0, 2));
    scores.push({ bpm, raw: wsum ? s / wsum : 0, score: (wsum ? s / wsum : 0) * (0.6 + 0.4 * prior) });
  }
  // Local maxima.
  const peaks = [];
  for (let i = 1; i < scores.length - 1; i++) {
    if (scores[i].score >= scores[i - 1].score && scores[i].score > scores[i + 1].score) peaks.push(scores[i]);
  }
  peaks.sort((a, b) => b.score - a.score);
  if (!peaks.length || peaks[0].score <= 0) throw new Error('No steady beat was found in this audio.');
  // Refine the best peak with parabolic interpolation over the 0.05 BPM grid.
  const refine = (p) => {
    const i = scores.indexOf(p);
    if (i <= 0 || i >= scores.length - 1) return p.bpm;
    const a = scores[i - 1].score, b = p.score, c = scores[i + 1].score;
    const den = a - 2 * b + c;
    return den === 0 ? p.bpm : p.bpm + (0.5 * (a - c) / den) * 0.05;
  };
  // Octave check: if the double tempo explains the onsets about as well (onsets also fall halfway
  // between the detected beats), the music is really at the faster tempo.
  const bestNear = (bpm) => {
    let b = null;
    for (const p of peaks) if (Math.abs(p.bpm - bpm) < 1.5 && (!b || p.score > b.score)) b = p;
    return b;
  };
  let top = peaks[0];
  if (top.bpm * 2 <= max) {
    const dbl = bestNear(top.bpm * 2);
    if (dbl && dbl.raw >= 0.75 * top.raw) top = dbl;
  }
  const ordered = [top, ...peaks.filter((p) => p !== top)];
  const out = [];
  for (const p of ordered) {
    if (out.some((o) => Math.abs(o.bpm - p.bpm) < 2)) continue;
    out.push({ bpm: refine(p), score: p.score });
    if (out.length >= 5) break;
  }
  const total = out.reduce((s, c) => s + c.score, 0);
  const candidates = out.map((c) => ({ bpm: c.bpm, score: c.score / total }));
  // Confidence: how much the best peak stands out against the average score.
  const mean = scores.reduce((s, c) => s + c.score, 0) / scores.length;
  const confidence = Math.max(0, Math.min(1, (top.score - mean) / (top.score + 1e-12)));
  return { bpm: candidates[0].bpm, candidates, confidence };
}
