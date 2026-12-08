// CSS-filter-equivalent image adjustments with a pure-JS fallback (for browsers without ctx.filter, e.g. Safari).

export const DEFAULTS = { brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0, grayscale: 0, sepia: 0, invert: 0 };

/** CSS filter string. blurScale converts the full-resolution blur radius to the drawn scale. */
export function filterString(a, blurScale = 1) {
  const parts = [];
  if (a.brightness !== 100) parts.push(`brightness(${a.brightness}%)`);
  if (a.contrast !== 100) parts.push(`contrast(${a.contrast}%)`);
  if (a.saturate !== 100) parts.push(`saturate(${a.saturate}%)`);
  if (a.hue) parts.push(`hue-rotate(${a.hue}deg)`);
  if (a.grayscale) parts.push(`grayscale(${a.grayscale}%)`);
  if (a.sepia) parts.push(`sepia(${a.sepia}%)`);
  if (a.invert) parts.push(`invert(${a.invert}%)`);
  if (a.blur) parts.push(`blur(${(a.blur * blurScale).toFixed(2)}px)`);
  return parts.join(' ') || 'none';
}

let filterSupport = null;
/** Does ctx.filter actually work (not just exist)? */
export function supportsCtxFilter() {
  if (filterSupport != null) return filterSupport;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!('filter' in ctx)) return (filterSupport = false);
    const src = document.createElement('canvas');
    src.width = src.height = 1;
    const sctx = src.getContext('2d');
    sctx.fillStyle = '#ff0000'; sctx.fillRect(0, 0, 1, 1);
    ctx.filter = 'invert(100%)';
    ctx.drawImage(src, 0, 0);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    filterSupport = d[0] < 50 && d[1] > 200;
  } catch { filterSupport = false; }
  return filterSupport;
}

/**
 * Render `src` (drawable) into a w×h canvas with adjustments applied.
 * blurScale: multiply blur radius (for previews drawn smaller than full-res).
 */
export function renderAdjusted(src, w, h, a, blurScale = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: !supportsCtxFilter() });
  if (supportsCtxFilter()) {
    ctx.filter = filterString(a, blurScale);
    ctx.drawImage(src, 0, 0, w, h);
    ctx.filter = 'none';
    return c;
  }
  ctx.drawImage(src, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  applyPixels(img, a);
  if (a.blur) boxBlur(img, Math.max(0, a.blur * blurScale));
  ctx.putImageData(img, 0, 0);
  return c;
}

function matSaturate(s) {
  return [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s];
}
function matHue(deg) {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072];
}
function matGray(g) {
  const k = 1 - g;
  return [0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k,
    0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k,
    0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k];
}
function matSepia(sv) {
  const k = 1 - sv;
  return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k,
    0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k,
    0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k];
}

/** Apply color operations in the same order as filterString(), clamping after each like CSS does. */
export function applyPixels(img, a) {
  const ops = [];
  if (a.brightness !== 100) { const b = a.brightness / 100; ops.push((p) => { p[0] *= b; p[1] *= b; p[2] *= b; }); }
  if (a.contrast !== 100) { const k = a.contrast / 100, o = 127.5 * (1 - k); ops.push((p) => { p[0] = p[0] * k + o; p[1] = p[1] * k + o; p[2] = p[2] * k + o; }); }
  const mat = (m) => (p) => { const r = p[0], g = p[1], b = p[2]; p[0] = m[0] * r + m[1] * g + m[2] * b; p[1] = m[3] * r + m[4] * g + m[5] * b; p[2] = m[6] * r + m[7] * g + m[8] * b; };
  if (a.saturate !== 100) ops.push(mat(matSaturate(a.saturate / 100)));
  if (a.hue) ops.push(mat(matHue(a.hue)));
  if (a.grayscale) ops.push(mat(matGray(Math.min(1, a.grayscale / 100))));
  if (a.sepia) ops.push(mat(matSepia(Math.min(1, a.sepia / 100))));
  if (a.invert) { const i = Math.min(1, a.invert / 100); ops.push((p) => { p[0] = p[0] * (1 - 2 * i) + 255 * i; p[1] = p[1] * (1 - 2 * i) + 255 * i; p[2] = p[2] * (1 - 2 * i) + 255 * i; }); }
  if (!ops.length) return;
  const d = img.data;
  const p = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    p[0] = d[i]; p[1] = d[i + 1]; p[2] = d[i + 2];
    for (const op of ops) {
      op(p);
      p[0] = p[0] < 0 ? 0 : p[0] > 255 ? 255 : p[0];
      p[1] = p[1] < 0 ? 0 : p[1] > 255 ? 255 : p[1];
      p[2] = p[2] < 0 ? 0 : p[2] > 255 ? 255 : p[2];
    }
    d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2];
  }
}

/** Approximate Gaussian blur (sigma ≈ radius) with three box-blur passes. */
export function boxBlur(img, sigma) {
  if (sigma < 0.5) return;
  const { width: w, height: h, data } = img;
  // Box sizes for 3 passes approximating a Gaussian of this sigma.
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  const sizes = Array.from({ length: n }, (_, i) => (i < m ? wl : wl + 2));
  const tmp = new Float32Array(data.length);
  const buf = new Float32Array(data);
  for (const s of sizes) {
    const r = (s - 1) / 2;
    pass(buf, tmp, w, h, r, true);
    pass(tmp, buf, w, h, r, false);
  }
  for (let i = 0; i < data.length; i++) data[i] = buf[i];
}

function pass(src, dst, w, h, r, horizontal) {
  const len = horizontal ? w : h, lines = horizontal ? h : w;
  const step = horizontal ? 4 : w * 4;
  const scale = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w * 4 : l * 4;
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[base + Math.min(len - 1, Math.max(0, k)) * step + c];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + c] = acc * scale;
        const add = Math.min(len - 1, i + r + 1), rem = Math.max(0, i - r);
        acc += src[base + add * step + c] - src[base + rem * step + c];
      }
    }
  }
}

export const PRESETS = {
  None: { ...DEFAULTS },
  'B & W': { ...DEFAULTS, grayscale: 100, contrast: 115 },
  Vintage: { ...DEFAULTS, sepia: 45, contrast: 90, brightness: 105, saturate: 80 },
  Warm: { ...DEFAULTS, sepia: 20, saturate: 120, hue: -8 },
  Cool: { ...DEFAULTS, hue: 15, saturate: 90, brightness: 103 },
  Vivid: { ...DEFAULTS, saturate: 150, contrast: 115 },
  Fade: { ...DEFAULTS, contrast: 80, brightness: 110, saturate: 70 },
  Dramatic: { ...DEFAULTS, contrast: 140, brightness: 92, saturate: 85 },
  Invert: { ...DEFAULTS, invert: 100 },
};
