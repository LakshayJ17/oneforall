// On-device AI helpers: U²-Net-p background saliency (onnxruntime-web), MediaPipe person segmentation and face detection.
// All runtimes and models are served from our own origin (no CDN).
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import visionLoaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import visionWasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import { makeCanvas } from '../../ui.js';

// MediaPipe's wasm logs an informational "INFO: Created TensorFlow Lite XNNPACK delegate" line via console.error.
// Filter only that line so it isn't mistaken for an error.
if (!console.error.__i2quiet) {
  const orig = console.error;
  const quiet = function (...a) { if (typeof a[0] === 'string' && /^INFO: Created TensorFlow Lite XNNPACK delegate/.test(a[0])) return; return orig.apply(this, a); };
  quiet.__i2quiet = true;
  console.error = quiet;
}

const abs = (u) => new URL(u, document.baseURI).href;
const MODEL = (name) => abs(`${import.meta.env.BASE_URL}models/${name}`);

/* ---------------------------- U²-Net-p ---------------------------- */

let ortP = null;
let sessP = null;

async function getOrt() {
  if (!ortP) {
    ortP = import('onnxruntime-web/wasm').then((m) => {
      const ort = m.default && m.default.env ? m.default : m;
      ort.env.wasm.wasmPaths = { wasm: abs(ortWasmUrl) };
      ort.env.wasm.numThreads = 1; // no cross-origin isolation → single thread
      ort.env.wasm.proxy = false;
      return ort;
    }).catch((e) => { ortP = null; throw e; });
  }
  return ortP;
}

async function getU2Session(onStatus) {
  if (!sessP) {
    sessP = (async () => {
      onStatus && onStatus('Loading AI model (4.5 MB, first time only)...');
      const ort = await getOrt();
      const res = await fetch(MODEL('u2netp.onnx'));
      if (!res.ok) throw new Error(`Could not load the AI model (HTTP ${res.status}).`);
      const buf = new Uint8Array(await res.arrayBuffer());
      const session = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      return { ort, session };
    })().catch((e) => { sessP = null; throw new Error(`Could not start the AI model: ${e.message || e}`); });
  }
  return sessP;
}

/**
 * Saliency mask with U²-Net-p. Returns a 320×320 canvas whose alpha channel is the foreground probability.
 * Preprocessing mirrors rembg: resize to 320², divide by max, ImageNet mean/std.
 */
export async function u2netMask(srcCanvas, onStatus) {
  const { ort, session } = await getU2Session(onStatus);
  onStatus && onStatus('Detecting the subject...');
  const S = 320;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, S, S);
  ctx.drawImage(srcCanvas, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  let max = 1;
  for (let i = 0; i < d.length; i += 4) { if (d[i] > max) max = d[i]; if (d[i + 1] > max) max = d[i + 1]; if (d[i + 2] > max) max = d[i + 2]; }
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * S * S);
  for (let p = 0, i = 0; p < S * S; p++, i += 4) {
    for (let ch = 0; ch < 3; ch++) input[ch * S * S + p] = (d[i + ch] / max - mean[ch]) / std[ch];
  }
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, S, S]) };
  const out = await session.run(feeds);
  const pred = out[session.outputNames[0]].data;
  let mi = Infinity, ma = -Infinity;
  for (let i = 0; i < S * S; i++) { const v = pred[i]; if (v < mi) mi = v; if (v > ma) ma = v; }
  const range = ma - mi || 1;
  return floatToMaskCanvas(pred, S, S, (v) => (v - mi) / range);
}

/* ---------------------------- MediaPipe ---------------------------- */

let visionP = null;
function getVision() {
  if (!visionP) {
    visionP = import('@mediapipe/tasks-vision').then((m) => ({ m, fileset: { wasmLoaderPath: abs(visionLoaderUrl), wasmBinaryPath: abs(visionWasmUrl) } }))
      .catch((e) => { visionP = null; throw e; });
  }
  return visionP;
}

let segP = null;
/** Person mask (hair, skin, clothes, accessories) via MediaPipe selfie multiclass. Returns a mask canvas. */
export async function personMask(srcCanvas, onStatus) {
  if (!segP) {
    segP = (async () => {
      onStatus && onStatus('Loading people model (16 MB, first time only)...');
      const { m, fileset } = await getVision();
      return m.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL('selfie_multiclass_256x256.tflite'), delegate: 'CPU' },
        runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true,
      });
    })().catch((e) => { segP = null; throw new Error(`Could not start the people model: ${e.message || e}`); });
  }
  const seg = await segP;
  onStatus && onStatus('Finding people...');
  // Run on a moderately sized copy for speed; the mask is upscaled later.
  const s = Math.min(1, 1024 / Math.max(srcCanvas.width, srcCanvas.height));
  const small = makeCanvas(srcCanvas.width * s, srcCanvas.height * s);
  small.getContext('2d').drawImage(srcCanvas, 0, 0, small.width, small.height);
  let result = null;
  seg.segment(small, (r) => {
    const bg = r.confidenceMasks && r.confidenceMasks[0];
    if (bg) result = { w: bg.width, h: bg.height, data: bg.getAsFloat32Array().slice() };
  });
  if (!result) throw new Error('The people model returned no mask.');
  return floatToMaskCanvas(result.data, result.w, result.h, (v) => 1 - v);
}

const faceDetectors = {};
/** Create (once) a MediaPipe face detector. range: 'short' | 'full'. */
async function getFaceDetector(range, minConf) {
  const key = range;
  if (!faceDetectors[key]) {
    faceDetectors[key] = (async () => {
      const { m, fileset } = await getVision();
      return m.FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL(range === 'full' ? 'blaze_face_full_range.tflite' : 'blaze_face_short_range.tflite'), delegate: 'CPU' },
        runningMode: 'IMAGE', minDetectionConfidence: 0.3, minSuppressionThreshold: 0.3,
      });
    })().catch((e) => { faceDetectors[key] = null; throw e; });
  }
  const det = await faceDetectors[key];
  await det.setOptions({ minDetectionConfidence: minConf });
  return det;
}

/**
 * Detect faces in a canvas. Runs on the whole image and on overlapping tiles (finds small faces in group photos),
 * then merges with non-maximum suppression. Returns [{x,y,w,h,score}] in canvas pixels.
 */
export async function detectFaces(canvas, { minConfidence = 0.5, onStatus } = {}) {
  onStatus && onStatus('Loading face detector...');
  const found = [];
  const run = async (det, x0, y0, w, h, minScore = 0) => {
    const tile = makeCanvas(w, h);
    tile.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
    const r = det.detect(tile);
    for (const d of r.detections || []) {
      const b = d.boundingBox;
      if (!b || b.width < 4 || b.height < 4) continue;
      const score = (d.categories && d.categories[0] && d.categories[0].score) || 0;
      if (score < minScore) continue;
      found.push({ x: x0 + b.originX, y: y0 + b.originY, w: b.width, h: b.height, score, tile: minScore > 0 });
    }
  };
  let full = null;
  try { full = await getFaceDetector('full', minConfidence); } catch (e) { console.warn('full-range face model unavailable', e); }
  const short = await getFaceDetector('short', minConfidence);
  onStatus && onStatus('Looking for faces...');
  const W = canvas.width, H = canvas.height;
  await run(short, 0, 0, W, H);
  if (full) await run(full, 0, 0, W, H);
  // Tiles find small faces but also more false matches, so they need a higher score.
  const tileMin = Math.min(0.95, minConfidence + 0.25);
  // Tiles: 2×2 and 3×3 grids with 25% overlap, for small faces.
  for (const n of [2, 3]) {
    if (Math.min(W, H) / n < 160) continue;
    const tw = Math.ceil(W / n * 1.25), th = Math.ceil(H / n * 1.25);
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const x0 = Math.min(W - tw, Math.max(0, Math.round(gx * W / n - tw * 0.1)));
        const y0 = Math.min(H - th, Math.max(0, Math.round(gy * H / n - th * 0.1)));
        await run(short, Math.max(0, x0), Math.max(0, y0), Math.min(tw, W), Math.min(th, H), tileMin);
      }
    }
  }
  return nms(found, 0.3);
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const small = Math.min(a.w * a.h, b.w * b.h);
  // Use intersection over the smaller box, so a tile-cropped partial face merges with the full detection.
  return small ? inter / small : 0;
}
function nms(boxes, thr) {
  boxes.sort((a, b) => b.score - a.score || b.w * b.h - a.w * a.h);
  const keep = [];
  for (const b of boxes) if (!keep.some((k) => iou(k, b) > thr)) keep.push(b);
  return keep;
}

/* ---------------------------- Mask utils ---------------------------- */

/** Float array (0..1 after map) → canvas with white pixels and alpha = mask. */
export function floatToMaskCanvas(arr, w, h, map = (v) => v) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const v = map(arr[i]);
    d[j] = d[j + 1] = d[j + 2] = 255;
    d[j + 3] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Scale a small mask to full size and refine it.
 * refine 0..100: contrast of the edge (0 = soft as predicted, 100 = hard cut-out).
 * feather px: blur after thresholding. Returns canvas W×H (alpha = mask).
 */
export function refineMask(small, W, H, { refine = 50, feather = 1, threshold = 0.5 } = {}) {
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Upscale in steps of ≤2× for a smooth edge.
  let src = small;
  while (src.width * 2 < W && src.height * 2 < H) {
    const t = makeCanvas(src.width * 2, src.height * 2);
    const tc = t.getContext('2d');
    tc.imageSmoothingQuality = 'high';
    tc.drawImage(src, 0, 0, t.width, t.height);
    src = t;
  }
  ctx.drawImage(src, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  // Contrast curve around the threshold: width shrinks as refine grows.
  const width = Math.max(0.01, 0.5 * (1 - refine / 100) + 0.01);
  const lo = threshold - width, hi = threshold + width;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lut[i] = Math.round(Math.min(1, Math.max(0, (v - lo) / (hi - lo))) * 255); }
  for (let i = 3; i < d.length; i += 4) d[i] = lut[d[i]];
  ctx.putImageData(img, 0, 0);
  if (feather > 0) {
    const f = makeCanvas(W, H);
    const fc = f.getContext('2d');
    if ('filter' in fc) { fc.filter = `blur(${feather}px)`; fc.drawImage(c, 0, 0); fc.filter = 'none'; return f; }
  }
  return c;
}
