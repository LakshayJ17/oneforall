import { h, field, select, slider, numberInput, checkbox, button, icon } from '../../ui.js';
import './_media3-common.js';
import { Metronome, SOUNDS } from './_media3-metronome.mjs';

const TEMPO_NAMES = [[40, 'Grave'], [60, 'Largo'], [66, 'Larghetto'], [76, 'Adagio'], [108, 'Andante'], [120, 'Moderato'], [156, 'Allegro'], [176, 'Vivace'], [200, 'Presto'], [999, 'Prestissimo']];
const tempoName = (bpm) => TEMPO_NAMES.find(([max]) => bpm < max)[1];
const SIGS = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8', '1/4'];
const defaultLevels = (sig) => {
  const [n, d] = sig.split('/').map(Number);
  // Compound meters (6/8, 9/8, 12/8) accent every third eighth note.
  return Array.from({ length: n }, (_, i) => (i === 0 ? 2 : d === 8 && n % 3 === 0 && i % 3 === 0 ? 2 : 1));
};

export async function mount(root) {
  const s = { bpm: 120, sig: '4/4', subdivision: 1, sound: 'beep', volume: 0.8, trainer: { on: false, step: 5, bars: 4, max: 180 } };
  s.levels = defaultLevels(s.sig);
  let ctx = null;
  let metro = null;
  let raf = 0;

  const bpmOut = h('div', { class: 'm3-big', 'aria-live': 'off' }, String(s.bpm));
  const nameOut = h('div', { class: 'field-hint' }, tempoName(s.bpm));
  const beatsEl = h('div', { class: 'm3-beats', role: 'group', 'aria-label': 'Beats: click a beat to cycle accent, normal, silent' });
  const bpmSlider = h('input', { type: 'range', class: 'slider', min: 20, max: 300, step: 1, value: s.bpm, 'aria-label': 'Tempo in beats per minute', oninput: (e) => setBpm(e.target.valueAsNumber) });
  const bpmNum = numberInput(s.bpm, { min: 20, max: 300, step: 1, 'aria-label': 'Tempo (BPM)', onChange: (v) => { if (v >= 20 && v <= 300) setBpm(v, true); } });

  function setBpm(v, fromNum) {
    s.bpm = Math.round(Math.min(300, Math.max(20, v)));
    bpmOut.textContent = String(s.bpm);
    nameOut.textContent = tempoName(s.bpm);
    bpmSlider.value = s.bpm;
    if (!fromNum) bpmNum.value = s.bpm;
    if (metro) metro.o.bpm = s.bpm;
  }
  function drawBeats() {
    beatsEl.replaceChildren(...s.levels.map((lv, i) => h('button', { type: 'button', class: `m3-beat${lv === 2 ? ' accent' : lv === 0 ? ' mute' : ''}`, title: `Beat ${i + 1}: ${lv === 2 ? 'accent' : lv === 1 ? 'normal' : 'silent'}`, 'aria-label': `Beat ${i + 1}: ${lv === 2 ? 'accent' : lv === 1 ? 'normal' : 'silent'}`,
      onclick: () => { s.levels[i] = (s.levels[i] + 2) % 3; if (metro) metro.o.levels = s.levels; drawBeats(); } })));
  }
  drawBeats();

  const startBtn = button('Start', () => toggle(), { iconName: 'Play', class: 'btn btn-primary btn-lg' });
  const setStartLabel = (on) => { startBtn.replaceChildren(icon(on ? 'Square' : 'Play', 18), on ? 'Stop' : 'Start'); };

  function toggle() {
    if (metro && metro.running) { metro.stop(); cancelAnimationFrame(raf); setStartLabel(false); [...beatsEl.children].forEach((b) => b.classList.remove('on')); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { nameOut.textContent = 'Your browser does not support the Web Audio API.'; return; }
    if (!ctx) ctx = new AC();
    ctx.resume();
    if (!metro) { metro = new Metronome(ctx, {}); metro.onBpm = (b) => setBpm(b); }
    Object.assign(metro.o, { bpm: s.bpm, beats: s.levels.length, subdivision: s.subdivision, levels: s.levels, sound: s.sound, volume: s.volume, trainer: s.trainer });
    metro.start();
    setStartLabel(true);
    const frame = () => {
      for (const ev of metro.due()) if (ev.sub === 0) [...beatsEl.children].forEach((b, i) => b.classList.toggle('on', i === ev.beat));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // Tap tempo: average of the recent intervals; a pause of 2 s starts over.
  let taps = [];
  const tapBtn = button('Tap tempo', () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now);
    if (taps.length > 8) taps.shift();
    if (taps.length >= 2) setBpm(60000 / ((taps[taps.length - 1] - taps[0]) / (taps.length - 1)));
  }, { variant: 'secondary', iconName: 'Hand' });

  const nudge = (d) => button(d > 0 ? `+${d}` : String(d), () => setBpm(s.bpm + d), { variant: 'secondary', class: 'btn btn-secondary btn-sm', 'aria-label': `${d > 0 ? 'Increase' : 'Decrease'} tempo by ${Math.abs(d)}` });
  const tr = s.trainer;
  const trainerBox = h('div', { class: 'grid3' },
    field('Add (BPM)', numberInput(tr.step, { min: 1, max: 50, onChange: (v) => { if (v > 0) tr.step = v; } })),
    field('Every (bars)', numberInput(tr.bars, { min: 1, max: 64, onChange: (v) => { if (v > 0) tr.bars = Math.round(v); } })),
    field('Until (BPM)', numberInput(tr.max, { min: 20, max: 300, onChange: (v) => { if (v >= 20) tr.max = Math.min(300, v); } })));
  trainerBox.hidden = true;

  const onKey = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLButtonElement) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.key === 't' || e.key === 'T') tapBtn.click();
  };
  document.addEventListener('keydown', onKey);

  root.append(h('div', { class: 'm3-two' },
    h('div', { class: 'card stack' },
      h('div', { class: 'm3-center' }, bpmOut, h('div', { class: 'field-hint' }, 'beats per minute'), nameOut, beatsEl),
      h('div', { class: 'm3-row' }, nudge(-5), nudge(-1), h('div', { class: 'm3-grow' }, bpmSlider), nudge(1), nudge(5)),
      h('div', { class: 'run-row' }, startBtn, tapBtn),
      h('p', { class: 'field-hint' }, 'Space starts and stops, T taps the tempo. Click a beat circle to make it accented, normal or silent.')),
    h('div', { class: 'card stack' },
      h('div', { class: 'grid2' },
        field('Tempo (BPM)', bpmNum),
        field('Time signature', select(SIGS, s.sig, (v) => { s.sig = v; s.levels = defaultLevels(v); if (metro) { metro.o.beats = s.levels.length; metro.o.levels = s.levels; } drawBeats(); }))),
      h('div', { class: 'grid2' },
        field('Subdivision', select([[1, 'None'], [2, 'Eighths (2 per beat)'], [3, 'Triplets (3 per beat)'], [4, 'Sixteenths (4 per beat)']], s.subdivision, (v) => { s.subdivision = +v; if (metro) metro.o.subdivision = s.subdivision; })),
        field('Sound', select(SOUNDS, s.sound, (v) => { s.sound = v; if (metro) metro.o.sound = v; }))),
      field('Volume', slider(Math.round(s.volume * 100), { min: 0, max: 100, format: (v) => `${v}%`, onChange: (v) => { s.volume = v / 100; if (metro) metro.o.volume = s.volume; } })),
      checkbox('Tempo trainer: speed up automatically', tr.on, (v) => { tr.on = v; trainerBox.hidden = !v; }),
      trainerBox)));

  return () => {
    document.removeEventListener('keydown', onKey);
    cancelAnimationFrame(raf);
    if (metro) metro.stop();
    if (ctx) ctx.close().catch(() => {});
  };
}
