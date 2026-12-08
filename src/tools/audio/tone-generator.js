import { h, field, segmented, slider, numberInput, select, button, createStatus, results, errorMessage } from '../../ui.js';
import { encodeWav, encodeFrom, note } from './_audio2-common.js';

const SR = 44100;
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteName = (f) => {
  const n = Math.round(12 * Math.log2(f / 440)) + 57;
  const cents = Math.round(1200 * Math.log2(f / (440 * Math.pow(2, (n - 57) / 12))));
  return `${NOTES[((n % 12) + 12) % 12]}${Math.floor(n / 12)}${cents ? ` ${cents > 0 ? '+' : ''}${cents}¢` : ''}`;
};

/** Generate a mono Float32 signal for the settings (no WebAudio needed → exact and testable). */
export function synth(s, sampleRate = SR, { fades = true } = {}) {
  const n = Math.max(1, Math.round(s.duration * sampleRate));
  const x = new Float32Array(n);
  const amp = Math.pow(10, s.volume / 20);
  if (s.kind === 'noise') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, brown = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      let v;
      if (s.noise === 'white') v = w * 0.5;
      else if (s.noise === 'pink') {
        // Paul Kellet's refined pink filter.
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else { brown = (brown + 0.02 * w) / 1.02; v = brown * 3.5; }
      x[i] = v * amp;
    }
  } else {
    const f0 = s.freq;
    const f1 = s.kind === 'sweep' ? s.freqEnd : s.freq;
    const T = s.duration;
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      let f = f0;
      if (s.kind === 'sweep') f = s.sweepLog ? f0 * Math.pow(f1 / f0, t / T) : f0 + (f1 - f0) * (t / T);
      phase += f / sampleRate;
      phase -= Math.floor(phase);
      const p = phase;
      const shape = s.kind === 'sweep' ? 'sine' : s.wave;
      let v;
      if (shape === 'square') v = p < 0.5 ? 1 : -1;
      else if (shape === 'sawtooth') v = 2 * p - 1;
      else if (shape === 'triangle') v = 1 - 4 * Math.abs(p - 0.5);
      else v = Math.sin(2 * Math.PI * p);
      x[i] = v * amp * (shape === 'square' || shape === 'sawtooth' ? 0.7 : 1);
    }
  }
  // 10 ms fades avoid clicks at start/end.
  const fade = fades ? Math.min(Math.floor(sampleRate * 0.01), Math.floor(n / 2)) : 0;
  for (let i = 0; i < fade; i++) { const g = i / fade; x[i] *= g; x[n - 1 - i] *= g; }
  return x;
}

export async function mount(root) {
  const s = { kind: 'tone', wave: 'sine', freq: 440, freqEnd: 2000, sweepLog: true, noise: 'pink', duration: 5, volume: -6, channels: 2, fmt: 'wav' };
  let ac = null;
  let src = null;
  const status = createStatus();
  const out = h('div');
  const freqBig = h('div', { class: 'a2-freq' });
  const noteOut = h('div', { class: 'muted', style: { textAlign: 'center' } });
  const updFreq = () => {
    if (s.kind === 'noise') { freqBig.textContent = `${s.noise[0].toUpperCase()}${s.noise.slice(1)} noise`; noteOut.textContent = ''; return; }
    if (s.kind === 'sweep') { freqBig.textContent = `${s.freq} → ${s.freqEnd} Hz`; noteOut.textContent = s.sweepLog ? 'Logarithmic sweep' : 'Linear sweep'; return; }
    freqBig.textContent = `${s.freq} Hz`; noteOut.textContent = `${noteName(s.freq)} · ${s.wave}`;
  };

  // Frequency: log slider + exact number input kept in sync.
  const toPos = (f) => Math.round((Math.log10(f / 20) / 3) * 1000);
  const fromPos = (p) => Math.round(20 * Math.pow(10, (p / 1000) * 3));
  const freqNum = numberInput(s.freq, { min: 1, max: 22000, step: 1, onChange: (v) => { if (v > 0) { s.freq = v; range.value = toPos(Math.max(20, Math.min(20000, v))); updFreq(); live(); } } });
  const range = h('input', { type: 'range', class: 'slider', min: 0, max: 1000, value: toPos(s.freq), oninput: (e) => { s.freq = fromPos(e.target.valueAsNumber); freqNum.value = s.freq; updFreq(); live(); } });
  const endNum = numberInput(s.freqEnd, { min: 1, max: 22000, step: 1, onChange: (v) => { if (v > 0) { s.freqEnd = v; updFreq(); } } });

  const toneBox = h('div', { class: 'stack' },
    field('Waveform', segmented([['sine', 'Sine'], ['square', 'Square'], ['sawtooth', 'Sawtooth'], ['triangle', 'Triangle']], s.wave, (v) => { s.wave = v; updFreq(); live(); })),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Frequency (Hz)'), h('div', { class: 'a2-row' }, range, h('div', { style: { width: '110px' } }, freqNum))),
    h('div', { class: 'a2-presets' }, [[60, '60 Hz hum'], [100, '100'], [261.63, 'C4'], [440, 'A4 440'], [1000, '1 kHz'], [8000, '8 kHz'], [15000, '15 kHz']].map(([f, l]) =>
      button(l, () => { s.freq = f; freqNum.value = f; sweepStart.value = f; range.value = toPos(f); updFreq(); live(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }))));
  const sweepStart = numberInput(s.freq, { min: 1, max: 22000, onChange: (v) => { if (v > 0) { s.freq = v; freqNum.value = v; range.value = toPos(Math.max(20, Math.min(20000, v))); updFreq(); } } });
  const sweepBox = h('div', { class: 'stack' },
    h('div', { class: 'grid2' }, field('Start frequency (Hz)', sweepStart), field('End frequency (Hz)', endNum)),
    field('Sweep curve', segmented([['log', 'Logarithmic'], ['lin', 'Linear']], 'log', (v) => { s.sweepLog = v === 'log'; updFreq(); })));
  const noiseBox = field('Noise color', segmented([['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown']], s.noise, (v) => { s.noise = v; updFreq(); if (src) play(); }));
  const sync = () => {
    toneBox.hidden = s.kind !== 'tone'; sweepBox.hidden = s.kind !== 'sweep'; noiseBox.hidden = s.kind !== 'noise';
    sweepStart.value = s.freq; freqNum.value = s.freq; range.value = toPos(Math.max(20, Math.min(20000, s.freq)));
    updFreq();
  };

  const playBtn = button('Play', () => (src ? stop() : play()), { variant: 'secondary', iconName: 'Play', class: 'btn btn-secondary btn-lg' });
  function stop() {
    if (src) { try { src.stop(); } catch { /* ignore */ } src = null; }
    playBtn.lastChild.textContent = 'Play';
  }
  function play() {
    stop();
    ac = ac || new AudioContext();
    ac.resume();
    let data;
    if (s.kind === 'tone') {
      // Seamless loop: a whole number of cycles (≈2 s) without fades.
      const cycles = Math.max(1, Math.round(s.freq * 2));
      data = synth({ ...s, duration: cycles / s.freq }, ac.sampleRate, { fades: false });
    } else if (s.kind === 'noise') {
      data = synth({ ...s, duration: 3 }, ac.sampleRate, { fades: false });
    } else {
      data = synth(s, ac.sampleRate);
    }
    const buf = ac.createBuffer(1, data.length, ac.sampleRate);
    buf.copyToChannel(data, 0);
    src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ac.createGain(); g.gain.value = 1;
    src.connect(g).connect(ac.destination);
    src.start();
    playBtn.lastChild.textContent = 'Stop';
  }
  const live = () => { if (src) play(); };

  async function exportFile() {
    status.busy('Generating...');
    out.replaceChildren();
    try {
      if (!(s.duration > 0 && s.duration <= 600)) throw new Error('Duration must be between 0.1 and 600 seconds.');
      if (s.kind !== 'noise' && !(s.freq > 0 && s.freq < SR / 2)) throw new Error(`Frequency must be between 1 and ${SR / 2} Hz.`);
      const x = synth(s, SR);
      const wav = encodeWav(s.channels === 2 ? [x, x] : [x], SR);
      const { blob, ext } = await encodeFrom(wav, s.fmt, { status, duration: s.duration, bitrate: 192 });
      const label = s.kind === 'noise' ? `${s.noise}-noise` : s.kind === 'sweep' ? `sweep-${s.freq}-${s.freqEnd}hz` : `${s.wave}-${s.freq}hz`;
      status.clear();
      out.replaceChildren(results([{ name: `${label}-${s.duration}s.${ext}`, blob }]));
    } catch (e) { status.error(errorMessage(e)); }
  }

  const volS = slider(s.volume, { min: -40, max: 0, step: 1, format: (v) => `${v} dBFS`, onChange: (v) => { s.volume = v; live(); } });
  root.append(h('div', { class: 'a2-tone' },
    h('div', { class: 'card stack' },
      field('Type', segmented([['tone', 'Tone'], ['sweep', 'Sweep'], ['noise', 'Noise']], s.kind, (v) => { s.kind = v; sync(); live(); })),
      toneBox, sweepBox, noiseBox,
      field('Volume', volS),
      note('Start quietly. High volumes and high frequencies can damage hearing and speakers.', 'warn')),
    h('div', { class: 'stack' },
      h('div', { class: 'card stack' }, freqBig, noteOut, playBtn),
      h('div', { class: 'card stack' },
        h('div', { class: 'grid2' },
          field('Duration (s)', numberInput(s.duration, { min: 0.1, max: 600, step: 0.1, onChange: (v) => { s.duration = v; } })),
          field('Channels', select([[2, 'Stereo'], [1, 'Mono']], s.channels, (v) => { s.channels = +v; }))),
        field('Format', select([['wav', 'WAV (lossless)'], ['mp3', 'MP3'], ['flac', 'FLAC'], ['ogg', 'OGG']], s.fmt, (v) => { s.fmt = v; })),
        button('Download audio file', exportFile, { iconName: 'Download', class: 'btn btn-primary btn-lg' }),
        status.el),
      out)));
  sync();
  return () => { stop(); if (ac) ac.close().catch(() => {}); };
}
