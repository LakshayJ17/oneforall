import { h, icon, field, select, checkbox, button, createStatus, download, formatBytes, errorMessage } from '../../ui.js';
import './_media.css';
import './_video2.css';
import { runJob, fixInfiniteDuration } from './_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';

function pickMime(withAudio) {
  const c = withAudio
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1,mp4a', 'video/mp4']
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  return c.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
const clock = (ms) => {
  const t = Math.floor(ms / 1000);
  const hh = Math.floor(t / 3600);
  const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  return hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
};
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');

export async function mount(root) {
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) {
    root.append(h('div', { class: 'status', 'data-kind': 'error' }, 'Webcam recording isn\'t supported in this browser. Use a recent version of Chrome, Edge, Firefox or Safari.'));
    return;
  }
  const opts = { cam: '', mic: '', res: '720', mirror: true, audio: true };
  let stream = null;
  let rec = null;
  let chunks = [];
  let startedAt = 0; let pausedTotal = 0; let pausedAt = 0; let timer = 0;
  const urls = [];
  let disposed = false;

  const status = createStatus();
  const live = h('video', { autoplay: true, muted: true, playsinline: true, class: opts.mirror ? 'v2-mirror' : '' });
  const flash = h('div', { class: 'v2-flash' });
  const badge = h('div', { class: 'mt-badge', hidden: true }, h('span', { class: 'mt-dotrec' }), h('span', { class: 'mt-badge-t' }, '00:00'));
  const stage = h('div', { class: 'mt-stage' }, h('div', { class: 'mt-stage-empty' }, icon('Webcam', 44), h('div', {}, 'Allow camera access to see the preview.')));
  const timerEl = h('div', { class: 'mt-timer' }, '00:00');
  const camSel = h('select', { class: 'input', onchange: (e) => { opts.cam = e.target.value; startPreview(); } });
  const micSel = h('select', { class: 'input', onchange: (e) => { opts.mic = e.target.value; startPreview(); } });
  const recBtn = button('Start recording', startRec, { iconName: 'Circle', class: 'btn btn-primary btn-lg', disabled: true });
  const pauseBtn = button('Pause', togglePause, { variant: 'secondary', iconName: 'Pause', class: 'btn btn-secondary btn-lg', hidden: true });
  const stopBtn = button('Stop', () => rec && rec.state !== 'inactive' && rec.stop(), { variant: 'danger', iconName: 'Square', class: 'btn btn-danger btn-lg', hidden: true });
  const photoBtn = button('Take photo', takePhoto, { variant: 'secondary', iconName: 'Camera', disabled: true });
  const shots = h('div', { class: 'v2-shots' });
  const resultBox = h('div', { class: 'stack' });
  const settings = h('div', { class: 'stack' },
    field('Camera', camSel),
    field('Microphone', micSel),
    h('div', { class: 'grid2' },
      field('Resolution', select([['480', '480p'], ['720', '720p (HD)'], ['1080', '1080p (Full HD)']], opts.res, (v) => { opts.res = v; startPreview(); })),
      h('div', { class: 'stack', style: { justifyContent: 'flex-end', gap: '8px' } },
        checkbox('Record sound', opts.audio, (v) => { opts.audio = v; micSel.disabled = !v; startPreview(); }),
        checkbox('Mirror preview', opts.mirror, (v) => { opts.mirror = v; live.classList.toggle('v2-mirror', v); }))),
    h('p', { class: 'note' }, 'Mirroring only affects the preview; recordings and photos are saved the right way round, as others see you.'));

  root.append(h('div', { class: 'mt-rec' },
    h('div', { class: 'stack' }, stage, resultBox, shots),
    h('div', { class: 'card stack' }, timerEl, h('div', { class: 'mt-ctrls' }, recBtn, pauseBtn, stopBtn), photoBtn, settings, status.el)));

  await startPreview();

  async function listDevices() {
    const devs = await navigator.mediaDevices.enumerateDevices();
    const fill = (sel, kind, cur, label) => {
      const list = devs.filter((d) => d.kind === kind);
      sel.replaceChildren(...list.map((d, i) => h('option', { value: d.deviceId, selected: d.deviceId === cur }, d.label || `${label} ${i + 1}`)));
      if (!list.length) sel.replaceChildren(h('option', { value: '' }, `No ${label.toLowerCase()} found`));
    };
    fill(camSel, 'videoinput', opts.cam, 'Camera');
    fill(micSel, 'audioinput', opts.mic, 'Microphone');
    micSel.disabled = !opts.audio;
  }

  function stopStream() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }

  async function startPreview() {
    if (rec) return;
    stopStream();
    status.clear();
    const hgt = +opts.res;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: opts.cam ? { exact: opts.cam } : undefined, height: { ideal: hgt }, width: { ideal: Math.round((hgt * 16) / 9) } },
        audio: opts.audio ? { deviceId: opts.mic ? { exact: opts.mic } : undefined, echoCancellation: true, noiseSuppression: true } : false,
      });
    } catch (e) {
      if (disposed) return;
      stage.replaceChildren(h('div', { class: 'mt-stage-empty' }, icon('VideoOff', 44), h('div', {}, e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser\'s address bar and reload.' : e && e.name === 'NotFoundError' ? 'No camera was found.' : `Could not start the camera: ${errorMessage(e)}`)));
      recBtn.disabled = true; photoBtn.disabled = true;
      return;
    }
    if (disposed) { stopStream(); return; }
    live.srcObject = stream;
    stage.replaceChildren(live, flash, badge);
    recBtn.disabled = false; photoBtn.disabled = false;
    const vt = stream.getVideoTracks()[0];
    if (vt && !opts.cam) opts.cam = vt.getSettings().deviceId || '';
    const at = stream.getAudioTracks()[0];
    if (at && !opts.mic) opts.mic = at.getSettings().deviceId || '';
    await listDevices().catch(() => {});
  }

  function elapsed() { return (pausedAt || performance.now()) - startedAt - pausedTotal; }
  function tickTimer() { const t = clock(elapsed()); timerEl.textContent = t; badge.querySelector('.mt-badge-t').textContent = t; }

  function startRec() {
    if (!stream) return;
    const mime = pickMime(stream.getAudioTracks().length > 0);
    try {
      rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: +opts.res >= 1080 ? 6e6 : +opts.res >= 720 ? 3e6 : 1.5e6 });
    } catch (e) { status.error(`Recording is not supported here: ${errorMessage(e)}`); rec = null; return; }
    chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = finish;
    rec.start(1000);
    startedAt = performance.now(); pausedTotal = 0; pausedAt = 0;
    badge.hidden = false; badge.classList.remove('paused');
    recBtn.hidden = true; pauseBtn.hidden = false; stopBtn.hidden = false;
    settings.querySelectorAll('select, input').forEach((el) => { el.disabled = true; });
    resultBox.replaceChildren();
    timer = setInterval(tickTimer, 250);
    tickTimer();
  }

  function togglePause() {
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause(); pausedAt = performance.now(); badge.classList.add('paused');
      pauseBtn.lastChild.textContent = 'Resume'; pauseBtn.querySelector('svg').replaceWith(icon('Play', 18));
    } else if (rec.state === 'paused') {
      rec.resume(); pausedTotal += performance.now() - pausedAt; pausedAt = 0; badge.classList.remove('paused');
      pauseBtn.lastChild.textContent = 'Pause'; pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    }
  }

  function finish() {
    clearInterval(timer);
    tickTimer();
    const secs = elapsed() / 1000;
    const type = (rec && rec.mimeType) || 'video/webm';
    rec = null; pausedAt = 0;
    recBtn.hidden = false; pauseBtn.hidden = true; stopBtn.hidden = true; badge.hidden = true;
    pauseBtn.lastChild.textContent = 'Pause'; pauseBtn.querySelector('svg').replaceWith(icon('Pause', 18));
    recBtn.lastChild.textContent = 'Record again';
    settings.querySelectorAll('select, input').forEach((el) => { el.disabled = false; });
    micSel.disabled = !opts.audio;
    if (disposed) return;
    if (!chunks.length) { status.error('Nothing was recorded.'); return; }
    const blob = new Blob(chunks, { type: type.split(';')[0] });
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(blob);
    urls.push(url);
    const base = `webcam-${stamp()}`;
    const conv = createStatus();
    const convBtn = ext === 'mp4' ? null : button('Convert to MP4', async () => {
      convBtn.disabled = true;
      try {
        const [res] = await runJob(conv, {
          inputs: [{ name: 'cam.webm', file: blob }],
          args: ['-i', 'cam.webm', '-map', '0:v:0', '-map', '0:a?', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'cam.mp4'],
          output: 'cam.mp4', duration: secs, label: 'Converting to MP4',
        });
        conv.success('MP4 ready, downloading...');
        download(outBlob(res.data, 'video/mp4'), `${base}.mp4`);
      } catch (e) { conv.error(errorMessage(e)); } finally { convBtn.disabled = false; }
    }, { variant: 'secondary', iconName: 'Repeat' });
    resultBox.replaceChildren(h('div', { class: 'results' },
      h('h3', { class: 'res-title' }, icon('CircleCheck', 22, 'ok'), 'Recording ready'),
      fixInfiniteDuration(h('video', { src: url, controls: true, playsinline: true, class: 'mt-video' })),
      h('p', { class: 'muted small' }, `${clock(secs * 1000)} · ${formatBytes(blob.size)} · ${ext.toUpperCase()}`),
      h('div', { class: 'res-actions' }, button(`Download ${ext.toUpperCase()}`, () => download(blob, `${base}.${ext}`), { iconName: 'Download' }), convBtn),
      conv.el));
  }

  async function takePhoto() {
    if (!stream || !live.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = live.videoWidth; c.height = live.videoHeight;
    c.getContext('2d').drawImage(live, 0, 0);
    flash.classList.add('on');
    setTimeout(() => flash.classList.remove('on'), 60);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    urls.push(url);
    const name = `photo-${stamp()}.jpg`;
    shots.prepend(h('div', { class: 'v2-shot' }, h('img', { src: url, alt: 'Webcam photo' }),
      h('button', { type: 'button', class: 'btn btn-primary btn-sm', title: 'Download photo', onclick: () => download(blob, name) }, icon('Download', 14))));
  }

  return () => {
    disposed = true;
    clearInterval(timer);
    if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); }
    stopStream();
    urls.forEach((u) => URL.revokeObjectURL(u));
  };
}
