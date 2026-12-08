import { h, icon, field, select, button, createStatus, download, formatBytes, errorMessage } from '../../ui.js';
import './_media.css';
import { runJob, fixInfiniteDuration } from './_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

function pickMime() {
  const c = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

const clock = (ms) => {
  const t = Math.floor(ms / 1000);
  const hh = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
};

export async function mount(root) {
  const supported = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder);
  if (!supported) {
    root.append(h('div', { class: 'status', 'data-kind': 'error' }, 'Screen recording isn\'t supported in this browser. Use a recent desktop version of Chrome, Edge or Firefox.'));
    return;
  }

  const opts = { audio: 'system', quality: '1080', fps: '30' };
  let streams = [];
  let audioCtx = null;
  let rec = null;
  let chunks = [];
  let startedAt = 0;
  let pausedTotal = 0;
  let pausedAt = 0;
  let timer = 0;
  let resultUrl = null;
  let lastBlob = null;

  const status = createStatus();
  const stage = h('div', { class: 'mt-stage' });
  const badge = h('div', { class: 'mt-badge', hidden: true }, h('span', { class: 'mt-dotrec' }), h('span', { class: 'mt-badge-t' }, '00:00'));
  const timerEl = h('div', { class: 'mt-timer' }, '00:00');
  const startBtn = button('Start recording', start, { iconName: 'Circle', class: 'btn btn-primary btn-lg' });
  const pauseBtn = button('Pause', togglePause, { variant: 'secondary', iconName: 'Pause', class: 'btn btn-secondary btn-lg', hidden: true });
  const stopBtn = button('Stop', stop, { variant: 'danger', iconName: 'Square', class: 'btn btn-danger btn-lg', hidden: true });
  const settings = h('div', { class: 'stack' },
    field('Audio', select([['system', 'Tab / system audio'], ['mic', 'Microphone'], ['both', 'System audio + microphone'], ['none', 'No audio']], opts.audio, (v) => { opts.audio = v; })),
    h('div', { class: 'grid2' },
      field('Max resolution', select([['2160', '4K'], ['1440', '1440p'], ['1080', '1080p'], ['720', '720p']], opts.quality, (v) => { opts.quality = v; })),
      field('Frame rate', select([['60', '60 fps'], ['30', '30 fps'], ['15', '15 fps']], opts.fps, (v) => { opts.fps = v; }))),
    h('p', { class: 'note' }, 'System audio capture depends on your browser and OS: Chrome can share tab audio everywhere and full-screen audio on Windows. Stop recording here or with your browser\'s "Stop sharing" button.'));
  const resultBox = h('div', { class: 'stack' });

  showIdle();
  root.append(h('div', { class: 'mt-rec' },
    h('div', { class: 'stack' }, stage, resultBox),
    h('div', { class: 'card stack' }, timerEl, h('div', { class: 'mt-ctrls' }, startBtn, pauseBtn, stopBtn), settings, status.el)));

  function showIdle() {
    stage.replaceChildren(h('div', { class: 'mt-stage-empty' }, icon('MonitorPlay', 44), h('div', {}, 'Press "Start recording" and choose a screen, window or tab.')));
  }

  async function start() {
    status.clear();
    resultBox.replaceChildren();
    if (resultUrl) { URL.revokeObjectURL(resultUrl); resultUrl = null; }
    const maxH = +opts.quality;
    const wantSys = opts.audio === 'system' || opts.audio === 'both';
    const wantMic = opts.audio === 'mic' || opts.audio === 'both';
    let display;
    try {
      display = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: +opts.fps, max: +opts.fps }, height: { max: maxH } },
        audio: wantSys,
      });
    } catch (e) {
      status.error(e && e.name === 'NotAllowedError' ? 'Screen sharing was cancelled or blocked.' : `Could not start screen capture: ${errorMessage(e)}`);
      return;
    }
    streams.push(display);
    let mic = null;
    if (wantMic) {
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        streams.push(mic);
      } catch {
        status.info('Microphone unavailable, so recording without it.');
      }
    }
    const tracks = [...display.getVideoTracks()];
    const audioSources = [display, mic].filter((s) => s && s.getAudioTracks().length);
    if (audioSources.length === 1) tracks.push(...audioSources[0].getAudioTracks());
    else if (audioSources.length > 1) {
      // Mix system + mic into one track.
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      for (const s of audioSources) audioCtx.createMediaStreamSource(s).connect(dest);
      tracks.push(...dest.stream.getAudioTracks());
    }
    if (wantSys && !display.getAudioTracks().length && opts.audio !== 'none') {
      status.info(mic ? 'No system audio was shared; recording microphone only.' : 'No system audio was shared (tick "Share audio" in the picker to include it).');
    }
    const mixed = new MediaStream(tracks);
    const mime = pickMime();
    try {
      rec = new MediaRecorder(mixed, { mimeType: mime || undefined, videoBitsPerSecond: maxH >= 1440 ? 12e6 : maxH >= 1080 ? 6e6 : 3e6 });
    } catch (e) {
      cleanupStreams();
      status.error(`Recording is not supported here: ${errorMessage(e)}`);
      return;
    }
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = finish;
    display.getVideoTracks()[0].addEventListener('ended', () => { if (rec && rec.state !== 'inactive') stop(); });
    rec.start(1000);
    startedAt = performance.now();
    pausedTotal = 0;
    pausedAt = 0;
    const live = h('video', { autoplay: true, muted: true, playsinline: true });
    live.srcObject = display;
    stage.replaceChildren(live, badge);
    badge.hidden = false;
    badge.classList.remove('paused');
    startBtn.hidden = true; pauseBtn.hidden = false; stopBtn.hidden = false;
    settings.querySelectorAll('select').forEach((s) => { s.disabled = true; });
    timer = setInterval(updateTimer, 250);
    updateTimer();
  }

  function elapsed() {
    const now = pausedAt || performance.now();
    return now - startedAt - pausedTotal;
  }
  function updateTimer() {
    const t = clock(elapsed());
    timerEl.textContent = t;
    badge.querySelector('.mt-badge-t').textContent = t;
  }

  function togglePause() {
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      pausedAt = performance.now();
      badge.classList.add('paused');
      pauseBtn.lastChild.textContent = 'Resume';
      pauseBtn.querySelector('svg').replaceWith(icon('Play', 18));
    } else if (rec.state === 'paused') {
      rec.resume();
      pausedTotal += performance.now() - pausedAt;
      pausedAt = 0;
      badge.classList.remove('paused');
      pauseBtn.lastChild.textContent = 'Pause';
      pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    }
  }

  function stop() {
    if (rec && rec.state !== 'inactive') rec.stop();
  }

  function cleanupStreams() {
    for (const s of streams) s.getTracks().forEach((t) => t.stop());
    streams = [];
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
  }

  function finish() {
    clearInterval(timer);
    updateTimer();
    const secs = elapsed() / 1000;
    cleanupStreams();
    const type = (rec && rec.mimeType) || 'video/webm';
    rec = null;
    pausedAt = 0;
    startBtn.hidden = false; pauseBtn.hidden = true; stopBtn.hidden = true;
    pauseBtn.lastChild.textContent = 'Pause';
    pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    settings.querySelectorAll('select').forEach((s) => { s.disabled = false; });
    startBtn.lastChild.textContent = 'New recording';
    badge.hidden = true;
    if (!chunks.length) { showIdle(); status.error('Nothing was recorded.'); return; }
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    lastBlob = blob;
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    resultUrl = URL.createObjectURL(blob);
    stage.replaceChildren(fixInfiniteDuration(h('video', { src: resultUrl, controls: true, playsinline: true })));
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    const base = `screen-recording-${stamp}`;
    const convStatus = createStatus();
    const convBtn = ext === 'mp4' ? null : button('Convert to MP4', async () => {
      convBtn.disabled = true;
      try {
        const [res] = await runJob(convStatus, {
          inputs: [{ name: 'rec.webm', file: lastBlob }],
          args: ['-i', 'rec.webm', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'rec.mp4'],
          output: 'rec.mp4', duration: secs, label: 'Converting to MP4',
        });
        convStatus.success('MP4 ready, downloading...');
        download(outBlob(res.data, 'video/mp4'), `${base}.mp4`);
      } catch (e) { convStatus.error(errorMessage(e)); } finally { convBtn.disabled = false; }
    }, { variant: 'secondary', iconName: 'Repeat' });
    resultBox.replaceChildren(h('div', { class: 'results' },
      h('h3', { class: 'res-title' }, icon('CircleCheck', 22, 'ok'), 'Recording ready'),
      h('p', { class: 'muted small' }, `${clock(secs * 1000)} · ${formatBytes(blob.size)} · ${ext.toUpperCase()}`),
      h('div', { class: 'res-actions' },
        button(`Download ${ext.toUpperCase()}`, () => download(blob, `${base}.${ext}`), { iconName: 'Download' }),
        convBtn),
      convStatus.el));
  }

  return () => {
    clearInterval(timer);
    if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); }
    cleanupStreams();
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  };
}
