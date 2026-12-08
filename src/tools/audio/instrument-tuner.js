import { h, field, select, numberInput, button, icon } from '../../ui.js';
import './_media3-common.js';
import { detectPitch, noteFromFreq, noteToMidi, midiToFreq, centsBetween, NOTE_NAMES } from './_media3-dsp.mjs';

export const INSTRUMENTS = [
  ['chromatic', 'Chromatic (any note)', []],
  ['guitar', 'Guitar (standard)', ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  ['guitar-dropd', 'Guitar (drop D)', ['D2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  ['guitar-dadgad', 'Guitar (DADGAD)', ['D2', 'A2', 'D3', 'G3', 'A3', 'D4']],
  ['guitar-eb', 'Guitar (half step down)', ['D#2', 'G#2', 'C#3', 'F#3', 'A#3', 'D#4']],
  ['guitar-openg', 'Guitar (open G)', ['D2', 'G2', 'D3', 'G3', 'B3', 'D4']],
  ['guitar7', '7-string guitar', ['B1', 'E2', 'A2', 'D3', 'G3', 'B3', 'E4']],
  ['bass', 'Bass (4-string)', ['E1', 'A1', 'D2', 'G2']],
  ['bass5', 'Bass (5-string)', ['B0', 'E1', 'A1', 'D2', 'G2']],
  ['ukulele', 'Ukulele (GCEA)', ['G4', 'C4', 'E4', 'A4']],
  ['ukulele-bari', 'Baritone ukulele', ['D3', 'G3', 'B3', 'E4']],
  ['violin', 'Violin', ['G3', 'D4', 'A4', 'E5']],
  ['viola', 'Viola', ['C3', 'G3', 'D4', 'A4']],
  ['cello', 'Cello', ['C2', 'G2', 'D3', 'A3']],
  ['double-bass', 'Double bass', ['E1', 'A1', 'D2', 'G2']],
  ['mandolin', 'Mandolin', ['G3', 'D4', 'A4', 'E5']],
  ['banjo', 'Banjo (5-string)', ['G4', 'D3', 'G3', 'B3', 'D4']],
];
const pretty = (n) => n.replace('#', '♯').replace(/b(?=\d)/, '♭');
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

export async function mount(root) {
  const s = { inst: 'guitar', a4: 440, target: null /* midi, or null = automatic */ };
  let ctx = null, stream = null, analyser = null, timer = 0, toneStop = null;
  const buf = new Float32Array(8192);
  let recent = [];
  let lastSeen = 0;

  const noteOut = h('div', { class: 'm3-big', 'data-note': '' }, '–');
  const freqOut = h('div', { class: 'field-hint mono', 'data-freq': '' }, 'Start the tuner and play one string');
  const centsOut = h('div', { style: { fontWeight: '700', fontVariantNumeric: 'tabular-nums' }, 'data-cents': '' }, '');
  const pin = h('div', { class: 'pin' });
  const needle = h('div', { class: 'm3-needle', role: 'meter', 'aria-label': 'Tuning offset in cents', 'aria-valuemin': -50, 'aria-valuemax': 50 }, h('div', { class: 'zone' }), h('div', { class: 'mid' }), pin);
  const level = h('div', {});
  const stringsEl = h('div', { class: 'm3-strings' });
  const hint = h('p', { class: 'note', hidden: true });

  function strings() { const i = INSTRUMENTS.find((x) => x[0] === s.inst); return i ? i[2] : []; }
  function drawStrings() {
    const list = strings();
    stringsEl.replaceChildren(...list.map((n) => {
      const midi = noteToMidi(n);
      return h('button', { type: 'button', class: 'btn btn-secondary' + (s.target === midi ? ' on' : ''), 'data-midi': midi, title: `Play ${pretty(n)} (${midiToFreq(midi, s.a4).toFixed(2)} Hz) and tune to it`,
        onclick: () => { s.target = s.target === midi ? null : midi; drawStrings(); if (s.target != null) playTone(midiToFreq(midi, s.a4)); } }, pretty(n));
    }));
    stringsEl.hidden = !list.length;
  }
  drawStrings();

  function playTone(freq) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!ctx) ctx = new AC();
    ctx.resume();
    if (toneStop) toneStop();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 2.3);
    toneStop = () => { try { o.stop(); } catch { /* already stopped */ } toneStop = null; };
  }

  function show(freq) {
    let name, octave, cents, targetHz;
    if (s.target != null) {
      targetHz = midiToFreq(s.target, s.a4);
      cents = centsBetween(freq, targetHz);
      name = NOTE_NAMES[((s.target % 12) + 12) % 12]; octave = Math.floor(s.target / 12) - 1;
    } else {
      const list = strings();
      if (list.length) {
        // Nearest string of the chosen instrument.
        let best = null;
        for (const n of list) { const m = noteToMidi(n); const c = centsBetween(freq, midiToFreq(m, s.a4)); if (!best || Math.abs(c) < Math.abs(best.c)) best = { m, c }; }
        if (Math.abs(best.c) <= 250) { cents = best.c; name = NOTE_NAMES[best.m % 12]; octave = Math.floor(best.m / 12) - 1; targetHz = midiToFreq(best.m, s.a4); [...stringsEl.children].forEach((b) => b.classList.toggle('on', +b.dataset.midi === best.m)); }
      }
      if (name == null) { const n = noteFromFreq(freq, s.a4); name = n.name; octave = n.octave; cents = n.cents; targetHz = n.target; }
    }
    noteOut.replaceChildren(name, h('sub', { style: { fontSize: '45%' } }, String(octave)));
    noteOut.dataset.note = `${name}${octave}`;
    freqOut.textContent = `${freq.toFixed(2)} Hz · target ${targetHz.toFixed(2)} Hz`;
    freqOut.dataset.freq = freq.toFixed(3);
    const c = Math.max(-50, Math.min(50, cents));
    pin.style.left = `${50 + c}%`;
    const inTune = Math.abs(cents) <= 5;
    pin.className = `pin ${inTune ? 'ok' : 'off'}`;
    needle.setAttribute('aria-valuenow', cents.toFixed(1));
    centsOut.dataset.cents = cents.toFixed(2);
    centsOut.textContent = inTune ? 'In tune' : `${Math.abs(cents).toFixed(0)} cents ${cents < 0 ? 'flat — tune up' : 'sharp — tune down'}`;
  }

  function poll() {
    analyser.getFloatTimeDomainData(buf);
    const r = detectPitch(buf, ctx.sampleRate, { fmin: 25, fmax: 2100 });
    let rms = 0;
    for (let i = 0; i < 2048; i++) rms += buf[i] * buf[i];
    level.style.width = `${Math.min(100, Math.sqrt(rms / 2048) * 400)}%`;
    const now = performance.now();
    if (r && r.clarity > 0.8) {
      recent.push(r.freq);
      if (recent.length > 5) recent.shift();
      // Ignore a jump until it repeats (kills octave blips while a note starts).
      const med = median(recent);
      if (Math.abs(centsBetween(r.freq, med)) < 60 || recent.length < 3) { show(med); lastSeen = now; }
    } else if (now - lastSeen > 1500) { recent = []; pin.className = 'pin'; }
  }

  const startBtn = button('Start tuner', () => toggle(), { iconName: 'Mic', class: 'btn btn-primary btn-lg' });
  async function toggle() {
    if (stream) { stop(); return; }
    hint.hidden = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the microphone here (it needs a secure https:// page).');
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx) ctx = new AC();
      await ctx.resume();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 8192;
      ctx.createMediaStreamSource(stream).connect(analyser);
      timer = setInterval(poll, 50);
      startBtn.replaceChildren(icon('Square', 18), 'Stop tuner');
    } catch (e) {
      stream = null;
      hint.hidden = false;
      hint.textContent = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'Microphone access was blocked. Allow the microphone for this site in your browser\'s address bar, then press Start again.'
        : e && e.name === 'NotFoundError' ? 'No microphone was found. Plug one in and try again.' : (e && e.message) || 'Could not open the microphone.';
    }
  }
  function stop() {
    clearInterval(timer);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; analyser = null; recent = [];
    startBtn.replaceChildren(icon('Mic', 18), 'Start tuner');
    level.style.width = '0';
  }

  root.append(h('div', { class: 'm3-two' },
    h('div', { class: 'card stack' },
      h('div', { class: 'm3-center' }, noteOut, centsOut, freqOut),
      needle,
      h('div', { class: 'm3-ticks' }, h('span', {}, '−50 flat'), h('span', {}, '0'), h('span', {}, '+50 sharp')),
      h('div', { class: 'm3-meter', title: 'Input level' }, level),
      h('div', { class: 'run-row' }, startBtn),
      hint),
    h('div', { class: 'card stack' },
      field('Instrument', select(INSTRUMENTS.map(([v, l]) => [v, l]), s.inst, (v) => { s.inst = v; s.target = null; drawStrings(); })),
      stringsEl,
      h('p', { class: 'field-hint' }, 'The tuner finds the nearest string by itself. Click a string to lock onto it and hear the reference tone; click it again to go back to automatic.'),
      field('Reference pitch A4 (Hz)', numberInput(s.a4, { min: 415, max: 466, step: 1, onChange: (v) => { if (v >= 415 && v <= 466) { s.a4 = v; drawStrings(); } } }), 'Standard is 440 Hz. Orchestras often use 442; baroque pitch is 415.'),
      h('p', { class: 'field-hint' }, 'The sound is analysed on your device and never recorded or sent anywhere.'))));

  return () => { stop(); if (toneStop) toneStop(); if (ctx) ctx.close().catch(() => {}); };
}
