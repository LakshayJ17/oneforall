import { h, field, select, segmented, checkbox, button, dropzone, createStatus, errorMessage, formatBytes, formatTime, download, baseName } from '../../ui.js';
import { MEDIA_ACCEPT, mediaPreview } from '../video/_media-common.js';
import { decodeAudio, resample, monoMix, note } from './_audio2-common.js';

const MODELS = [
  ['onnx-community/whisper-tiny', 'Tiny: fastest', 41],
  ['onnx-community/whisper-base', 'Base: better accuracy (recommended)', 77],
  ['onnx-community/whisper-small', 'Small: best accuracy, slow', 249],
];
const GPU_SIZES = { 'onnx-community/whisper-tiny': 120, 'onnx-community/whisper-base': 206, 'onnx-community/whisper-small': 586 };
const LANGS = [['auto', 'Detect automatically'], ['english', 'English'], ['spanish', 'Spanish'], ['french', 'French'], ['german', 'German'], ['italian', 'Italian'], ['portuguese', 'Portuguese'], ['dutch', 'Dutch'], ['russian', 'Russian'], ['ukrainian', 'Ukrainian'], ['polish', 'Polish'], ['turkish', 'Turkish'], ['arabic', 'Arabic'], ['hindi', 'Hindi'], ['bengali', 'Bengali'], ['urdu', 'Urdu'], ['chinese', 'Chinese'], ['japanese', 'Japanese'], ['korean', 'Korean'], ['vietnamese', 'Vietnamese'], ['indonesian', 'Indonesian'], ['thai', 'Thai'], ['swedish', 'Swedish'], ['greek', 'Greek'], ['hebrew', 'Hebrew']];

/** seconds → "00:01:02,345" (SRT) or "00:01:02.345" (VTT) */
export function stamp(t, sep = ',') {
  t = Math.max(0, t || 0);
  const ms = Math.round(t * 1000);
  const hh = Math.floor(ms / 3600000), mm = Math.floor((ms % 3600000) / 60000), ss = Math.floor((ms % 60000) / 1000), mmm = ms % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}${sep}${String(mmm).padStart(3, '0')}`;
}

/** Normalise chunks: fill missing end times, trim text, drop empties. */
export function cleanChunks(chunks, duration) {
  const out = [];
  chunks.forEach((c, i) => {
    const text = (c.text || '').trim();
    if (!text) return;
    let [a, b] = c.timestamp || [0, null];
    if (a == null) a = out.length ? out[out.length - 1].end : 0;
    if (b == null || b < a) b = chunks[i + 1]?.timestamp?.[0] ?? Math.min(duration || a + 5, a + 5);
    out.push({ start: a, end: Math.max(b, a + 0.3), text });
  });
  return out;
}
export const toSrt = (segs) => segs.map((s, i) => `${i + 1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.text}\n`).join('\n');
export const toVtt = (segs) => `WEBVTT\n\n${segs.map((s) => `${stamp(s.start, '.')} --> ${stamp(s.end, '.')}\n${s.text}\n`).join('\n')}`;

export async function mount(root) {
  const s = { model: MODELS[1][0], language: 'auto', task: 'transcribe', gpu: false, english: false };
  let file = null;
  let worker = null;
  let bag = [];
  const flush = () => { bag.forEach((f) => { try { f(); } catch { /* ignore */ } }); bag = []; };
  const status = createStatus();
  const out = h('div', { class: 'stack' });
  const left = h('div', { class: 'stack' });
  const hasGpu = typeof navigator !== 'undefined' && !!navigator.gpu;

  const sizeNote = h('p', { class: 'field-hint' });
  const updSize = () => {
    const m = MODELS.find((x) => x[0] === s.model);
    const mb = s.gpu ? GPU_SIZES[s.model] : m[2];
    sizeNote.textContent = `The model (~${mb} MB) downloads from the Hugging Face hub the first time and is then cached by your browser. Your audio never leaves your device.`;
  };
  updSize();

  const runBtn = button('Transcribe', () => start(), { iconName: 'Zap', class: 'btn btn-primary btn-lg', disabled: true });
  const cancelBtn = button('Cancel', () => cancel(), { variant: 'ghost', iconName: 'X', hidden: true });
  const opts = h('div', { class: 'card stack' },
    field('Model', select(MODELS.map(([v, l, mb]) => [v, `${l} (${mb} MB)`]), s.model, (v) => { s.model = v; updSize(); })),
    sizeNote,
    field('Spoken language', select(LANGS, s.language, (v) => { s.language = v; })),
    checkbox('English only (uses the faster, more accurate English model)', s.english, (v) => { s.english = v; }),
    field('Output', segmented([['transcribe', 'Transcribe (same language)'], ['translate', 'Translate to English']], s.task, (v) => { s.task = v; })),
    hasGpu ? checkbox('Use GPU acceleration (WebGPU; faster, larger download)', s.gpu, (v) => { s.gpu = v; updSize(); }) : null,
    h('div', { class: 'run-row' }, runBtn, cancelBtn),
    status.el);

  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose audio or video', hint: 'MP3, WAV, M4A, MP4, MOV, WEBM... Speech in ~99 languages.', onFiles: ([f]) => pick(f) });
  left.append(dz);
  root.append(h('div', { class: 'work-grid' }, left, opts), out);

  function pick(f) {
    flush();
    file = f;
    out.replaceChildren();
    status.clear();
    const pv = mediaPreview(f, bag, { audioOnly: false });
    left.replaceChildren(h('div', { class: 'card stack' },
      h('div', { class: 'panel-head' }, h('h3', {}, f.name), button('Change file', () => { cancel(); flush(); file = null; runBtn.disabled = true; out.replaceChildren(); left.replaceChildren(dz); }, { variant: 'ghost', iconName: 'RefreshCw' })),
      pv.el));
    left.preview = pv;
    runBtn.disabled = false;
  }

  function cancel() {
    if (worker) { worker.terminate(); worker = null; }
    cancelBtn.hidden = true;
    runBtn.disabled = !file;
    status.clear();
  }

  async function start() {
    if (!file) return;
    runBtn.disabled = true;
    out.replaceChildren();
    const live = h('div', { class: 'output-box', style: { whiteSpace: 'pre-wrap', wordBreak: 'normal', fontFamily: 'var(--font)', fontSize: '14px' } });
    try {
      status.busy('Decoding audio...');
      const ab = await decodeAudio(file, (x) => status.busy(x));
      const mono16 = await resample(ab, 16000, 1);
      const audio = new Float32Array(monoMix(mono16));
      const duration = ab.duration;
      let model = s.model;
      if (s.english) model = `${model}.en`;
      const device = s.gpu && hasGpu ? 'webgpu' : 'wasm';
      if (!worker) worker = new Worker(new URL('./_audio2-whisper-worker.mjs', import.meta.url), { type: 'module' });
      cancelBtn.hidden = false;
      out.replaceChildren(h('h3', {}, 'Live transcript'), live);
      const result = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data: m }) => {
          if (m.type === 'download') {
            const frac = m.total ? m.loaded / m.total : null;
            status.busy(`Downloading model... ${formatBytes(m.loaded)}${m.total ? ` of ${formatBytes(m.total)}` : ''}`, frac);
          } else if (m.type === 'status') status.busy(m.text);
          else if (m.type === 'progress') status.busy(`Transcribing... ${m.done}/${m.total} part${m.total > 1 ? 's' : ''} (${formatTime(duration)} of audio)`, m.total ? m.done / m.total : null);
          else if (m.type === 'partial') { live.textContent += m.text; live.scrollTop = live.scrollHeight; }
          else if (m.type === 'result') resolve(m);
          else if (m.type === 'error') reject(new Error(m.message));
        };
        worker.onerror = (e) => reject(new Error(e.message || 'The speech engine failed to start.'));
        worker.postMessage({ type: 'run', audio, model, device, language: s.language, task: s.task }, [audio.buffer]);
      });
      cancelBtn.hidden = true;
      status.clear();
      showResult(result, duration);
    } catch (e) {
      console.warn(e);
      cancelBtn.hidden = true;
      const m = errorMessage(e);
      status.error(/fetch|network|Failed to load|404/i.test(m) ? `Could not download the speech model. Check your internet connection and try again. (${m})` : m);
    } finally {
      runBtn.disabled = !file;
    }
  }

  function showResult(res, duration) {
    const segs = cleanChunks(res.chunks, duration);
    const text = segs.length ? segs.map((x) => x.text).join(' ').replace(/\s+/g, ' ').trim() : (res.text || '').trim();
    const name = baseName(file.name);
    const media = left.preview && left.preview.media;
    const list = h('div', { class: 'a2-transcript' }, segs.map((x) => h('div', { class: 'a2-seg' },
      h('time', { title: 'Jump to this point', onclick: () => { if (media && !media.hidden) { media.currentTime = x.start; media.play().catch(() => {}); } } }, `${stamp(x.start, '.').slice(0, 8)} → ${stamp(x.end, '.').slice(3, 8)}`),
      h('span', {}, x.text))));
    const copyBtn = button('Copy text', async () => { await navigator.clipboard.writeText(text); copyBtn.lastChild.textContent = 'Copied!'; setTimeout(() => { copyBtn.lastChild.textContent = 'Copy text'; }, 1500); }, { variant: 'secondary', iconName: 'Copy' });
    out.replaceChildren(h('section', { class: 'results stack' },
      h('h3', { class: 'res-title' }, 'Transcript ready'),
      text ? null : note('No speech was recognized in this file.', 'warn'),
      h('div', { class: 'a2-actions' },
        copyBtn,
        button('Download .txt', () => download(new Blob([text + '\n'], { type: 'text/plain' }), `${name}.txt`), { iconName: 'Download' }),
        button('Download .srt', () => download(new Blob([toSrt(segs)], { type: 'application/x-subrip' }), `${name}.srt`), { variant: 'secondary', iconName: 'Captions' }),
        button('Download .vtt', () => download(new Blob([toVtt(segs)], { type: 'text/vtt' }), `${name}.vtt`), { variant: 'secondary', iconName: 'Captions' })),
      h('textarea', { class: 'textarea prose', rows: 6, readonly: true, 'data-transcript': '1' }, text),
      segs.length ? h('h4', {}, `${segs.length} timed segments`) : null,
      segs.length ? list : null));
  }

  return () => { if (worker) worker.terminate(); flush(); };
}
