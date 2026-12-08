// Text-to-speech worker: Kokoro-82M (Apache-2.0) run directly with transformers.js.
// Text → phonemes is done by our own English front end (_g2p-*.mjs); no espeak / GPL code is involved.
// Model weights (~92 MB q8 or ~326 MB fp32) and voice files download from the Hugging Face hub on first use and are
// cached by the browser. The pronunciation data (dictionaries + small models, ~3 MB per accent) and the ONNX Runtime
// wasm are served from our own site.
// Model/voice handling follows kokoro-js (Apache-2.0, © Xenova): 256-float style vector chosen by token count,
// at most 510 phoneme tokens per pass, 24 kHz output.
import { StyleTextToSpeech2Model, Tensor, env } from '@huggingface/transformers';
import ortWasm from '../../../node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import ortMjs from '../../../node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url';
import { G2P, parseLexicon } from './_g2p-en.mjs';
import { createTagger } from './_g2p-tagger.mjs';
import { createSeqModel } from './_g2p-lts.mjs';
import { tokenizePhonemes } from './_g2p-vocab.mjs';

export const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const SAMPLE_RATE = 24000;
const MAX_TOKENS = 510;
const STYLE_DIM = 256;
const G2P_VERSION = 'v1';

env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = { mjs: new URL(ortMjs, self.location.href).href, wasm: new URL(ortWasm, self.location.href).href };
}

let current = { dtype: null, model: null };
let cancelled = false;
const voices = new Map();
const g2ps = new Map();
let common = null;

/* ---------- pronunciation data ---------- */

async function gunzip(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf; // the server already decoded it
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old for the voice engine (no DecompressionStream). Please update it.');
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** Our pack format: uint32 count, then per entry: uint32 nameLength, name (utf-8), uint32 dataLength, data. */
function unpack(buf) {
  const dv = new DataView(buf); const out = {}; let o = 4;
  for (let i = 0, n = dv.getUint32(0, true); i < n; i++) {
    const nl = dv.getUint32(o, true); o += 4;
    const name = new TextDecoder().decode(new Uint8Array(buf, o, nl)); o += nl;
    const dl = dv.getUint32(o, true); o += 4;
    out[name] = buf.slice(o, o + dl); o += dl;
  }
  return out;
}

async function fetchPack(name) {
  const url = new URL(`${import.meta.env.BASE_URL}models/g2p/${name}.${G2P_VERSION}.bin`, self.location.origin);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load pronunciation data (${res.status})`);
  return unpack(await gunzip(await res.arrayBuffer()));
}

async function loadG2P(accent) {
  if (g2ps.has(accent)) return g2ps.get(accent);
  self.postMessage({ type: 'status', text: 'Loading pronunciation dictionary...' });
  const text = (b) => new TextDecoder().decode(b);
  const [c, p] = await Promise.all([common || fetchPack('en-common'), fetchPack(`en-${accent}`)]);
  common = c;
  const tagger = createTagger(JSON.parse(text(c.tagger)));
  const seq = createSeqModel(p.lts);
  const g = new G2P({ british: accent === 'gb', gold: parseLexicon(text(p.gold)), extra: p.extra ? parseLexicon(text(p.extra)) : null, tagger, lts: (w) => seq([...w]) });
  g2ps.set(accent, g);
  return g;
}

/* ---------- voice model ---------- */

async function loadModel(dtype) {
  if (current.dtype === dtype && current.model) return current.model;
  if (current.model) { try { await current.model.dispose(); } catch { /* ignore */ } }
  current = { dtype: null, model: null };
  const files = new Map();
  const model = await StyleTextToSpeech2Model.from_pretrained(MODEL_ID, {
    dtype,
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file) {
        files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
        let loaded = 0, total = 0;
        for (const v of files.values()) { loaded += v.loaded; total += v.total; }
        self.postMessage({ type: 'download', loaded, total });
      }
    },
  });
  current = { dtype, model };
  return model;
}

async function loadVoice(id) {
  if (voices.has(id)) return voices.get(id);
  const url = `https://huggingface.co/${MODEL_ID}/resolve/main/voices/${id}.bin`;
  let cache = null;
  let buf = null;
  try { cache = await caches.open('kokoro-voices'); const hit = await cache.match(url); if (hit) buf = await hit.arrayBuffer(); } catch { /* no Cache API */ }
  if (!buf) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load voice "${id}" (${res.status})`);
    buf = await res.arrayBuffer();
    if (cache) { try { await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch { /* ignore */ } }
  }
  const data = new Float32Array(buf);
  voices.set(id, data);
  return data;
}

/** Split a phoneme string into pieces of at most `max` symbols, at punctuation where possible, else at spaces. */
export function splitPhonemes(ps, max = MAX_TOKENS - 10) {
  const out = [];
  let rest = ps.trim();
  while ([...rest].length > max) {
    const chars = [...rest];
    let cut = -1;
    for (let i = max; i > max * 0.4; i--) if (';:,.!?—…'.includes(chars[i - 1]) && chars[i] === ' ') { cut = i; break; }
    if (cut < 0) for (let i = max; i > 0; i--) if (chars[i] === ' ') { cut = i; break; }
    if (cut < 0) cut = max;
    out.push(chars.slice(0, cut).join('').trim());
    rest = chars.slice(cut).join('').trim();
  }
  if (rest) out.push(rest);
  return out;
}

async function synthesize(model, style, phonemes, speed) {
  const ids = tokenizePhonemes(phonemes);
  if (ids.length <= 2) return new Float32Array(0);
  const n = Math.min(Math.max(ids.length - 2, 0), MAX_TOKENS - 1);
  const inputs = {
    input_ids: new Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    style: new Tensor('float32', style.slice(n * STYLE_DIM, (n + 1) * STYLE_DIM), [1, STYLE_DIM]),
    speed: new Tensor('float32', new Float32Array([speed]), [1]),
  };
  const { waveform } = await model(inputs);
  return new Float32Array(waveform.data);
}

self.onmessage = async ({ data: msg }) => {
  if (msg.type === 'cancel') { cancelled = true; return; }
  if (msg.type === 'phonemize') {
    // Used by tests: text → phonemes only.
    try { const g = await loadG2P(msg.accent || 'us'); self.postMessage({ type: 'phonemes', id: msg.id, phonemes: msg.texts.map((t) => g.convert(t).phonemes) }); } catch (err) { self.postMessage({ type: 'error', message: (err && err.message) || String(err) }); }
    return;
  }
  if (msg.type !== 'run') return;
  cancelled = false;
  try {
    const { chunks, voice, speed, pause } = msg;
    const g2p = await loadG2P(voice[0] === 'b' ? 'gb' : 'us');
    self.postMessage({ type: 'status', text: 'Loading the voice model...' });
    const [model, style] = await Promise.all([loadModel(msg.dtype), loadVoice(voice)]);
    const gap = Math.round((pause || 0) * SAMPLE_RATE);
    for (let i = 0; i < chunks.length; i++) {
      if (cancelled) throw new Error('cancelled');
      const t0 = performance.now();
      const { phonemes } = g2p.convert(chunks[i]);
      const parts = [];
      for (const piece of splitPhonemes(phonemes)) { parts.push(await synthesize(model, style, piece, speed)); if (cancelled) throw new Error('cancelled'); }
      let len = 0; for (const p of parts) len += p.length;
      const audio = new Float32Array(len + (i < chunks.length - 1 ? gap : 0));
      let o = 0; for (const p of parts) { audio.set(p, o); o += p.length; }
      self.postMessage({ type: 'chunk', index: i, total: chunks.length, audio, sampleRate: SAMPLE_RATE, phonemes, ms: performance.now() - t0 }, [audio.buffer]);
    }
    self.postMessage({ type: 'done' });
  } catch (err) {
    const m = (err && err.message) || String(err);
    self.postMessage({ type: m === 'cancelled' ? 'cancelled' : 'error', message: m });
  }
};
