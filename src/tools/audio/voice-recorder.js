import { h, icon, field, select, checkbox, button, createStatus, download, formatBytes, errorMessage } from '../../ui.js';
import '../video/_media.css';
import { runJob, audioArgs, fixInfiniteDuration } from '../video/_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

function pickMime() {
  const c = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/mpeg'];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
const extFor = (type) => (type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'm4a' : type.includes('mpeg') ? 'mp3' : 'webm');
const clock = (ms) => {
  const t = Math.floor(ms / 1000);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export async function mount(root) {
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) {
    root.append(h('div', { class: 'status', 'data-kind': 'error' }, 'Audio recording isn\'t supported in this browser.'));
    return;
  }
  const opts = { device: '', echo: true, noise: true };
  let stream = null;
  let ac = null;
  let analyser = null;
  let raf = 0;
  let rec = null;
  let chunks = [];
  let startedAt = 0;
  let pausedTotal = 0;
  let pausedAt = 0;
  let timer = 0;
  let takeNo = 0;
  const urls = [];

  const status = createStatus();
  const timerEl = h('div', { class: 'mt-timer' }, '00:00');
  const meter = h('div');
  const micBubble = h('div', { class: 'mt-mic' }, icon('Mic', 48));
  const startBtn = button('Start recording', start, { iconName: 'Circle', class: 'btn btn-primary btn-lg' });
  const pauseBtn = button('Pause', togglePause, { variant: 'secondary', iconName: 'Pause', class: 'btn btn-secondary btn-lg', hidden: true });
  const stopBtn = button('Stop', stop, { variant: 'danger', iconName: 'Square', class: 'btn btn-danger btn-lg', hidden: true });
  const devSel = select([['', 'Default microphone']], '', (v) => { opts.device = v; });
  const settings = h('div', { class: 'stack' },
    field('Microphone', devSel),
    h('div', { class: 'row' },
      checkbox('Echo cancellation', opts.echo, (v) => { opts.echo = v; }),
      checkbox('Noise suppression', opts.noise, (v) => { opts.noise = v; })));
  const takes = h('div', { class: 'mt-takes' });
  const takesWrap = h('div', { class: 'card stack', hidden: true }, h('h3', {}, 'Recordings'), takes);

  root.append(h('div', { class: 'mt-rec' },
    h('div', { class: 'card stack' }, micBubble, timerEl, h('div', { class: 'mt-meter' }, meter), h('div', { class: 'mt-ctrls' }, startBtn, pauseBtn, stopBtn), status.el),
    h('div', { class: 'stack' }, h('div', { class: 'card' }, settings), takesWrap)));

  async function listDevices() {
    try {
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
      const cur = opts.device;
      devSel.replaceChildren(h('option', { value: '' }, 'Default microphone'),
        ...devs.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => h('option', { value: d.deviceId, selected: d.deviceId === cur }, d.label || `Microphone ${i + 1}`)));
    } catch { /* ignore */ }
  }
  listDevices();

  async function start() {
    status.clear();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: opts.device ? { exact: opts.device } : undefined, echoCancellation: opts.echo, noiseSuppression: opts.noise, autoGainControl: true } });
    } catch (e) {
      status.error(e && e.name === 'NotAllowedError' ? 'Microphone access was denied. Allow it in your browser\'s site settings and try again.' : e && e.name === 'NotFoundError' ? 'No microphone was found.' : `Could not access the microphone: ${errorMessage(e)}`);
      return;
    }
    listDevices();
    const mime = pickMime();
    try { rec = new MediaRecorder(stream, { mimeType: mime || undefined, audioBitsPerSecond: 128000 }); } catch (e) {
      stopStream(); status.error(`Recording is not supported here: ${errorMessage(e)}`); return;
    }
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = finish;
    rec.start(500);
    // Level meter.
    try {
      ac = new AudioContext();
      analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      ac.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v));
        const lvl = rec && rec.state === 'paused' ? 0 : Math.min(1, peak * 1.4);
        meter.style.width = `${lvl * 100}%`;
        micBubble.style.transform = `scale(${1 + lvl * 0.25})`;
        raf = requestAnimationFrame(loop);
      };
      loop();
    } catch { /* meter is optional */ }
    startedAt = performance.now(); pausedTotal = 0; pausedAt = 0;
    startBtn.hidden = true; pauseBtn.hidden = false; stopBtn.hidden = false;
    settings.querySelectorAll('select,input').forEach((x) => { x.disabled = true; });
    timer = setInterval(() => { timerEl.textContent = clock(elapsed()); }, 200);
  }

  const elapsed = () => (pausedAt || performance.now()) - startedAt - pausedTotal;

  function togglePause() {
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause(); pausedAt = performance.now();
      pauseBtn.lastChild.textContent = 'Resume'; pauseBtn.querySelector('svg').replaceWith(icon('Play', 18));
    } else if (rec.state === 'paused') {
      rec.resume(); pausedTotal += performance.now() - pausedAt; pausedAt = 0;
      pauseBtn.lastChild.textContent = 'Pause'; pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    }
  }

  function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }

  function stopStream() {
    cancelAnimationFrame(raf);
    meter.style.width = '0'; micBubble.style.transform = '';
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (ac) { ac.close().catch(() => {}); ac = null; }
  }

  function finish() {
    clearInterval(timer);
    const ms = elapsed();
    timerEl.textContent = clock(ms);
    stopStream();
    const type = ((rec && rec.mimeType) || 'audio/webm').split(';')[0];
    rec = null; pausedAt = 0;
    startBtn.hidden = false; pauseBtn.hidden = true; stopBtn.hidden = true;
    pauseBtn.lastChild.textContent = 'Pause'; pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    settings.querySelectorAll('select,input').forEach((x) => { x.disabled = false; });
    if (!chunks.length) { status.error('Nothing was recorded.'); return; }
    addTake(new Blob(chunks, { type }), ms / 1000);
  }

  function addTake(blob, secs) {
    takeNo++;
    const ext = extFor(blob.type);
    const url = URL.createObjectURL(blob);
    urls.push(url);
    const base = `recording-${takeNo}`;
    const st = createStatus();
    const conv = (fmt) => async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try {
        const inName = `rec.${ext}`;
        const [res] = await runJob(st, { inputs: [{ name: inName, file: blob }], args: ['-i', inName, ...audioArgs(fmt, { bitrate: 192 }), `rec.${fmt}`], output: `rec.${fmt}`, duration: secs, label: `Converting to ${fmt.toUpperCase()}` });
        st.clear();
        download(outBlob(res.data, MIME[fmt]), `${base}.${fmt}`);
      } catch (err) { st.error(errorMessage(err)); } finally { b.disabled = false; }
    };
    const item = h('div', { class: 'mt-take' },
      h('div', { class: 'mt-take-head' }, h('span', {}, `Recording ${takeNo}`), h('span', { class: 'muted small' }, `${clock(secs * 1000)} · ${formatBytes(blob.size)}`)),
      fixInfiniteDuration(h('audio', { src: url, controls: true, preload: 'metadata', style: { width: '100%' } })),
      h('div', { class: 'mt-take-actions' },
        button(`${ext.toUpperCase()}`, () => download(blob, `${base}.${ext}`), { iconName: 'Download', class: 'btn btn-primary btn-sm' }),
        ext !== 'mp3' ? button('MP3', conv('mp3'), { variant: 'secondary', iconName: 'Download', class: 'btn btn-secondary btn-sm' }) : null,
        button('WAV', conv('wav'), { variant: 'secondary', iconName: 'Download', class: 'btn btn-secondary btn-sm' }),
        button('', () => { item.remove(); if (!takes.children.length) takesWrap.hidden = true; }, { variant: 'ghost', iconName: 'Trash2', class: 'btn btn-ghost btn-sm', title: 'Delete recording', 'aria-label': 'Delete recording' })),
      st.el);
    takes.prepend(item);
    takesWrap.hidden = false;
  }

  return () => {
    clearInterval(timer);
    if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); }
    stopStream();
    urls.forEach((u) => URL.revokeObjectURL(u));
  };
}
