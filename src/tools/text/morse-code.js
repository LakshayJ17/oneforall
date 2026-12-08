import { h, field, numberInput, segmented, button, checkbox, download } from '../../ui.js';
import { textInput, textOutput, split, card, fmt } from './_text-common.js';
import { encodeMorse, decodeMorse, looksLikeMorse, schedule, morseWav, MORSE, PROSIGNS } from './_text-morse.js';

export async function mount(root) {
  let dir = 'encode'; let wpm = 20; let farns = 0; let freq = 600; let volume = 0.7; let light = false;
  let ctx = null; let stopFns = [];
  const flash = h('div', { class: 'tx-flash', 'aria-hidden': 'true' });
  const out = textOutput({ label: 'Morse code', filename: () => (dir === 'encode' ? 'morse.txt' : 'decoded.txt'), short: true });
  const info = h('div', { class: 'dv-muted' });
  const morseNow = () => (dir === 'encode' ? out.text : inp.value);

  const run = () => {
    const v = inp.value;
    if (!v.trim()) { out.set(''); out.setMessage(''); info.textContent = ''; return; }
    if (dir === 'encode') {
      const r = encodeMorse(v); out.set(r.morse);
      out.setMessage(r.unknown.length ? `No Morse code exists for: ${r.unknown.slice(0, 12).join(' ')} (skipped)` : '', r.unknown.length ? 'err' : '');
    } else {
      const r = decodeMorse(v); out.set(r.text);
      out.setMessage(r.unknown.length ? `Not valid Morse: ${[...new Set(r.unknown)].slice(0, 8).join('  ')} (shown as �)` : '', r.unknown.length ? 'err' : '');
    }
    const s = schedule(morseNow(), { wpm, farnsworth: farns });
    info.textContent = s.tones.length ? `${fmt(s.tones.length)} signals · ${s.duration.toFixed(1)} s at ${wpm} WPM${farns && farns < wpm ? ` (spacing at ${farns} WPM)` : ''} · one dot = ${Math.round(s.unit * 1000)} ms` : '';
  };
  const inp = textInput({ label: 'Text', short: true, prose: true, value: 'SOS We need help', onChange: run, stats: false });

  function stop() { stopFns.forEach((f) => f()); stopFns = []; flash.classList.remove('on'); playBtn.lastChild.textContent = 'Play'; }
  async function play() {
    if (stopFns.length) { stop(); return; }
    const s = schedule(morseNow(), { wpm, farnsworth: farns });
    if (!s.tones.length) return;
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume();
    const t0 = ctx.currentTime + 0.08;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.frequency.value = freq; gain.gain.value = 0; osc.connect(gain).connect(ctx.destination);
    const ramp = Math.min(0.005, s.unit / 4);
    for (const { t, d } of s.tones) { gain.gain.setValueAtTime(0, t0 + t); gain.gain.linearRampToValueAtTime(volume, t0 + t + ramp); gain.gain.setValueAtTime(volume, t0 + t + d - ramp); gain.gain.linearRampToValueAtTime(0, t0 + t + d); }
    osc.start(t0); osc.stop(t0 + s.duration + 0.05);
    const timers = [];
    if (light) for (const { t, d } of s.tones) { timers.push(setTimeout(() => flash.classList.add('on'), (t + 0.08) * 1000)); timers.push(setTimeout(() => flash.classList.remove('on'), (t + d + 0.08) * 1000)); }
    timers.push(setTimeout(stop, (s.duration + 0.2) * 1000));
    stopFns = [() => { try { osc.stop(); } catch { /* already stopped */ } osc.disconnect(); gain.disconnect(); }, () => timers.forEach(clearTimeout)];
    playBtn.lastChild.textContent = 'Stop';
  }
  const playBtn = button('Play', play, { iconName: 'Volume2' });
  const wavBtn = button('Download WAV', () => { const m = morseNow(); if (!schedule(m, { wpm }).tones.length) return; const w = morseWav(m, { wpm, farnsworth: farns, freq, volume }); download(new Blob([w.bytes], { type: 'audio/wav' }), 'morse.wav'); }, { variant: 'secondary', iconName: 'Download' });

  const setDir = (v) => {
    if (v === dir) return;
    stop(); const prev = out.text; dir = v;
    inp.el.querySelector('h3').textContent = v === 'encode' ? 'Text' : 'Morse code';
    out.el.querySelector('h3').textContent = v === 'encode' ? 'Morse code' : 'Text';
    if (prev) inp.set(prev); else run();
  };
  const seg = segmented([['encode', 'Text → Morse'], ['decode', 'Morse → Text']], dir, setDir);
  inp.ta.addEventListener('paste', () => setTimeout(() => { if (dir === 'encode' && looksLikeMorse(inp.value)) { seg.querySelectorAll('.seg')[1].click(); } }, 0));
  const num = (label, val, min, max, set, hint) => field(label, numberInput(val, { min, max, onChange: (v) => { if (Number.isFinite(v)) { set(Math.min(max, Math.max(min, v))); run(); } } }), hint);
  const chart = h('details', {}, h('summary', {}, 'Morse code chart'),
    h('div', { class: 'tx-grid', style: { marginTop: '10px' } }, [['Letters', /^[A-Z]$/], ['Digits', /^\d$/], ['Punctuation', /^[^A-Z\dÀ-￿]$/]].map(([title, re]) => h('div', { class: 'tx-item' }, h('div', { class: 'tx-item-name' }, title),
      h('div', { class: 'dv-mono' }, Object.entries(MORSE).filter(([k]) => re.test(k)).map(([k, v]) => `${k} ${v}`).join('   ')))),
    h('div', { class: 'tx-item' }, h('div', { class: 'tx-item-name' }, 'Prosigns (type as <AR>)'), h('div', { class: 'dv-mono' }, Object.entries(PROSIGNS).map(([k, v]) => `<${k}> ${v}`).join('   ')))));
  root.append(h('div', { class: 'tx' }, seg, split(inp.el, out.el),
    card(h('div', { class: 'dv-opts' }, num('Speed (WPM)', wpm, 5, 60, (v) => { wpm = v; }), num('Farnsworth spacing (WPM)', farns, 0, 60, (v) => { farns = v; }, '0 = off. Slower gaps, same letter speed.'), num('Tone (Hz)', freq, 200, 1500, (v) => { freq = v; }), num('Volume (%)', 70, 0, 100, (v) => { volume = v / 100; })),
      h('div', { class: 'tx-row' }, playBtn, wavBtn, checkbox('Also flash a light (rapid flashing)', light, (v) => { light = v; })), flash, info),
    card(chart, h('div', { class: 'dv-muted' }, 'Letters are separated by a space and words by " / ". When decoding, · • * count as dots and – — _ as dashes.'))));
  run();
  return () => { stop(); if (ctx) ctx.close().catch(() => {}); };
}
