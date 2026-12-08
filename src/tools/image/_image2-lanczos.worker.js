// Lanczos-3 image resampler + unsharp mask, run off the main thread.
// Message in:  { id, data: ArrayBuffer (RGBA8), w, h, dw, dh, sharpen (0..200), radius }
// Message out: { id, progress } ... then { id, data, w, h } or { id, error }

const LOBES = 3;
function sinc(x) { if (x === 0) return 1; x *= Math.PI; return Math.sin(x) / x; }
function kernel(x) { return x > -LOBES && x < LOBES ? sinc(x) * sinc(x / LOBES) : 0; }

/** Precompute contributions for resampling n → m samples. */
function contributions(n, m) {
  const scale = m / n;
  const fscale = Math.max(1, 1 / scale); // widen the filter when downscaling
  const support = LOBES * fscale;
  const starts = new Int32Array(m);
  const counts = new Int32Array(m);
  const maxTaps = Math.ceil(support * 2) + 2;
  const weights = new Float32Array(m * maxTaps);
  for (let i = 0; i < m; i++) {
    const center = (i + 0.5) / scale - 0.5;
    const left = Math.max(0, Math.floor(center - support) + 1);
    const right = Math.min(n - 1, Math.ceil(center + support) - 1);
    let sum = 0, c = 0;
    for (let j = left; j <= right && c < maxTaps; j++, c++) {
      const wgt = kernel((j - center) / fscale);
      weights[i * maxTaps + c] = wgt;
      sum += wgt;
    }
    if (sum) for (let k = 0; k < c; k++) weights[i * maxTaps + k] /= sum;
    starts[i] = left; counts[i] = c;
  }
  return { starts, counts, weights, maxTaps };
}

/** Resample premultiplied float RGBA (w×h) → (dw×dh). */
function resample(src, w, h, dw, dh, report) {
  const hc = contributions(w, dw);
  const tmp = new Float32Array(dw * h * 4);
  for (let y = 0; y < h; y++) {
    const row = y * w * 4, orow = y * dw * 4;
    for (let x = 0; x < dw; x++) {
      const s = hc.starts[x], c = hc.counts[x], wo = x * hc.maxTaps;
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < c; k++) {
        const wt = hc.weights[wo + k], p = row + (s + k) * 4;
        r += src[p] * wt; g += src[p + 1] * wt; b += src[p + 2] * wt; a += src[p + 3] * wt;
      }
      const o = orow + x * 4;
      tmp[o] = r; tmp[o + 1] = g; tmp[o + 2] = b; tmp[o + 3] = a;
    }
    if ((y & 63) === 0) report(0.5 * (y / h));
  }
  const vc = contributions(h, dh);
  const out = new Float32Array(dw * dh * 4);
  const rowStride = dw * 4;
  for (let y = 0; y < dh; y++) {
    const s = vc.starts[y], c = vc.counts[y], wo = y * vc.maxTaps, orow = y * rowStride;
    for (let k = 0; k < c; k++) {
      const wt = vc.weights[wo + k], irow = (s + k) * rowStride;
      for (let i = 0; i < rowStride; i++) out[orow + i] += tmp[irow + i] * wt;
    }
    if ((y & 63) === 0) report(0.5 + 0.5 * (y / dh));
  }
  return out;
}

/** In-place 3-pass box blur of one channel plane (approx. Gaussian with sigma≈radius). */
function blurPlane(p, w, h, r) {
  const tmp = new Float32Array(p.length);
  const div = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const o = y * w;
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += p[o + Math.min(w - 1, Math.max(0, i))];
      for (let x = 0; x < w; x++) {
        tmp[o + x] = acc / div;
        acc += p[o + Math.min(w - 1, x + r + 1)] - p[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let i = -r; i <= r; i++) acc += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
      for (let y = 0; y < h; y++) {
        p[y * w + x] = acc / div;
        acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
  }
}

self.onmessage = (e) => {
  const { id, data, w, h, dw, dh, sharpen = 0, radius = 1 } = e.data;
  try {
    const u8 = new Uint8ClampedArray(data);
    // Premultiply alpha to avoid dark halos around transparent edges.
    let cur = new Float32Array(w * h * 4);
    for (let i = 0; i < u8.length; i += 4) {
      const a = u8[i + 3] / 255;
      cur[i] = u8[i] * a; cur[i + 1] = u8[i + 1] * a; cur[i + 2] = u8[i + 2] * a; cur[i + 3] = u8[i + 3];
    }
    // Multi-step: never more than 2× per step (each step is a clean Lanczos-3 pass).
    let cw = w, ch = h;
    const steps = [];
    while (cw * 2 < dw || ch * 2 < dh) { cw = Math.min(dw, cw * 2); ch = Math.min(dh, ch * 2); steps.push([cw, ch]); }
    steps.push([dw, dh]);
    let pw = w, ph = h;
    steps.forEach(([sw, sh], si) => {
      if (sw === pw && sh === ph) return;
      cur = resample(cur, pw, ph, sw, sh, (f) => self.postMessage({ id, progress: (si + f) / (steps.length + (sharpen ? 0.5 : 0)) }));
      pw = sw; ph = sh;
    });
    const n = dw * dh;
    const out = new Uint8ClampedArray(n * 4);
    // Un-premultiply.
    for (let i = 0; i < out.length; i += 4) {
      const a = cur[i + 3];
      out[i + 3] = a;
      if (a > 0.5) { const k = 255 / a; out[i] = cur[i] * k; out[i + 1] = cur[i + 1] * k; out[i + 2] = cur[i + 2] * k; }
    }
    cur = null;
    if (sharpen > 0) {
      self.postMessage({ id, progress: steps.length / (steps.length + 0.5) });
      const amount = sharpen / 100;
      const r = Math.max(1, Math.round(radius));
      const plane = new Float32Array(n);
      for (let ch2 = 0; ch2 < 3; ch2++) {
        for (let i = 0; i < n; i++) plane[i] = out[i * 4 + ch2];
        blurPlane(plane, dw, dh, r);
        for (let i = 0; i < n; i++) {
          const o = out[i * 4 + ch2];
          out[i * 4 + ch2] = o + amount * (o - plane[i]);
        }
      }
    }
    self.postMessage({ id, data: out.buffer, w: dw, h: dh }, [out.buffer]);
  } catch (err) {
    self.postMessage({ id, error: (err && err.message) || String(err) });
  }
};
