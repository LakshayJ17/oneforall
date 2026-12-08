// Whisper speech recognition in a Web Worker.
// Model weights download from the Hugging Face hub on first use and are cached by the browser.
// The ONNX Runtime wasm binary is served from our own bundle.
import { pipeline, env, WhisperTextStreamer } from '@huggingface/transformers';
import ortWasm from '../../../node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url';
import ortMjs from '../../../node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs?url';

env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = {
    mjs: new URL(ortMjs, self.location.href).href,
    wasm: new URL(ortWasm, self.location.href).href,
  };
}

let current = { key: null, pipe: null };

async function load(model, device) {
  const key = `${model}|${device}`;
  if (current.key === key && current.pipe) return current.pipe;
  if (current.pipe) { try { await current.pipe.dispose(); } catch { /* ignore */ } current = { key: null, pipe: null }; }
  const files = new Map();
  const dtype = device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8';
  const pipe = await pipeline('automatic-speech-recognition', model, {
    device,
    dtype,
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file) {
        files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 });
        let loaded = 0, total = 0;
        for (const v of files.values()) { loaded += v.loaded; total += v.total; }
        self.postMessage({ type: 'download', loaded, total, file: p.file });
      }
    },
  });
  current = { key, pipe };
  return pipe;
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type !== 'run') return;
  try {
    self.postMessage({ type: 'status', text: 'Loading the speech model...' });
    const pipe = await load(msg.model, msg.device);
    const audio = msg.audio;
    const chunkS = 30, strideS = 5;
    const sr = 16000;
    const windowN = chunkS * sr, jump = windowN - 2 * strideS * sr;
    const totalChunks = audio.length <= windowN ? 1 : Math.ceil((audio.length - windowN) / jump) + 1;
    let done = 0;
    self.postMessage({ type: 'progress', done, total: totalChunks });
    const streamer = new WhisperTextStreamer(pipe.tokenizer, {
      skip_prompt: true,
      callback_function: (text) => self.postMessage({ type: 'partial', text }),
      on_finalize: () => { done++; self.postMessage({ type: 'progress', done: Math.min(done, totalChunks), total: totalChunks }); },
    });
    const opts = {
      chunk_length_s: chunkS,
      stride_length_s: strideS,
      return_timestamps: true,
      task: msg.task || 'transcribe',
      streamer,
    };
    if (msg.language && msg.language !== 'auto' && !/\.en$/.test(msg.model)) opts.language = msg.language;
    if (/\.en$/.test(msg.model)) delete opts.task;
    const out = await pipe(audio, opts);
    self.postMessage({ type: 'result', text: out.text, chunks: out.chunks || [] });
  } catch (err) {
    self.postMessage({ type: 'error', message: (err && err.message) || String(err) });
  }
};
