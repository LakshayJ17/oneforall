// Image processing for Scan to PDF: perspective warp (homography), edge detection, document filters.

/** Solve A x = b (n×n) with Gaussian elimination and partial pivoting. */
function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('Corners are degenerate.');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Homography mapping 4 src points → 4 dst points. Returns 3×3 as flat [a,b,c,d,e,f,g,h,1]. */
export function homography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  return [...solve(A, b), 1];
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Real width/height ratio of the rectangle photographed as quad [tl,tr,br,bl], assuming a pinhole
 * camera whose principal point is the image center (Zhang & He, "Whiteboard scanning", 2003).
 * Returns null when the estimate is unreliable (nearly affine view or degenerate geometry).
 */
export function aspectRatio(q, imgW, imgH) {
  const u0 = imgW / 2; const v0 = imgH / 2;
  const m1 = [q[0][0], q[0][1], 1]; const m2 = [q[1][0], q[1][1], 1];
  const m3 = [q[3][0], q[3][1], 1]; const m4 = [q[2][0], q[2][1], 1];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3);
  const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
  if (!Number.isFinite(k2) || !Number.isFinite(k3)) return null;
  const n2 = m2.map((v, i) => k2 * v - m1[i]);
  const n3 = m3.map((v, i) => k3 * v - m1[i]);
  const affine = () => Math.sqrt((n2[0] ** 2 + n2[1] ** 2) / (n3[0] ** 2 + n3[1] ** 2));
  if (Math.abs(n2[2] * n3[2]) < 1e-9) return affine();
  const f2 = -((n2[0] * n3[0] - (n2[0] * n3[2] + n2[2] * n3[0]) * u0 + n2[2] * n3[2] * u0 * u0)
    + (n2[1] * n3[1] - (n2[1] * n3[2] + n2[2] * n3[1]) * v0 + n2[2] * n3[2] * v0 * v0)) / (n2[2] * n3[2]);
  if (!(f2 > 0)) return affine();
  const f = Math.sqrt(f2);
  // Plausible focal lengths: field of view between ~15° and ~120° across the long side.
  const long = Math.max(imgW, imgH);
  if (f < long * 0.25 || f > long * 4) return affine();
  // (A^-T A^-1) applied to n, then n^T (that) n.
  const quadForm = (n) => {
    const x = (n[0] - u0 * n[2]) / f; const y = (n[1] - v0 * n[2]) / f;
    return x * x + y * y + n[2] * n[2];
  };
  const r = Math.sqrt(quadForm(n2) / quadForm(n3));
  return Number.isFinite(r) && r > 0.05 && r < 20 ? r : affine();
}

/**
 * Output size for a quad [tl,tr,br,bl], capped so the long side ≤ maxDim. With the source image
 * size, the page's true proportions are recovered from the perspective; otherwise edge lengths are used.
 */
export function quadSize(q, maxDim, imgW, imgH) {
  let w = Math.max(dist(q[0], q[1]), dist(q[3], q[2]));
  let h = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
  const r = imgW ? aspectRatio(q, imgW, imgH) : null;
  if (r) {
    // Keep the area roughly equal to the measured one, with the estimated proportions.
    const area = w * h;
    w = Math.sqrt(area * r);
    h = w / r;
  }
  const k = Math.min(1, maxDim / Math.max(w, h));
  w = Math.max(1, Math.round(w * k));
  h = Math.max(1, Math.round(h * k));
  return { w, h };
}

/**
 * Warp the quad q (in source canvas pixels; tl,tr,br,bl) to an upright rectangle.
 * Returns a canvas of size from quadSize(q, maxDim).
 */
export function warp(srcCanvas, q, maxDim = 2400) {
  const { w, h } = quadSize(q, maxDim, srcCanvas.width, srcCanvas.height);
  // Map destination → source (inverse mapping) so every output pixel is sampled once.
  const H = homography([[0, 0], [w, 0], [w, h], [0, h]], q);
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const src = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const [a, b, c, dd, e, f, g, hh] = H;
  for (let y = 0; y < h; y++) {
    const yy = y + 0.5;
    for (let x = 0; x < w; x++) {
      const xx = x + 0.5;
      const den = g * xx + hh * yy + 1;
      let sx = (a * xx + b * yy + c) / den - 0.5;
      let sy = (dd * xx + e * yy + f) / den - 0.5;
      if (sx < 0) sx = 0; else if (sx > sw - 1) sx = sw - 1;
      if (sy < 0) sy = 0; else if (sy > sh - 1) sy = sh - 1;
      const x0 = sx | 0; const y0 = sy | 0;
      const x1 = x0 + 1 < sw ? x0 + 1 : x0;
      const y1 = y0 + 1 < sh ? y0 + 1 : y0;
      const fx = sx - x0; const fy = sy - y0;
      const i00 = (y0 * sw + x0) * 4; const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4; const i11 = (y1 * sw + x1) * 4;
      const o = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) {
        const top = src[i00 + k] + (src[i10 + k] - src[i00 + k]) * fx;
        const bot = src[i01 + k] + (src[i11 + k] - src[i01 + k]) * fx;
        d[o + k] = top + (bot - top) * fy;
      }
      d[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Rotate a canvas by 0/90/180/270 degrees clockwise. */
export function rotateCanvas(c, deg) {
  const r = ((deg % 360) + 360) % 360;
  if (!r) return c;
  const o = document.createElement('canvas');
  o.width = r % 180 ? c.height : c.width;
  o.height = r % 180 ? c.width : c.height;
  const g = o.getContext('2d');
  g.translate(o.width / 2, o.height / 2);
  g.rotate((r * Math.PI) / 180);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

/** Apply a document filter in place: 'original' | 'enhance' | 'gray' | 'bw'. */
export function applyFilter(c, filter) {
  if (filter === 'original') return c;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const { width: W, height: H } = c;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const n = W * H;
  const lum = new Float32Array(n);
  for (let i = 0, p = 0; p < n; i += 4, p++) lum[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  if (filter === 'gray' || filter === 'enhance') {
    // Contrast stretch between the 1st and 99th luminance percentiles.
    const hist = new Uint32Array(256);
    for (let p = 0; p < n; p++) hist[lum[p] | 0]++;
    let lo = 0; let hi = 255; let acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
    if (hi - lo < 10) { lo = 0; hi = 255; }
    const k = 255 / (hi - lo);
    for (let i = 0, p = 0; p < n; i += 4, p++) {
      if (filter === 'gray') {
        const v = Math.max(0, Math.min(255, (lum[p] - lo) * k));
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        for (let ch = 0; ch < 3; ch++) {
          // Stretch contrast, then a gentle saturation boost around the stretched luminance.
          const L = (lum[p] - lo) * k;
          const v = L + ((d[i + ch] - lo) * k - L) * 1.15;
          d[i + ch] = Math.max(0, Math.min(255, v));
        }
      }
    }
  } else if (filter === 'bw') {
    // Adaptive threshold (mean of a local window via an integral image).
    const S = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      let row = 0;
      for (let x = 0; x < W; x++) { row += lum[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
    }
    const r = Math.max(8, Math.round(Math.max(W, H) / 40));
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - r); const y1 = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r); const x1 = Math.min(W, x + r + 1);
        const sum = S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
        const mean = sum / ((x1 - x0) * (y1 - y0));
        const L = lum[y * W + x];
        const v = L < mean * 0.86 - 2 || L < 80 ? 0 : 255; // local contrast, plus solid dark areas
        const i = (y * W + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Find the document's corners: the largest bright region (paper) on a darker background.
 * Returns [tl,tr,br,bl] in source pixels, or null if nothing convincing is found.
 */
export function detectCorners(srcCanvas) {
  const scale = Math.min(1, 640 / Math.max(srcCanvas.width, srcCanvas.height));
  const w = Math.max(8, Math.round(srcCanvas.width * scale));
  const h = Math.max(8, Math.round(srcCanvas.height * scale));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = 'blur(2px)';
  g.drawImage(srcCanvas, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const n = w * h;
  const lum = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0, p = 0; p < n; i += 4, p++) { lum[p] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0; hist[lum[p]]++; }
  // Otsu threshold.
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let sumB = 0; let wB = 0; let best = 0; let thr = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sumB += v * hist[v];
    const mB = sumB / wB; const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = v; }
  }
  // Largest connected bright component (4-connectivity).
  const label = new Int32Array(n).fill(-1);
  let bestSize = 0; let bestId = -1;
  const stack = new Int32Array(n);
  let id = 0;
  for (let p = 0; p < n; p++) {
    if (lum[p] <= thr || label[p] !== -1) continue;
    let top = 0; stack[top++] = p; label[p] = id; let size = 0;
    while (top) {
      const q = stack[--top]; size++;
      const x = q % w; const y = (q / w) | 0;
      if (x > 0 && label[q - 1] === -1 && lum[q - 1] > thr) { label[q - 1] = id; stack[top++] = q - 1; }
      if (x < w - 1 && label[q + 1] === -1 && lum[q + 1] > thr) { label[q + 1] = id; stack[top++] = q + 1; }
      if (y > 0 && label[q - w] === -1 && lum[q - w] > thr) { label[q - w] = id; stack[top++] = q - w; }
      if (y < h - 1 && label[q + w] === -1 && lum[q + w] > thr) { label[q + w] = id; stack[top++] = q + w; }
    }
    if (size > bestSize) { bestSize = size; bestId = id; }
    id++;
  }
  if (bestId < 0 || bestSize < n * 0.15 || bestSize > n * 0.97) return null;
  let tl = null; let tr = null; let br = null; let bl = null;
  let sTL = Infinity; let sTR = -Infinity; let sBR = -Infinity; let sBL = -Infinity;
  for (let p = 0; p < n; p++) {
    if (label[p] !== bestId) continue;
    const x = p % w; const y = (p / w) | 0;
    if (x + y < sTL) { sTL = x + y; tl = [x, y]; }
    if (x - y > sTR) { sTR = x - y; tr = [x, y]; }
    if (x + y > sBR) { sBR = x + y; br = [x, y]; }
    if (y - x > sBL) { sBL = y - x; bl = [x, y]; }
  }
  const rough = [tl, tr, br, bl].map(([x, y]) => [x + 0.5, y + 0.5]);
  const q = refineCorners(rough, label, bestId, w, h) || rough;
  // Pull corners in by ~1.5 px (detection resolution) so no background sliver shows at the edges.
  const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4; const cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
  const k = 1 / scale;
  return q.map(([x, y]) => {
    const d = Math.hypot(cx - x, cy - y) || 1;
    const t = Math.min(0.2, 2 / d);
    return [Math.max(0, Math.min(srcCanvas.width, (x + (cx - x) * t) * k)), Math.max(0, Math.min(srcCanvas.height, (y + (cy - y) * t) * k))];
  });
}

/**
 * Fit a straight line to each side of the region's boundary (ignoring the rounded/blurred ends)
 * and intersect neighbours, which recovers the true corners better than the extreme pixels.
 */
function refineCorners(rough, label, id, w, h) {
  const sides = [[], [], [], []];
  const segDist = (px, py, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy || 1;
    const t = ((px - a[0]) * dx + (py - a[1]) * dy) / L2;
    const cx = a[0] + t * dx; const cy = a[1] + t * dy;
    return { d: Math.hypot(px - cx, py - cy), t };
  };
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === id;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y) || (inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1))) continue;
      let best = -1; let bd = Infinity;
      for (let s = 0; s < 4; s++) {
        const r = segDist(x + 0.5, y + 0.5, rough[s], rough[(s + 1) % 4]);
        if (r.t < 0.12 || r.t > 0.88) continue;
        if (r.d < bd) { bd = r.d; best = s; }
      }
      if (best >= 0 && bd < 6) sides[best].push([x + 0.5, y + 0.5]);
    }
  }
  const lines = [];
  for (const pts of sides) {
    if (pts.length < 8) return null;
    let mx = 0; let my = 0;
    for (const [x, y] of pts) { mx += x; my += y; }
    mx /= pts.length; my /= pts.length;
    let sxx = 0; let syy = 0; let sxy = 0;
    for (const [x, y] of pts) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy); // principal direction
    lines.push({ p: [mx, my], d: [Math.cos(ang), Math.sin(ang)] });
  }
  const out = [];
  for (let c = 0; c < 4; c++) {
    const A = lines[(c + 3) % 4]; const B = lines[c]; // corner c sits between side c-1 and side c
    const den = A.d[0] * B.d[1] - A.d[1] * B.d[0];
    if (Math.abs(den) < 1e-6) return null;
    const t = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den;
    const pt = [A.p[0] + t * A.d[0], A.p[1] + t * A.d[1]];
    // Reject wild intersections (curled pages, background clutter).
    if (Math.hypot(pt[0] - rough[c][0], pt[1] - rough[c][1]) > Math.max(w, h) * 0.06) return null;
    out.push([Math.max(0, Math.min(w, pt[0])), Math.max(0, Math.min(h, pt[1]))]);
  }
  return out;
}

export const fullQuad = (c) => [[0, 0], [c.width, 0], [c.width, c.height], [0, c.height]];
