// Stem Splitter: HTDemucs v4 (Meta, MIT) running locally via onnxruntime-web in a Web Worker.
import './_ai.css';
import { h, field, select, checkbox, segmented, button, dropzone, createStatus, errorMessage, formatBytes, formatTime, baseName, results } from '../../ui.js';
import { MEDIA_ACCEPT, mediaPreview } from '../video/_media-common.js';
import { decodeAudio, resample, encodeWav, encodeFrom, note } from './_audio2-common.js';

const MODEL_MB = 174;
const STEMS = [
  ['vocals', 'Vocals', 'Mic'],
  ['drums', 'Drums', 'Drum'],
  ['bass', 'Bass', 'Guitar'],
  ['other', 'Other (guitars, keys, synths...)', 'Piano'],
  ['instrumental', 'Instrumental (everything except vocals)', 'Music'],
];
const FORMATS = [['wav', 'WAV (lossless)'], ['flac', 'FLAC (lossless, smaller)'], ['mp3', 'MP3 320 kbps'], ['mp3-192', 'MP3 192 kbps']];

export async function mount(root) {
  const s = { stems: { vocals: true, drums: true, bass: true, other: true, instrumental: true }, format: 'wav', range: 'all' };
  let file = null;
  let worker = null;
  let bag = [];
  const flush = () => { bag.forEach((f) => { try { f(); } catch { /* ignore */ } }); bag = []; };
  const status = createStatus();
  const out = h('div', { class: 'stack' });
  const left = h('div', { class: 'stack' });

  const runBtn = button('Split into stems', () => start(), { iconName: 'Zap', class: 'btn btn-primary btn-lg', disabled: true });
  const cancelBtn = button('Cancel', () => cancel(), { variant: 'ghost', iconName: 'X', hidden: true });
  const opts = h('div', { class: 'card stack ai-opts' },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Stems to export'),
      h('div', { class: 'ai-checks' }, STEMS.map(([k, label]) => checkbox(label, s.stems[k], (v) => { s.stems[k] = v; })))),
    field('Output format', select(FORMATS, s.format, (v) => { s.format = v; })),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Process'),
      segmented([['all', 'Whole track'], ['30', 'First 30 seconds (quick test)']], s.range, (v) => { s.range = v; })),
    note(`Uses Meta's HTDemucs AI model (MIT license). The model (~${MODEL_MB} MB) downloads from the Hugging Face hub the first time and is then kept in your browser. Your audio never leaves your device.`),
    note('Separation runs on your CPU and takes roughly 1-2× the length of the song (e.g. a 3-minute song ≈ 3-6 minutes). Keep this tab open.', 'warn'),
    h('div', { class: 'run-row' }, runBtn, cancelBtn),
    status.el);

  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose a song', hint: 'MP3, WAV, FLAC, M4A, OGG, or a video file. Stereo music works best.', onFiles: ([f]) => pick(f) });
  left.append(dz);
  root.append(h('div', { class: 'work-grid' }, left, opts), out);

  function pick(f) {
    cancel();
    flush();
    file = f;
    out.replaceChildren();
    status.clear();
    const pv = mediaPreview(f, bag, { audioOnly: true });
    left.replaceChildren(h('div', { class: 'card stack' },
      h('div', { class: 'panel-head' }, h('h3', {}, f.name), button('Change file', () => { cancel(); flush(); file = null; runBtn.disabled = true; out.replaceChildren(); left.replaceChildren(dz); }, { variant: 'ghost', iconName: 'RefreshCw' })),
      pv.el));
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
    const wanted = STEMS.map(([k]) => k).filter((k) => s.stems[k]);
    if (!wanted.length) { status.error('Choose at least one stem to export.'); return; }
    runBtn.disabled = true;
    out.replaceChildren();
    try {
      status.busy('Decoding audio...');
      let ab = await decodeAudio(file, (x) => status.busy(x));
      if (s.range === '30' && ab.duration > 30) {
        const off = new OfflineAudioContext(ab.numberOfChannels, Math.ceil(30 * ab.sampleRate), ab.sampleRate);
        const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
        ab = await off.startRendering();
      }
      if (ab.sampleRate !== 44100 || ab.numberOfChannels !== 2) {
        status.busy('Preparing audio (44.1 kHz stereo)...');
        ab = await resample(ab, 44100, 2);
      }
      const L = new Float32Array(ab.getChannelData(0));
      const R = new Float32Array(ab.getChannelData(1));
      const duration = L.length / 44100;
      if (duration < 1) throw new Error('This audio is too short to separate (less than a second).');
      worker = new Worker(new URL('./_ai-stems-worker.mjs', import.meta.url), { type: 'module' });
      cancelBtn.hidden = false;
      const stems = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data: m }) => {
          if (m.type === 'download') status.busy(`Downloading AI model... ${formatBytes(m.loaded)} of ${formatBytes(m.total)}`, m.total ? m.loaded / m.total : null);
          else if (m.type === 'status') status.busy(m.text);
          else if (m.type === 'progress') {
            const per = m.elapsed / m.done;
            const left = Math.max(0, per * (m.total - m.done));
            status.busy(`Separating... part ${m.done} of ${m.total}${m.done < m.total ? ` · about ${formatTime(left).replace(/\.\d$/, '')} left` : ''}`, m.done / m.total);
          } else if (m.type === 'result') resolve(m.stems);
          else if (m.type === 'error') reject(new Error(m.message));
          else if (m.type === 'cancelled') reject(new Error('Cancelled.'));
        };
        worker.onerror = (e) => reject(new Error(e.message || 'The AI engine failed to start.'));
        status.busy('Loading the AI model...');
        worker.postMessage({ type: 'run', L, R }, [L.buffer, R.buffer]);
      });
      worker.terminate(); worker = null;
      cancelBtn.hidden = true;
      if (stems.instrumental === undefined) {
        const n = stems.vocals[0].length;
        const il = new Float32Array(n), ir = new Float32Array(n);
        for (const k of ['drums', 'bass', 'other']) { const [a, b] = stems[k]; for (let i = 0; i < n; i++) { il[i] += a[i]; ir[i] += b[i]; } }
        stems.instrumental = [il, ir];
      }
      const name = baseName(file.name);
      const items = [];
      for (let i = 0; i < wanted.length; i++) {
        const k = wanted[i];
        status.busy(`Saving ${k}...`, i / wanted.length);
        const wav = encodeWav(stems[k], 44100);
        const fmt = s.format.startsWith('mp3') ? 'mp3' : s.format;
        const bitrate = s.format === 'mp3-192' ? 192 : 320;
        const { blob, ext } = await encodeFrom(wav, fmt, { bitrate, status, duration, label: `Encoding ${k}` });
        const label = STEMS.find(([x]) => x === k)[1].replace(/ \(.*/, '');
        items.push({ name: `${name} - ${k}.${ext}`, blob, note: label });
      }
      status.clear();
      out.replaceChildren(results(items, { zipName: `${name} - stems.zip`, title: `${items.length} stem${items.length > 1 ? 's' : ''} ready` }));
    } catch (e) {
      console.warn(e);
      cancelBtn.hidden = true;
      if (worker) { worker.terminate(); worker = null; }
      const m = errorMessage(e);
      if (m === 'Cancelled.') status.clear();
      else status.error(/fetch|network|Failed to load|HTTP/i.test(m) ? `Could not download the AI model. Check your internet connection and try again. (${m})` : /memory|allocation|Aborted/i.test(m) ? `Your device ran out of memory. Try "First 30 seconds" or a shorter file. (${m})` : m);
    } finally {
      runBtn.disabled = !file;
    }
  }

  return () => { if (worker) worker.terminate(); flush(); };
}
