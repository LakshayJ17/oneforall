// Stem separation worker: HTDemucs v4 via onnxruntime-web.
// Model: Ghilda/htdemucs-onnx (MIT; Meta's official HTDemucs weights), ~174 MB, downloaded from the
// Hugging Face hub on first use and kept in the browser's Cache Storage. The ONNX Runtime wasm is served
// from our own bundle. Audio never leaves the device.
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { separate, SEG, BINS, FRAMES } from './_ai-demucs.mjs';

export const MODEL_URL = 'https://huggingface.co/Ghilda/htdemucs-onnx/resolve/850cd89461d0817276337061c29e6abceb86d75f/htdemucs.onnx';
const CACHE = 'ofa-ai-models-v1';

let sessionP = null;
let cancelled = false;

async function getOrt() {
  const m = await import('onnxruntime-web/wasm');
  const ort = m.default && m.default.env ? m.default : m;
  ort.env.wasm.wasmPaths = { wasm: new URL(ortWasmUrl, self.location.href).href };
  ort.env.wasm.numThreads = 1; // the site isn't cross-origin isolated → no wasm threads
  ort.env.wasm.proxy = false;
  return ort;
}

/** Fetch the model with progress, from Cache Storage when available. */
async function fetchModel() {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* Cache API unavailable (e.g. private mode) */ }
  if (cache) {
    const hit = await cache.match(MODEL_URL);
    if (hit) {
      self.postMessage({ type: 'status', text: 'Loading the AI model from your browser cache...' });
      return new Uint8Array(await hit.arrayBuffer());
    }
  }
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Could not download the AI model (HTTP ${res.status}). Check your internet connection.`);
  const total = Number(res.headers.get('content-length')) || 174266088;
  const reader = res.body.getReader();
  const buf = new Uint8Array(total);
  let loaded = 0;
  let parts = null; // fallback if the server sent more than content-length
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (cancelled) { try { reader.cancel(); } catch { /* ignore */ } throw new Error('cancelled'); }
    if (!parts && loaded + value.length <= total) buf.set(value, loaded);
    else { parts ||= [buf.subarray(0, loaded)]; parts.push(value); }
    loaded += value.length;
    self.postMessage({ type: 'download', loaded, total });
  }
  let bytes = buf.subarray(0, loaded);
  if (parts) { bytes = new Uint8Array(loaded); let o = 0; for (const p of parts) { bytes.set(p, o); o += p.length; } }
  if (cache) {
    try { await cache.put(MODEL_URL, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* quota: fine, just not cached */ }
  }
  return bytes;
}

function getSession() {
  if (!sessionP) {
    sessionP = (async () => {
      const ort = await getOrt();
      const bytes = await fetchModel();
      self.postMessage({ type: 'status', text: 'Starting the AI model...' });
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      return { ort, session };
    })().catch((e) => { sessionP = null; throw e; });
  }
  return sessionP;
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'cancel') { cancelled = true; return; }
  if (msg.type !== 'run') return;
  cancelled = false;
  try {
    const { ort, session } = await getSession();
    self.postMessage({ type: 'status', text: 'Separating...' });
    const t0 = performance.now();
    const run = async (mix, mag) => {
      const out = await session.run({
        mix: new ort.Tensor('float32', mix, [1, 2, SEG]),
        mag: new ort.Tensor('float32', mag, [1, 4, BINS, FRAMES]),
      });
      const res = { freq: out.freq.data, time: out.time.data };
      return res;
    };
    const stems = await separate(msg.L, msg.R, run, {
      shouldStop: () => cancelled,
      onProgress: (done, total) => self.postMessage({ type: 'progress', done, total, elapsed: (performance.now() - t0) / 1000 }),
    });
    const transfer = [];
    for (const [l, r] of Object.values(stems)) transfer.push(l.buffer, r.buffer);
    self.postMessage({ type: 'result', stems }, transfer);
  } catch (err) {
    const m = (err && err.message) || String(err);
    self.postMessage({ type: m === 'cancelled' ? 'cancelled' : 'error', message: m });
  }
};
