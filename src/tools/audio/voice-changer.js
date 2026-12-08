import { h, field, slider, segmented, button, icon, dropzone, createStatus, results, errorMessage, formatTime, baseName } from '../../ui.js';
import { MEDIA_ACCEPT } from '../video/_media-common.js';
import { decodeAudio, encodeWav, encodeFrom, yieldUI } from './_audio2-common.js';
import { chips } from './_media3-common.js';
import { voiceEffect, VOICE_PRESETS, PRESET_PITCH } from './_media3-dsp.mjs';

const MAX_SECONDS = 20 * 60;
const PREVIEW_SECONDS = 8;
const AMOUNT_PRESETS = new Set(['robot', 'telephone', 'radio', 'echo', 'cave', 'alien', 'megaphone']);

export async function mount(root) {
  const s = { preset: 'deep', semitones: -5, formant: -2, amount: 0.5, fmt: 'mp3' };
  let source = null; // { buffer: AudioBuffer, name, url }
  let rec = null;    // { recorder, stream, chunks, t0, timer }
  let previewUrl = null;
  const status = createStatus();
  const work = h('div', { class: 'stack' });
  const out = h('div', {});

  const recBtn = button('Record your voice', () => toggleRec(), { variant: 'secondary', iconName: 'Mic' });
  const recInfo = h('span', { class: 'field-hint' }, 'or record straight from your microphone');
  const dz = dropzone({ accept: MEDIA_ACCEPT, label: 'Choose a voice recording', hint: 'MP3, WAV, M4A, OGG or a video file. Up to 20 minutes.', onFiles: ([f]) => load(f) });
  const start = h('div', { class: 'stack' }, dz, h('div', { class: 'm3-row' }, recBtn, recInfo));
  root.append(h('div', { class: 'tool-work' }, start, work, status.el, out));

  async function toggleRec() {
    if (rec) { rec.recorder.stop(); return; }
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('This browser cannot record audio here.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      const t0 = performance.now();
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        clearInterval(rec.timer);
        stream.getTracks().forEach((t) => t.stop());
        rec = null;
        recBtn.replaceChildren(icon('Mic', 18), 'Record your voice');
        recInfo.textContent = 'or record straight from your microphone';
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size) load(new File([blob], 'recording.webm', { type: blob.type }));
      };
      rec = { recorder, stream, timer: setInterval(() => { recInfo.textContent = `Recording... ${formatTime((performance.now() - t0) / 1000)}`; }, 250) };
      recorder.start();
      recBtn.replaceChildren(icon('Square', 18), 'Stop recording');
      recInfo.textContent = 'Recording... 0:00';
    } catch (e) {
      status.error(e && e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it for this site in the address bar and try again.' : errorMessage(e));
    }
  }

  async function load(file) {
    status.busy('Reading audio...');
    out.replaceChildren();
    try {
      const buffer = await decodeAudio(file, (x) => status.busy(x));
      if (buffer.duration > MAX_SECONDS) throw new Error(`This recording is ${formatTime(buffer.duration)} long. The voice changer handles up to 20 minutes. Trim it first with Trim Audio.`);
      if (source) URL.revokeObjectURL(source.url);
      source = { buffer, name: file.name, url: URL.createObjectURL(file) };
      status.clear();
      render();
    } catch (e) { status.error(errorMessage(e)); }
  }

  /** Run the effect over all (max 2) channels; returns { channels, sampleRate }. */
  async function process(seconds, onProgress) {
    const b = source.buffer;
    const n = seconds ? Math.min(b.length, Math.round(seconds * b.sampleRate)) : b.length;
    const nCh = Math.min(2, b.numberOfChannels);
    const chans = [];
    for (let c = 0; c < nCh; c++) {
      let seed = 12345; // same noise on both channels keeps the stereo image stable
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      chans.push(await voiceEffect(b.getChannelData(c).subarray(0, n), b.sampleRate, { preset: s.preset, semitones: s.semitones, formant: s.formant, amount: s.amount, rand,
        pause: async (f) => { onProgress && onProgress((c + (f || 0)) / nCh); await yieldUI(); } }));
      await yieldUI();
    }
    const len = Math.max(...chans.map((c) => c.length));
    return { channels: chans.map((c) => (c.length === len ? c : (() => { const o = new Float32Array(len); o.set(c); return o; })())), sampleRate: b.sampleRate };
  }

  function render() {
    start.hidden = true;
    const pitchS = slider(s.semitones, { min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v} semitones`, onChange: (v) => { s.semitones = v; } });
    const formS = slider(s.formant, { min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v}`, onChange: (v) => { s.formant = v; } });
    const amtField = field('Effect strength', slider(Math.round(s.amount * 100), { min: 0, max: 100, format: (v) => `${v}%`, onChange: (v) => { s.amount = v / 100; } }));
    amtField.hidden = !AMOUNT_PRESETS.has(s.preset);
    const setSlider = (wrap, v) => { const r = wrap.querySelector('input'); r.value = v; r.dispatchEvent(new Event('input')); };
    const presetChips = chips(VOICE_PRESETS.map(([v, l]) => [v, l]), s.preset, (v) => {
      s.preset = v;
      const p = PRESET_PITCH[v] || [0, 0];
      setSlider(pitchS, p[0]); setSlider(formS, p[1]);
      amtField.hidden = !AMOUNT_PRESETS.has(v);
    });
    const prevAudio = h('audio', { controls: true, hidden: true, class: 'mt-audio', 'data-preview': '1' });
    const prevBtn = button(`Preview ${PREVIEW_SECONDS} seconds`, async () => {
      prevBtn.disabled = true;
      status.busy('Rendering preview...');
      try {
        const r = await process(PREVIEW_SECONDS);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(encodeWav(r.channels, r.sampleRate));
        prevAudio.src = previewUrl; prevAudio.hidden = false;
        status.clear();
        prevAudio.play().catch(() => {});
      } catch (e) { status.error(errorMessage(e)); } finally { prevBtn.disabled = false; }
    }, { variant: 'secondary', iconName: 'Headphones' });
    const runBtn = button('Change voice', async () => {
      runBtn.disabled = true;
      out.replaceChildren();
      const t0 = performance.now();
      try {
        status.busy('Changing the voice...', 0);
        const r = await process(0, (p) => status.progress(p, `Changing the voice... ${Math.round(p * 100)}%`));
        const wav = encodeWav(r.channels, r.sampleRate);
        const enc = await encodeFrom(wav, s.fmt, { bitrate: 192, status, duration: r.channels[0].length / r.sampleRate });
        status.clear();
        const label = (VOICE_PRESETS.find((p) => p[0] === s.preset) || [0, 'voice'])[1].toLowerCase().replace(/[^a-z]+/g, '-');
        const el = results([{ name: `${baseName(source.name)}-${s.preset === 'none' ? 'voice' : label}.${enc.ext}`, blob: enc.blob, note: `${formatTime(r.channels[0].length / r.sampleRate)} · pitch ${s.semitones > 0 ? '+' : ''}${s.semitones}` }], { onReset: reset });
        el.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s. Processed entirely on your device.`));
        out.replaceChildren(el);
      } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { runBtn.disabled = false; }
    }, { iconName: 'Zap', class: 'btn btn-primary btn-lg' });

    work.replaceChildren(h('div', { class: 'work-grid' },
      h('div', { class: 'card stack' },
        h('div', { class: 'panel-head' }, h('h3', {}, source.name), button('Change recording', reset, { variant: 'ghost', iconName: 'RefreshCw' })),
        h('audio', { controls: true, src: source.url, class: 'mt-audio' }),
        h('div', { class: 'mt-info' }, `${formatTime(source.buffer.duration)} · ${source.buffer.sampleRate / 1000} kHz · ${source.buffer.numberOfChannels > 1 ? 'stereo' : 'mono'}`),
        h('div', { class: 'm3-row' }, prevBtn, h('span', { class: 'field-hint m3-grow' }, 'Hear the start of the recording with the current settings.')),
        prevAudio),
      h('div', { class: 'card stack' },
        field('Voice', presetChips.el),
        field('Pitch', pitchS, 'Changes how high or low the voice is. The length stays the same.'),
        field('Voice character (formant)', formS, '0 keeps the natural mouth shape. Move it with the pitch for a cartoon chipmunk or giant.'),
        amtField,
        field('Save as', segmented([['mp3', 'MP3'], ['wav', 'WAV'], ['m4a', 'M4A'], ['ogg', 'OGG']], s.fmt, (v) => { s.fmt = v; })),
        h('div', { class: 'run-row' }, runBtn))));
  }

  function reset() {
    if (source) URL.revokeObjectURL(source.url);
    source = null;
    work.replaceChildren(); out.replaceChildren(); status.clear();
    start.hidden = false;
  }

  return () => {
    if (rec) { try { rec.recorder.stop(); } catch { /* ignore */ } rec.stream.getTracks().forEach((t) => t.stop()); clearInterval(rec.timer); }
    if (source) URL.revokeObjectURL(source.url);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  };
}
