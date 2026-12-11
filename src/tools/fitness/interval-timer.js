import { h, checkbox, button } from '../../ui.js';
import { num, card, heading } from '../calc/_calc-ui.js';

const clock = (ms) => {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
};

export async function mount(root) {
  let phase = 'ready', remaining = 0, end = 0, tickId, previousPhase, audio;
  const work = num('Work (seconds)', 30, { min: 1, max: 3600, step: 1, required: true });
  const rest = num('Rest (seconds)', 15, { min: 0, max: 3600, step: 1, required: true });
  const rounds = num('Rounds', 6, { min: 1, max: 200, step: 1, required: true });
  const controls = [work.input, rest.input, rounds.input];
  const face = h('div', { class: 'timer-face', role: 'timer' });
  const stage = h('div', { class: 'calc-h', role: 'status' });
  const summary = h('div', { class: 'calc-sub' });
  let sound = true;
  const soundControl = checkbox('Sound at interval changes', true, (v) => {
    sound = v;
    if (v) enableAudio();
  });
  function enableAudio() {
    if (!sound) return;
    try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume().catch(() => {}); } catch { /* Visual cues still run. */ }
  }
  function cue() {
    if (!sound || audio?.state !== 'running') return;
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.connect(gain); gain.connect(audio.destination);
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
    oscillator.frequency.value = 660;
    oscillator.start(); oscillator.stop(audio.currentTime + 0.2);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  const total = () => 1000 * (work.value * rounds.value + rest.value * (rounds.value - 1));
  const toggle = button('Start', () => {
    if (controls.some((input) => !input.reportValidity())) return;
    enableAudio();
    if (phase === 'running') {
      tick();
      if (phase === 'finished') return;
      remaining = Math.max(0, end - Date.now());
      phase = 'paused';
      clearInterval(tickId);
      stage.textContent = 'Paused · ' + previousPhase;
      toggle.textContent = 'Resume';
      return;
    }
    if (phase !== 'paused') { remaining = total(); previousPhase = null; }
    end = Date.now() + remaining;
    phase = 'running';
    controls.forEach((input) => { input.disabled = true; });
    toggle.textContent = 'Pause';
    tick();
    tickId = setInterval(tick, 150);
  });
  function tick() {
    if (phase !== 'running') return;
    remaining = Math.max(0, end - Date.now());
    if (!remaining) {
      phase = 'finished'; clearInterval(tickId);
      face.textContent = '0:00'; stage.textContent = 'Session complete'; toggle.textContent = 'Start again';
      controls.forEach((input) => { input.disabled = false; }); cue(); return;
    }
    const elapsed = total() - remaining;
    const cycle = (work.value + rest.value) * 1000;
    const inRound = elapsed % cycle;
    const working = inRound < work.value * 1000;
    const label = (working ? 'Work' : 'Rest') + ' · Round ' + (Math.floor(elapsed / cycle) + 1) + ' of ' + rounds.value;
    face.textContent = clock((working ? work.value * 1000 : cycle) - inRound);
    if (label !== previousPhase) { if (previousPhase) cue(); previousPhase = label; }
    if (stage.textContent !== label) stage.textContent = label;
  }
  function reset() {
    phase = 'ready'; clearInterval(tickId);
    controls.forEach((input) => { input.disabled = false; });
    previousPhase = null;
    const valid = controls.every((input) => input.validity.valid);
    face.textContent = valid ? clock(work.value * 1000) : '—';
    stage.textContent = 'Ready';
    summary.textContent = valid ? 'Session length ' + clock(total()) : 'Enter valid work, rest and round values.';
    toggle.textContent = 'Start';
  }
  controls.forEach((input) => input.addEventListener('input', reset));
  root.append(h('div', { class: 'calc' }, card(heading('Intervals'),
    h('div', { class: 'calc-fields three' }, work.el, rest.el, rounds.el), soundControl),
    h('div', { class: 'card timer-center' }, stage, face, summary, h('div', { class: 'calc-actions' }, toggle,
      button('Reset', reset, { variant: 'secondary' })))));
  reset();
  return () => { clearInterval(tickId); audio?.close().catch(() => {}); };
}
