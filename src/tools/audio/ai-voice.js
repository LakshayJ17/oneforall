// AI Text to Speech: Kokoro-82M (Apache-2.0) running locally in a Web Worker (_ai-tts-worker.mjs), with our own
// English text-to-phoneme front end (_g2p-*.mjs). No GPL code is used.
import './_ai.css';
import { h, field, segmented, slider, button, createStatus, errorMessage, formatBytes, formatTime, results } from '../../ui.js';
import { encodeWav, encodeFrom, note } from './_audio2-common.js';

const SR = 24000;
const MAX_CHARS = 20000;
const PRECISION = [['q8', 'Standard (8-bit) · 92 MB'], ['fp32', 'Full precision · 326 MB']];
// [id, name, accent, gender, grade] - Kokoro v1.0 English voices; grades from the model authors' VOICES.md.
const VOICES = [
  ['af_heart', 'Heart', 'us', 'F', 'A'], ['af_bella', 'Bella', 'us', 'F', 'A-'], ['af_nicole', 'Nicole (soft, close-mic)', 'us', 'F', 'B-'],
  ['af_aoede', 'Aoede', 'us', 'F', 'C+'], ['af_kore', 'Kore', 'us', 'F', 'C+'], ['af_sarah', 'Sarah', 'us', 'F', 'C+'],
  ['af_alloy', 'Alloy', 'us', 'F', 'C'], ['af_nova', 'Nova', 'us', 'F', 'C'], ['af_sky', 'Sky', 'us', 'F', 'C-'],
  ['af_jessica', 'Jessica', 'us', 'F', 'D'], ['af_river', 'River', 'us', 'F', 'D'],
  ['am_fenrir', 'Fenrir', 'us', 'M', 'C+'], ['am_michael', 'Michael', 'us', 'M', 'C+'], ['am_puck', 'Puck', 'us', 'M', 'C+'],
  ['am_echo', 'Echo', 'us', 'M', 'D'], ['am_eric', 'Eric', 'us', 'M', 'D'], ['am_liam', 'Liam', 'us', 'M', 'D'], ['am_onyx', 'Onyx', 'us', 'M', 'D'],
  ['am_santa', 'Santa', 'us', 'M', 'D-'], ['am_adam', 'Adam', 'us', 'M', 'F+'],
  ['bf_emma', 'Emma', 'gb', 'F', 'B-'], ['bf_isabella', 'Isabella', 'gb', 'F', 'C'], ['bf_alice', 'Alice', 'gb', 'F', 'D'], ['bf_lily', 'Lily', 'gb', 'F', 'D'],
  ['bm_fable', 'Fable', 'gb', 'M', 'C'], ['bm_george', 'George', 'gb', 'M', 'C'], ['bm_daniel', 'Daniel', 'gb', 'M', 'D'], ['bm_lewis', 'Lewis', 'gb', 'M', 'D+'],
];
const GROUPS = [['us', 'F', 'American English · Female'], ['us', 'M', 'American English · Male'], ['gb', 'F', 'British English · Female'], ['gb', 'M', 'British English · Male']];
const SAMPLE = 'Hello! This is how I sound. I can read your articles, scripts and stories out loud.';

/** Split text into chunks the model can say in one go: whole sentences, grouped up to ~maxLen chars. */
export function chunkText(text, maxLen = 260) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  if (!clean) return [];
  const paras = clean.split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'sentence' }) : null;
  const out = [];
  const pushLong = (s) => {
    // Too long for one pass: split at clause punctuation, then at word boundaries.
    const parts = s.split(/(?<=[,;:—–])\s+/);
    let cur = '';
    for (const p of parts) {
      if (p.length > maxLen) {
        if (cur) { out.push(cur); cur = ''; }
        let w = '';
        for (const word of p.split(' ')) {
          if ((w + ' ' + word).trim().length > maxLen && w) { out.push(w); w = word; } else w = (w + ' ' + word).trim();
        }
        if (w) cur = w;
      } else if ((cur + ' ' + p).trim().length > maxLen) { out.push(cur); cur = p; } else cur = (cur + ' ' + p).trim();
    }
    if (cur) out.push(cur);
  };
  for (const para of paras) {
    const sentences = seg ? [...seg.segment(para)].map((x) => x.segment.trim()).filter(Boolean) : para.split(/(?<=[.!?])\s+/);
    let cur = '';
    for (const s of sentences) {
      if (s.length > maxLen) { if (cur) { out.push(cur); cur = ''; } pushLong(s); continue; }
      if ((cur + ' ' + s).trim().length > maxLen) { out.push(cur); cur = s; } else cur = (cur + ' ' + s).trim();
    }
    if (cur) out.push(cur);
  }
  return out;
}

export async function mount(root) {
  const s = { voice: 'af_heart', speed: 1, dtype: 'q8', pause: 0.25 };
  let worker = null;
  let ctx = null;
  let nextT = 0;
  let sources = [];
  const status = createStatus();
  const out = h('div', { class: 'stack' });

  const count = h('div', { class: 'ai-count' });
  const text = h('textarea', { class: 'textarea ai-text', placeholder: 'Type or paste English text here...', spellcheck: 'true', oninput: () => updCount() });
  const updCount = () => {
    const n = text.value.length;
    const chunks = chunkText(text.value).length;
    count.replaceChildren(h('span', {}, `${n.toLocaleString()} / ${MAX_CHARS.toLocaleString()} characters`), h('span', {}, chunks ? `${chunks} part${chunks > 1 ? 's' : ''} · roughly ${formatTime(n / 15 / s.speed).replace(/\.\d$/, '')} of speech` : ''));
    count.classList.toggle('over', n > MAX_CHARS);
  };
  updCount();

  const voiceSel = h('select', { class: 'input', onchange: (e) => { s.voice = e.target.value; updMeta(); } },
    GROUPS.map(([acc, g, label]) => h('optgroup', { label }, VOICES.filter((v) => v[2] === acc && v[3] === g).map(([id, name, , , grade]) =>
      h('option', { value: id, selected: id === s.voice }, `${name} · quality ${grade}`)))));
  const meta = h('div', { class: 'ai-voice-meta' });
  const updMeta = () => {
    const v = VOICES.find((x) => x[0] === s.voice);
    meta.textContent = `${v[2] === 'us' ? 'American' : 'British'} English, ${v[3] === 'F' ? 'female' : 'male'}. Quality grade ${v[4]} (from the model authors; A is best).`;
  };
  updMeta();

  const runBtn = button('Generate speech', () => start(text.value), { iconName: 'Zap', class: 'btn btn-primary btn-lg' });
  const previewBtn = button('Preview voice', () => start(SAMPLE, true), { variant: 'secondary', iconName: 'Play' });
  const stopBtn = button('Stop', () => cancel(), { variant: 'ghost', iconName: 'Square', hidden: true });
  const live = h('div', { class: 'ai-live', hidden: true });

  const opts = h('div', { class: 'card stack' },
    field('Voice', voiceSel), meta,
    field('Speed', slider(s.speed, { min: 0.5, max: 2, step: 0.05, format: (v) => `${v.toFixed(2)}×`, onChange: (v) => { s.speed = v; updCount(); } })),
    field('Pause between sentences', slider(s.pause, { min: 0, max: 1.5, step: 0.05, format: (v) => `${v.toFixed(2)} s`, onChange: (v) => { s.pause = v; } })),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Model precision'),
      segmented(PRECISION, s.dtype, (v) => { s.dtype = v; })),
    note('Language: English only (American and British voices). Other languages will be mispronounced.', 'warn'),
    note('Uses the Kokoro-82M AI voice model (Apache-2.0). It downloads from the Hugging Face hub the first time (92 MB, or 326 MB for full precision), plus about 4 MB of pronunciation data from this site, and is then cached by your browser. Your text never leaves your device.'),
    h('div', { class: 'run-row' }, runBtn, previewBtn, stopBtn),
    status.el, live);

  root.append(h('div', { class: 'ai-tts' }, h('div', { class: 'card stack' }, field('Text', text), count), opts), out);

  function stopAudio() {
    sources.forEach((x) => { try { x.stop(); } catch { /* ignore */ } });
    sources = [];
  }

  function cancel() {
    if (worker) { worker.terminate(); worker = null; }
    stopAudio();
    stopBtn.hidden = true;
    runBtn.disabled = previewBtn.disabled = false;
    live.hidden = true;
    status.clear();
  }

  function playChunk(audio) {
    if (!ctx) return;
    const buf = ctx.createBuffer(1, audio.length, SR);
    buf.copyToChannel(audio, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    nextT = Math.max(nextT, ctx.currentTime + 0.05);
    src.start(nextT);
    nextT += buf.duration;
    sources.push(src);
    src.onended = () => { sources = sources.filter((x) => x !== src); };
  }

  async function start(input, isPreview = false) {
    const chunks = chunkText(input);
    if (!chunks.length) { status.error('Type some text to turn into speech first.'); return; }
    if (input.length > MAX_CHARS) { status.error(`That's ${input.length.toLocaleString()} characters. The limit is ${MAX_CHARS.toLocaleString()} per run. Split your text into smaller pieces.`); return; }
    cancel();
    runBtn.disabled = previewBtn.disabled = true;
    stopBtn.hidden = false;
    if (!isPreview) out.replaceChildren();
    // Created inside the click so the browser allows playback while we generate.
    try { ctx ||= new AudioContext({ sampleRate: SR }); if (ctx.state === 'suspended') await ctx.resume(); } catch { ctx = null; }
    nextT = 0;
    const parts = [];
    let doneAt = null;
    try {
      if (!worker) worker = new Worker(new URL('./_ai-tts-worker.mjs', import.meta.url), { type: 'module' });
      const t0 = performance.now();
      await new Promise((resolve, reject) => {
        worker.onmessage = ({ data: m }) => {
          if (m.type === 'download') status.busy(`Downloading voice model... ${formatBytes(m.loaded)}${m.total ? ` of ${formatBytes(m.total)}` : ''}`, m.total ? m.loaded / m.total : null);
          else if (m.type === 'status') status.busy(m.text);
          else if (m.type === 'chunk') {
            parts.push(m.audio);
            playChunk(m.audio);
            status.busy(isPreview ? 'Playing preview...' : `Generating speech... part ${m.index + 1} of ${m.total}`, (m.index + 1) / m.total);
            if (!isPreview) {
              live.hidden = false;
              live.replaceChildren(h('strong', {}, 'Now generating'), h('mark', {}, chunks[Math.min(m.index + 1, chunks.length - 1)]));
            }
          } else if (m.type === 'done') { doneAt = performance.now(); resolve(); }
          else if (m.type === 'error') reject(new Error(m.message));
          else if (m.type === 'cancelled') reject(new Error('Cancelled.'));
        };
        worker.onerror = (e) => reject(new Error(e.message || 'The voice engine failed to start.'));
        worker.postMessage({ type: 'run', chunks, voice: s.voice, speed: s.speed, dtype: s.dtype, pause: s.pause });
      });
      live.hidden = true;
      if (isPreview) {
        status.clear();
        stopBtn.hidden = !sources.length;
        return;
      }
      let n = 0;
      for (const p of parts) n += p.length;
      const all = new Float32Array(n);
      let o = 0;
      for (const p of parts) { all.set(p, o); o += p.length; }
      const duration = n / SR;
      status.busy('Saving...');
      const wav = encodeWav([all], SR);
      const { blob: mp3 } = await encodeFrom(wav, 'mp3', { bitrate: 128, status, duration, label: 'Encoding MP3' });
      status.clear();
      const v = VOICES.find((x) => x[0] === s.voice);
      const name = `speech-${v[1].split(' ')[0].toLowerCase()}`;
      const secs = ((doneAt - t0) / 1000).toFixed(1);
      out.replaceChildren(results([
        { name: `${name}.mp3`, blob: mp3, note: `MP3 · ${formatTime(duration)}` },
        { name: `${name}.wav`, blob: wav, note: `WAV 24 kHz mono · ${formatTime(duration)}` },
      ], { zipName: `${name}.zip`, title: `Speech ready: ${formatTime(duration)} generated in ${secs} s` }));
      stopBtn.hidden = !sources.length;
    } catch (e) {
      console.warn(e);
      live.hidden = true;
      stopAudio();
      stopBtn.hidden = true;
      if (worker) { worker.terminate(); worker = null; }
      const m = errorMessage(e);
      if (m === 'Cancelled.') status.clear();
      else status.error(/fetch|network|Failed to load|404/i.test(m) ? `Could not download the voice model. Check your internet connection and try again. (${m})` : m);
    } finally {
      runBtn.disabled = previewBtn.disabled = false;
    }
  }

  return () => { if (worker) worker.terminate(); stopAudio(); if (ctx) ctx.close().catch(() => {}); };
}
