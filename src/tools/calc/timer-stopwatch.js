import { h, num, fmt, card, outBox, note, heading, table, csvDownload, button, prefs } from './_calc-ui.js';
import { segmented, checkbox } from '../../ui.js';

const pad = (n, l = 2) => String(n).padStart(l, '0');
export const fmtClock = (ms, cs = false) => {
  const neg = ms < 0; ms = Math.abs(ms);
  const t = cs ? Math.floor(ms / 10) : Math.ceil(ms / 1000) * 100; // countdowns round up so 0:00 shows only when done
  const hh = Math.floor(t / 360000), mm = Math.floor(t / 6000) % 60, ss = Math.floor(t / 100) % 60, c = t % 100;
  return `${neg ? '-' : ''}${hh ? `${hh}:` : ''}${hh ? pad(mm) : mm}:${pad(ss)}${cs ? `.${pad(c)}` : ''}`;
};

/** Ticker that keeps firing in background tabs (worker timers are not throttled); falls back to setInterval. */
function makeTicker(fn) {
  let worker = null, iv = null;
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 200);'], { type: 'text/javascript' }));
    worker = new Worker(url); URL.revokeObjectURL(url);
    worker.onmessage = fn; worker.onerror = () => { worker = null; iv = setInterval(fn, 200); };
  } catch { iv = setInterval(fn, 200); }
  return () => { if (worker) worker.terminate(); if (iv) clearInterval(iv); };
}

export async function mount(root, tool) {
  const baseTitle = document.title;
  let audio = null, sound = prefs.get('timer-sound', true), notify = false, mode = 'timer';
  const hooks = { tick: () => {} };
  const stopTicker = makeTicker(() => hooks.tick());
  const raf = { id: 0 };
  const loop = () => { hooks.tick(); raf.id = requestAnimationFrame(loop); };
  raf.id = requestAnimationFrame(loop);

  const ensureAudio = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { /* no audio */ } };
  function beep(times = 3) {
    if (!sound || !audio) return;
    const t0 = audio.currentTime + 0.02;
    for (let i = 0; i < times; i++) for (const [k, f] of [[0, 880], [0.18, 1175]]) {
      const o = audio.createOscillator(), g = audio.createGain(), t = t0 + i * 0.6 + k;
      o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.18);
    }
  }
  function alertDone(text) {
    beep();
    if (notify && 'Notification' in window && Notification.permission === 'granted') { try { new Notification(text, { tag: 'ofa-timer' }); } catch { /* not allowed here */ } }
  }
  const setTitle = (t) => { document.title = t ? `${t} · ${tool?.name || 'Timer'}` : baseTitle; };

  /* ---------------- Countdown timer ---------------- */
  function timerView() {
    const face = h('div', { class: 'timer-face', role: 'timer', 'aria-live': 'off' }, '5:00');
    const msg = h('div', { class: 'calc-sub', 'aria-live': 'polite' });
    const hh = num('Hours', 0, { min: 0, max: 99, step: 1, onInput: sync }), mm = num('Minutes', 5, { min: 0, max: 5999, step: 1, onInput: sync }), ss = num('Seconds', 0, { min: 0, max: 59999, step: 1, onInput: sync });
    const s = { total: 300000, end: 0, left: 300000, running: false, done: false };
    const startBtn = button('Start', toggle, { iconName: 'Play' });
    const lbl = startBtn.lastChild;
    function sync() { if (s.running) return; s.total = Math.max(0, ((hh.value || 0) * 3600 + (mm.value || 0) * 60 + (ss.value || 0)) * 1000); s.left = s.total; s.done = false; draw(); }
    function draw() { face.textContent = fmtClock(s.left); if (s.running) setTitle(fmtClock(s.left)); }
    function toggle() {
      ensureAudio();
      if (s.running) { s.left = Math.max(0, s.end - Date.now()); s.running = false; lbl.textContent = 'Resume'; setTitle(''); msg.textContent = 'Paused'; return; }
      if (s.left <= 0) { sync(); if (s.total <= 0) { msg.textContent = 'Set a time first.'; return; } }
      s.end = Date.now() + s.left; s.running = true; s.done = false; lbl.textContent = 'Pause';
      msg.textContent = `Ends at ${new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(s.end))}`;
    }
    function reset() { s.running = false; s.done = false; lbl.textContent = 'Start'; msg.textContent = ''; setTitle(''); sync(); }
    hooks.tick = () => {
      if (!s.running) return;
      s.left = s.end - Date.now();
      if (s.left <= 0) { s.left = 0; s.running = false; s.done = true; lbl.textContent = 'Start'; draw(); setTitle("Time's up"); msg.textContent = "Time's up!"; alertDone("Time's up!"); return; }
      draw();
    };
    const preset = (sec, label) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { s.running = false; hh.value = Math.floor(sec / 3600); mm.value = Math.floor(sec / 60) % 60; ss.value = sec % 60; lbl.textContent = 'Start'; msg.textContent = ''; sync(); } }, label);
    sync();
    return h('div', { class: 'card timer-center' }, face, msg,
      h('div', { class: 'calc-actions' }, startBtn, button('Reset', reset, { variant: 'secondary', iconName: 'RotateCcw' })),
      h('div', { class: 'calc-fields three', style: { width: '100%', maxWidth: '420px' } }, hh.el, mm.el, ss.el),
      h('div', { class: 'calc-actions', style: { justifyContent: 'center' } }, preset(60, '1 min'), preset(180, '3 min'), preset(300, '5 min'), preset(600, '10 min'), preset(900, '15 min'), preset(1800, '30 min'), preset(3600, '1 hour')));
  }

  /* ---------------- Stopwatch ---------------- */
  function stopwatchView() {
    const face = h('div', { class: 'timer-face', role: 'timer' }, '0:00.00');
    const s = { start: 0, acc: 0, running: false, laps: [] };
    const lapsBox = outBox('calc-col');
    const startBtn = button('Start', toggle, { iconName: 'Play' });
    const lbl = startBtn.lastChild;
    const lapBtn = button('Lap', lap, { variant: 'secondary', iconName: 'Flag', disabled: true });
    const elapsed = () => s.acc + (s.running ? performance.now() - s.start : 0);
    function toggle() {
      if (s.running) { s.acc = elapsed(); s.running = false; lbl.textContent = 'Resume'; setTitle(''); face.textContent = fmtClock(s.acc, true); }
      else { s.start = performance.now(); s.running = true; lbl.textContent = 'Pause'; }
      lapBtn.disabled = !s.running;
    }
    function lap() { const t = elapsed(); const prev = s.laps.length ? s.laps[0].total : 0; s.laps.unshift({ n: s.laps.length + 1, lap: t - prev, total: t }); drawLaps(); }
    function reset() { s.running = false; s.acc = 0; s.laps = []; lbl.textContent = 'Start'; lapBtn.disabled = true; face.textContent = '0:00.00'; setTitle(''); drawLaps(); }
    function drawLaps() {
      if (!s.laps.length) { lapsBox.set(); return; }
      const times = s.laps.map((l) => l.lap), best = Math.min(...times), worst = Math.max(...times);
      lapsBox.set(h('div', { class: 'panel-head' }, heading(`Laps (${s.laps.length})`), button('CSV', () => csvDownload('laps.csv', ['Lap', 'Lap time', 'Total'], [...s.laps].reverse().map((l) => [l.n, fmtClock(l.lap, true), fmtClock(l.total, true)])), { variant: 'secondary', iconName: 'Download' })),
        table(['Lap', 'Lap time', 'Total'], s.laps.map((l) => [`${l.n}${s.laps.length > 1 && l.lap === best ? ' (fastest)' : s.laps.length > 1 && l.lap === worst ? ' (slowest)' : ''}`, fmtClock(l.lap, true), fmtClock(l.total, true)]), { numeric: [1, 2], maxHeight: 300 }));
    }
    hooks.tick = () => { if (!s.running) return; const t = elapsed(); face.textContent = fmtClock(t, true); setTitle(fmtClock(Math.floor(t / 1000) * 1000, true).slice(0, -3)); };
    return h('div', { class: 'calc-col' }, h('div', { class: 'card timer-center' }, face,
      h('div', { class: 'calc-actions' }, startBtn, lapBtn, button('Reset', reset, { variant: 'secondary', iconName: 'RotateCcw' }))), lapsBox.el);
  }

  /* ---------------- Pomodoro ---------------- */
  function pomodoroView() {
    const cfg = { work: 25, short: 5, long: 15, every: 4, auto: true, ...prefs.get('pomodoro', {}) };
    const face = h('div', { class: 'timer-face', role: 'timer' }, '25:00');
    const phaseEl = h('div', { class: 'calc-h', 'aria-live': 'polite' }, 'Focus');
    const msg = h('div', { class: 'calc-sub' });
    const s = { phase: 'work', left: cfg.work * 60000, end: 0, running: false, done: 0 };
    const NAMES = { work: 'Focus', short: 'Short break', long: 'Long break' };
    const startBtn = button('Start', toggle, { iconName: 'Play' });
    const lbl = startBtn.lastChild;
    const save = () => prefs.set('pomodoro', cfg);
    const draw = () => { face.textContent = fmtClock(s.left); phaseEl.textContent = NAMES[s.phase]; msg.textContent = `Focus sessions completed: ${s.done}. Long break after every ${cfg.every}.`; if (s.running) setTitle(`${fmtClock(s.left)} ${NAMES[s.phase]}`); };
    function setPhase(p, run) { s.phase = p; s.left = cfg[p] * 60000; s.running = !!run; if (run) s.end = Date.now() + s.left; lbl.textContent = run ? 'Pause' : 'Start'; if (!run) setTitle(''); draw(); }
    function next(fromTimer) {
      let p;
      if (s.phase === 'work') { if (fromTimer) s.done += 1; p = s.done > 0 && s.done % cfg.every === 0 ? 'long' : 'short'; } else p = 'work';
      if (fromTimer) alertDone(p === 'work' ? 'Break over: time to focus.' : `Focus session done: take a ${NAMES[p].toLowerCase()}.`);
      setPhase(p, fromTimer && cfg.auto);
    }
    function toggle() {
      ensureAudio();
      if (s.running) { s.left = Math.max(0, s.end - Date.now()); s.running = false; lbl.textContent = 'Resume'; setTitle(''); }
      else { s.end = Date.now() + s.left; s.running = true; lbl.textContent = 'Pause'; }
      draw();
    }
    hooks.tick = () => { if (!s.running) return; s.left = s.end - Date.now(); if (s.left <= 0) next(true); else draw(); };
    const setting = (label, key, min, max) => { const f = num(label, cfg[key], { min, max, step: 1, onInput: () => { const v = Math.floor(f.value); if (v >= min && v <= max) { cfg[key] = v; save(); if (!s.running && key === s.phase) { s.left = v * 60000; } draw(); } } }); return f.el; };
    draw();
    return h('div', { class: 'calc-col' }, h('div', { class: 'card timer-center' }, phaseEl, face, msg,
      h('div', { class: 'calc-actions' }, startBtn, button('Skip', () => next(false), { variant: 'secondary', iconName: 'SkipForward' }), button('Reset', () => { s.done = 0; setPhase('work', false); }, { variant: 'secondary', iconName: 'RotateCcw' }))),
    card(heading('Settings'), h('div', { class: 'calc-fields' }, setting('Focus (minutes)', 'work', 1, 180), setting('Short break (minutes)', 'short', 1, 60), setting('Long break (minutes)', 'long', 1, 120), setting('Long break after', 'every', 2, 12)),
      checkbox('Start the next session automatically', cfg.auto, (v) => { cfg.auto = v; save(); })));
  }

  const body = h('div', {});
  const views = { timer: timerView, stopwatch: stopwatchView, pomodoro: pomodoroView };
  const show = (k) => { mode = k; hooks.tick = () => {}; setTitle(''); body.replaceChildren(views[k]()); };
  const notifyBox = checkbox('Show a notification when time is up', false, async (v) => {
    notify = false;
    if (!v) return;
    if (!('Notification' in window)) { notifyNote.hidden = false; notifyNote.textContent = 'This browser does not support notifications.'; return; }
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    notify = p === 'granted';
    notifyNote.hidden = notify; notifyNote.textContent = 'Notifications are blocked for this site in your browser settings.';
    if (!notify) notifyBox.querySelector('input').checked = false;
  });
  const notifyNote = h('span', { class: 'field-hint', hidden: true });
  root.append(h('div', { class: 'calc' }, segmented([['timer', 'Timer'], ['stopwatch', 'Stopwatch'], ['pomodoro', 'Pomodoro']], mode, show), body,
    card(h('div', { class: 'calc-actions' }, checkbox('Play a sound when time is up', sound, (v) => { sound = v; prefs.set('timer-sound', v); if (v) { ensureAudio(); beep(1); } }), notifyBox), notifyNote),
    note('Timing is based on the clock, so it stays accurate when this tab is in the background or the screen locks. Keep the tab open; leaving this page stops the timer.')));
  show('timer');
  return () => { stopTicker(); cancelAnimationFrame(raf.id); hooks.tick = () => {}; document.title = baseTitle; try { audio && audio.close(); } catch { /* ignore */ } };
}
