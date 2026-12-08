import { h, select, field, slider, button } from '../../ui.js';
import { head, textarea, loadTextFile, kids } from '../dev/_dev-common.js';

const SAMPLE = 'Welcome to OneForAll. This text is read aloud by your device\'s built-in voices. Pick a voice, adjust the speed and pitch, and press Play.';
const MAX_CHUNK = 220; // long utterances get cut off in some browsers, so speak sentence-sized chunks

/** Split text into chunks of whole sentences (or words) no longer than max, remembering offsets. */
export function chunkText(text, max = MAX_CHUNK) {
  const out = [];
  const re = /[^.!?。！？\n]+[.!?。！？]*[\s]*|\n+/g;
  let m;
  let cur = ''; let curStart = 0;
  const flush = () => { if (cur.trim()) out.push({ text: cur, start: curStart }); cur = ''; };
  while ((m = re.exec(text))) {
    const s = m[0];
    if (cur && cur.length + s.length > max) flush();
    if (!cur) curStart = m.index;
    if (s.length > max) {
      // A single very long sentence: break at spaces.
      let i = 0;
      while (i < s.length) {
        let end = Math.min(s.length, i + max);
        if (end < s.length) { const sp = s.lastIndexOf(' ', end); if (sp > i) end = sp + 1; }
        out.push({ text: s.slice(i, end), start: m.index + i });
        i = end;
      }
      cur = '';
      continue;
    }
    cur += s;
  }
  flush();
  return out;
}

export async function mount(root) {
  const synth = window.speechSynthesis;
  if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') {
    root.append(h('div', { class: 'status', 'data-kind': 'error' }, 'Your browser does not support text to speech (the Web Speech API). Try a recent Chrome, Edge, Safari or Firefox.'));
    return undefined;
  }
  const st = { voice: '', rate: 1, pitch: 1, volume: 1, lang: 'all' };
  const ta = textarea({ class: 'textarea prose', style: { minHeight: '200px' }, 'aria-label': 'Text to read' });
  ta.value = SAMPLE;
  const reader = h('div', { class: 'dv-out prose dv-tts-text dv-tts-read', hidden: true, 'aria-live': 'off' });
  const voiceSel = h('select', { class: 'input', 'aria-label': 'Voice' });
  const langSel = h('select', { class: 'input', 'aria-label': 'Language filter' });
  const info = h('div', { class: 'dv-muted' });
  const statusEl = h('div', { class: 'dv-muted' });
  let voices = [];
  let chunks = [];
  let idx = 0;
  let playing = false;
  let paused = false;
  let fullText = '';

  function loadVoices() {
    voices = synth.getVoices().slice().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
    const langs = [...new Set(voices.map((v) => v.lang.split('-')[0]))].sort();
    const dn = (() => { try { return new Intl.DisplayNames([navigator.language || 'en'], { type: 'language' }); } catch { return null; } })();
    langSel.replaceChildren(h('option', { value: 'all' }, `All languages (${voices.length} voices)`), ...langs.map((l) => h('option', { value: l, selected: l === st.lang }, `${dn?.of(l) || l} (${l})`)));
    if (st.lang === 'all') {
      // Default to the user's language if voices exist for it.
      const ul = (navigator.language || 'en').split('-')[0];
      if (langs.includes(ul) && !st.voice) { st.lang = ul; langSel.value = ul; }
    }
    renderVoices();
  }
  function renderVoices() {
    const list = voices.filter((v) => st.lang === 'all' || v.lang.split('-')[0] === st.lang);
    voiceSel.replaceChildren(...list.map((v) => h('option', { value: v.voiceURI, selected: v.voiceURI === st.voice || (!st.voice && v.default) },
      `${v.name} (${v.lang})${v.localService ? '' : ' (online)'}${v.default ? ' · default' : ''}`)));
    if (!list.length) voiceSel.append(h('option', { value: '' }, voices.length ? 'No voices for this language' : 'Loading voices...'));
    st.voice = voiceSel.value;
    describeVoice();
  }
  function describeVoice() {
    const v = voices.find((x) => x.voiceURI === st.voice);
    info.textContent = v ? (v.localService ? 'This voice runs on your device.' : 'This voice is provided online by your browser/OS vendor, so the text is sent to their service to be spoken.') : '';
  }
  langSel.addEventListener('change', () => { st.lang = langSel.value; st.voice = ''; renderVoices(); });
  voiceSel.addEventListener('change', () => { st.voice = voiceSel.value; describeVoice(); });
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
  const pollVoices = setInterval(() => { if (synth.getVoices().length !== voices.length) loadVoices(); }, 1000);

  function showReader(hlStart = -1, hlEnd = -1) {
    if (hlStart < 0) { reader.textContent = fullText; return; }
    reader.replaceChildren(fullText.slice(0, hlStart), h('mark', {}, fullText.slice(hlStart, hlEnd)), fullText.slice(hlEnd));
    reader.querySelector('mark')?.scrollIntoView({ block: 'nearest' });
  }

  function speakNext() {
    if (!playing) return;
    if (idx >= chunks.length) { stop(true); return; }
    const c = chunks[idx];
    const u = new SpeechSynthesisUtterance(c.text);
    const v = voices.find((x) => x.voiceURI === st.voice);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = st.rate; u.pitch = st.pitch; u.volume = st.volume;
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return;
      const s = c.start + e.charIndex;
      let len = e.charLength;
      if (!len) { const m = /^\S+/.exec(fullText.slice(s)); len = m ? m[0].length : 1; }
      showReader(s, s + len);
    };
    u.onstart = () => { statusEl.textContent = `Speaking... (${idx + 1}/${chunks.length})`; };
    u.onend = () => { idx++; speakNext(); };
    u.onerror = (e) => {
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      statusEl.textContent = `Speech error: ${e.error || 'unknown'}.`;
      stop(false);
    };
    synth.speak(u);
  }

  function play() {
    if (paused) { synth.resume(); paused = false; playing = true; updateButtons(); statusEl.textContent = 'Speaking...'; return; }
    fullText = ta.value;
    if (!fullText.trim()) { statusEl.textContent = 'Enter some text first.'; return; }
    synth.cancel();
    chunks = chunkText(fullText);
    idx = 0;
    playing = true;
    ta.hidden = true; reader.hidden = false; showReader();
    updateButtons();
    speakNext();
  }
  function pause() { if (!playing) return; synth.pause(); paused = true; playing = false; statusEl.textContent = 'Paused.'; updateButtons(); }
  function stop(finished = false) {
    playing = false; paused = false;
    synth.cancel();
    ta.hidden = false; reader.hidden = true;
    statusEl.textContent = finished ? 'Finished.' : '';
    updateButtons();
  }

  const playBtn = button('Play', play, { iconName: 'Play', class: 'btn btn-primary btn-lg' });
  const pauseBtn = button('Pause', pause, { variant: 'secondary', iconName: 'Pause' });
  const stopBtn = button('Stop', () => stop(false), { variant: 'secondary', iconName: 'Square' });
  function updateButtons() {
    playBtn.lastChild.textContent = paused ? 'Resume' : 'Play';
    playBtn.disabled = playing;
    pauseBtn.disabled = !playing;
    stopBtn.disabled = !playing && !paused;
  }
  updateButtons();

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, head('Text', loadTextFile('.txt,.md,text/plain', (t) => { stop(false); ta.value = t; })), ta, reader,
        h('div', { class: 'dv-opts' }, playBtn, pauseBtn, stopBtn), statusEl),
      h('div', { class: 'dv-card' },
        field('Language', langSel), field('Voice', voiceSel), info,
        field('Speed', slider(st.rate, { min: 0.5, max: 2, step: 0.1, format: (v) => `${v.toFixed(1)}×`, onChange: (v) => { st.rate = v; } })),
        field('Pitch', slider(st.pitch, { min: 0, max: 2, step: 0.1, format: (v) => v.toFixed(1), onChange: (v) => { st.pitch = v; } })),
        field('Volume', slider(st.volume, { min: 0, max: 1, step: 0.05, format: (v) => `${Math.round(v * 100)}%`, onChange: (v) => { st.volume = v; } })),
        h('div', { class: 'dv-muted' }, 'Speed, pitch and voice changes apply from the next sentence.'))),
    h('div', { class: 'note' }, kids(
      'Saving the speech as an audio file is not possible: browsers play Web Speech voices directly and give web pages no access to the audio. ',
      'Available voices depend on your operating system and browser. Voices marked "(online)" are generated by your browser vendor\'s service.'))));
  return () => { clearInterval(pollVoices); synth.removeEventListener?.('voiceschanged', loadVoices); synth.cancel(); };
}
