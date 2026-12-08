// Shared ffmpeg.wasm instance (single-threaded core: works without cross-origin isolation).
// The ~31 MB core is served from our own build output and loaded once, on first use.
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';

let instance = null;
let loading = null;
let busy = Promise.resolve();

/** Get a loaded FFmpeg instance. onStatus(text) is called while downloading the engine. */
export async function getFFmpeg(onStatus) {
  if (instance) return instance;
  if (!loading) {
    loading = (async () => {
      const ff = new FFmpeg();
      onStatus && onStatus('Loading video engine (first time only, ~30 MB)...');
      await ff.load({ coreURL: new URL(coreURL, location.href).href, wasmURL: new URL(wasmURL, location.href).href });
      instance = ff;
      return ff;
    })().catch((e) => { loading = null; throw new Error(`Could not load the media engine: ${e.message || e}`); });
  }
  return loading;
}

/**
 * Run an ffmpeg job. Jobs are serialized (one engine).
 *
 * job = {
 *   inputs: [{ name: 'in0.mp4', file: File|Blob|Uint8Array }],
 *   args: ['-i', 'in0.mp4', ..., 'out.mp4'],
 *   output: 'out.mp4' | ['a.png', ...] | { pattern: /^frame_\d+\.png$/ }  // files to read back
 *   duration: seconds (optional; enables progress from time= logs),
 *   onProgress(frac), onStatus(text), onLog(line),
 *   allowNonZero: accept outputs even if ffmpeg exits with an error (default false)
 * }
 * Returns [{ name, data: Uint8Array }].
 */
export function runFFmpeg(job) {
  const p = busy.then(() => doRun(job));
  busy = p.catch(() => {});
  return p;
}

async function doRun({ inputs = [], args, output, duration, onProgress, onStatus, onLog, allowNonZero = false }) {
  const ff = await getFFmpeg(onStatus);
  const logs = [];
  const logHandler = ({ message }) => {
    logs.push(message);
    if (logs.length > 400) logs.shift();
    onLog && onLog(message);
    if (duration && onProgress) {
      const m = /time=\s*(-?\d+):(\d+):(\d+(?:\.\d+)?)/.exec(message);
      if (m) {
        const t = +m[1] * 3600 + +m[2] * 60 + +m[3];
        if (t >= 0) onProgress(Math.min(0.99, t / duration));
      }
    }
  };
  const progHandler = ({ progress }) => {
    if (!duration && onProgress && Number.isFinite(progress) && progress >= 0 && progress <= 1) onProgress(progress);
  };
  ff.on('log', logHandler);
  ff.on('progress', progHandler);
  const written = [];
  try {
    onStatus && onStatus('Reading files...');
    for (const inp of inputs) {
      const data = inp.file instanceof Uint8Array ? inp.file : await fetchFile(inp.file);
      await ff.writeFile(inp.name, data);
      written.push(inp.name);
    }
    onStatus && onStatus('Processing...');
    let code;
    try {
      code = await ff.exec(args);
    } catch (e) {
      // A wasm crash (e.g. "memory access out of bounds") leaves the instance corrupted:
      // throw it away so the next job starts a fresh engine.
      resetEngine(ff);
      throw new Error(`The media engine crashed (${e && e.message ? e.message : e}).`);
    }
    const names = await resolveOutputs(ff, output);
    // A non-zero exit means the output may be truncated/corrupt: fail unless the caller explicitly accepts it.
    if (code !== 0 && (!names.length || !allowNonZero)) throw ffError(logs, code);
    const res = [];
    for (const name of names) {
      const data = await ff.readFile(name);
      written.push(name);
      if (!data || !data.length) continue;
      res.push({ name, data });
    }
    if (!res.length) throw ffError(logs, code);
    onProgress && onProgress(1);
    return res;
  } finally {
    // Skip cleanup if the engine was reset after a crash (a `return` here would swallow the error).
    if (instance === ff) {
      ff.off('log', logHandler);
      ff.off('progress', progHandler);
      // Clean up the in-memory FS so repeated jobs don't leak memory.
      const toDelete = new Set(written);
      try { for (const n of await listOutputs(ff)) toDelete.add(n); } catch { /* ignore */ }
      for (const n of toDelete) { try { await ff.deleteFile(n); } catch { /* ignore */ } }
    }
  }
}

function resetEngine(ff) {
  try { ff.terminate(); } catch { /* ignore */ }
  if (instance === ff) instance = null;
  loading = null;
}

async function listOutputs(ff) {
  const entries = await ff.listDir('/');
  return entries.filter((e) => !e.isDir).map((e) => e.name);
}

async function resolveOutputs(ff, output) {
  const files = await listOutputs(ff);
  if (typeof output === 'string') return files.includes(output) ? [output] : [];
  if (Array.isArray(output)) return output.filter((o) => files.includes(o));
  if (output && output.pattern) return files.filter((n) => output.pattern.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return [];
}

function ffError(logs, code) {
  const interesting = logs.filter((l) => /error|invalid|unsupported|not found|no such|could not|failed|unknown|does not/i.test(l)).slice(-3);
  const detail = interesting.length ? interesting.join(' · ') : logs.slice(-2).join(' · ');
  return new Error(`Processing failed${code != null ? ` (code ${code})` : ''}. ${detail || 'The file may be corrupted or use an unsupported codec.'}`);
}

/** Read basic media info (duration, dimensions) using a <video>/<audio> element. Resolves {duration, width, height, hasVideo}. */
export function probeMedia(file) {
  return new Promise((resolve) => {
    const isAudio = (file.type || '').startsWith('audio/');
    const el = document.createElement(isAudio ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (v) => { if (done) return; done = true; URL.revokeObjectURL(url); el.removeAttribute('src'); el.load(); resolve(v); };
    el.preload = 'metadata';
    el.muted = true;
    el.onloadedmetadata = () => {
      const fin = () => finish({ duration: el.duration, width: el.videoWidth || 0, height: el.videoHeight || 0, hasVideo: !!el.videoWidth });
      if (el.duration === Infinity) {
        // Some recorded WebM files report Infinity until seeked to the end.
        el.ontimeupdate = () => { el.ontimeupdate = null; fin(); };
        el.currentTime = 1e101;
      } else fin();
    };
    el.onerror = () => finish({ duration: NaN, width: 0, height: 0, hasVideo: false });
    setTimeout(() => finish({ duration: NaN, width: 0, height: 0, hasVideo: false }), 15000);
    el.src = url;
  });
}

/** Build a result item from ffmpeg output. */
export function outBlob(data, mime) {
  return new Blob([data], { type: mime });
}

export const MIME = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', avi: 'video/x-msvideo', gif: 'image/gif',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac', m4a: 'audio/mp4', flac: 'audio/flac',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
};
