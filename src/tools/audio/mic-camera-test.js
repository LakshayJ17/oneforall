import { h, field, select, button, icon, download } from '../../ui.js';
import { kv } from './_media3-common.js';

const errText = (e, what) => (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? `Access to the ${what} was blocked. Click the camera/lock icon in the address bar, allow it for this site, and try again.`
  : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? `No ${what} was found. Check that it is plugged in and not disabled.`
    : e && e.name === 'NotReadableError' ? `The ${what} is being used by another app (close video-call apps and try again).`
      : (e && e.message) || `Could not open the ${what}.`);

export async function mount(root) {
  const md = navigator.mediaDevices;
  let ctx = null;
  let mic = null;   // { stream, analyser, raf, recorder }
  let cam = null;   // { stream, raf }
  let recUrl = null;
  const getCtx = () => { const AC = window.AudioContext || window.webkitAudioContext; if (!ctx) ctx = new AC(); ctx.resume(); return ctx; };

  /* ---------------- Microphone ---------------- */
  const micSel = select([['', 'Default microphone']], '', () => { if (mic) startMic(); });
  const levelBar = h('div', {});
  const micWave = h('canvas', { class: 'm3-canvas', width: 600, height: 90, 'aria-label': 'Microphone waveform' });
  const micInfo = h('div', { class: 'field-hint', 'data-mic-info': '' }, 'Press Start and say something: the bar should move.');
  const micMsg = h('p', { class: 'note warn', hidden: true });
  const micBtn = button('Start microphone test', () => (mic ? stopMic() : startMic()), { iconName: 'Mic' });
  const recBtn = button('Record 5 seconds & play back', () => record(), { variant: 'secondary', iconName: 'CircleDot', disabled: true });
  const playback = h('audio', { controls: true, hidden: true, class: 'mt-audio' });

  async function listDevices() {
    if (!md || !md.enumerateDevices) return;
    const devs = await md.enumerateDevices();
    const fill = (sel, kind, label) => {
      const cur = sel.value;
      const list = devs.filter((d) => d.kind === kind);
      sel.replaceChildren(h('option', { value: '' }, `Default ${label}`), ...list.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => h('option', { value: d.deviceId }, d.label || `${label} ${i + 1}`)));
      if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
    };
    fill(micSel, 'audioinput', 'microphone');
    fill(camSel, 'videoinput', 'camera');
  }

  async function startMic() {
    stopMic();
    micMsg.hidden = true;
    try {
      if (!md || !md.getUserMedia) throw new Error('This browser cannot use the microphone here (the page must be loaded over https).');
      // Raw signal (no echo cancellation / noise suppression / auto gain) so the meter shows the microphone's true level.
      const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      const stream = await md.getUserMedia({ audio: micSel.value ? { ...raw, deviceId: { exact: micSel.value } } : raw });
      const c = getCtx();
      const analyser = c.createAnalyser();
      analyser.fftSize = 2048;
      c.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(2048);
      const g = micWave.getContext('2d');
      let peakHold = 0;
      mic = { stream, analyser, raf: 0 };
      const track = stream.getAudioTracks()[0];
      const st = track.getSettings ? track.getSettings() : {};
      const draw = () => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0, pk = 0;
        for (let i = 0; i < data.length; i++) { sum += data[i] * data[i]; const a = Math.abs(data[i]); if (a > pk) pk = a; }
        const rms = Math.sqrt(sum / data.length);
        const db = rms > 0 ? 20 * Math.log10(rms) : -100;
        peakHold = Math.max(pk, peakHold * 0.97);
        levelBar.style.width = `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100))}%`;
        levelBar.parentElement.dataset.db = db.toFixed(1);
        const cs = getComputedStyle(micWave);
        g.clearRect(0, 0, 600, 90);
        g.strokeStyle = cs.getPropertyValue('--cat') || cs.getPropertyValue('--brand');
        g.lineWidth = 1.5;
        g.beginPath();
        for (let x = 0; x < 600; x++) { const v = data[Math.floor((x / 600) * data.length)]; const y = 45 - v * 42; if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
        micInfo.textContent = `${track.label || 'Microphone'} · level ${db > -99 ? db.toFixed(0) : '−∞'} dB${pk > 0.98 ? ' · too loud (clipping)' : rms < 0.003 ? ' · very quiet (check that it is not muted)' : ' · working'}${st.sampleRate ? ` · ${st.sampleRate / 1000} kHz` : ''}`;
        mic.raf = requestAnimationFrame(draw);
      };
      draw();
      micBtn.replaceChildren(icon('Square', 18), 'Stop microphone test');
      recBtn.disabled = false;
      listDevices();
    } catch (e) { micMsg.hidden = false; micMsg.textContent = errText(e, 'microphone'); }
  }
  function stopMic() {
    if (!mic) return;
    cancelAnimationFrame(mic.raf);
    if (mic.recorder && mic.recorder.state !== 'inactive') mic.recorder.stop();
    mic.stream.getTracks().forEach((t) => t.stop());
    mic = null;
    levelBar.style.width = '0';
    micBtn.replaceChildren(icon('Mic', 18), 'Start microphone test');
    recBtn.disabled = true;
  }
  function record() {
    if (!mic || !window.MediaRecorder) return;
    const chunks = [];
    const r = new MediaRecorder(mic.stream);
    mic.recorder = r;
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      recBtn.disabled = !mic;
      recBtn.replaceChildren(icon('CircleDot', 18), 'Record 5 seconds & play back');
      if (recUrl) URL.revokeObjectURL(recUrl);
      recUrl = URL.createObjectURL(new Blob(chunks, { type: r.mimeType }));
      playback.src = recUrl; playback.hidden = false;
      playback.play().catch(() => {});
    };
    r.start();
    recBtn.disabled = true;
    let left = 5;
    recBtn.replaceChildren(icon('CircleDot', 18), `Recording... ${left}`);
    const iv = setInterval(() => { left--; if (left <= 0 || r.state === 'inactive') { clearInterval(iv); if (r.state !== 'inactive') r.stop(); } else recBtn.replaceChildren(icon('CircleDot', 18), `Recording... ${left}`); }, 1000);
  }

  /* ---------------- Camera ---------------- */
  const camSel = select([['', 'Default camera']], '', () => { if (cam) startCam(); });
  const resSel = select([['', 'Automatic'], ['640x480', '640 × 480'], ['1280x720', '1280 × 720 (HD)'], ['1920x1080', '1920 × 1080 (Full HD)'], ['3840x2160', '3840 × 2160 (4K)']], '', () => { if (cam) startCam(); });
  const video = h('video', { autoplay: true, playsinline: true, muted: true });
  const camEmpty = h('div', { class: 'm3-center' }, icon('Video', 28), h('span', {}, 'Camera is off'));
  const stage = h('div', { class: 'm3-cam' }, camEmpty);
  const camInfo = h('div', { 'data-cam-info': '' });
  const camMsg = h('p', { class: 'note warn', hidden: true });
  const camBtn = button('Start camera test', () => (cam ? stopCam() : startCam()), { iconName: 'Video' });
  const snapBtn = button('Save snapshot', () => {
    const c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    c.toBlob((b) => b && download(b, `camera-snapshot-${c.width}x${c.height}.png`), 'image/png');
  }, { variant: 'secondary', iconName: 'Camera', disabled: true });

  async function startCam() {
    stopCam();
    camMsg.hidden = true;
    try {
      if (!md || !md.getUserMedia) throw new Error('This browser cannot use the camera here (the page must be loaded over https).');
      const v = {};
      if (camSel.value) v.deviceId = { exact: camSel.value };
      if (resSel.value) { const [w, hh] = resSel.value.split('x').map(Number); v.width = { ideal: w }; v.height = { ideal: hh }; }
      const stream = await md.getUserMedia({ video: Object.keys(v).length ? v : true });
      video.srcObject = stream;
      stage.replaceChildren(video);
      await video.play().catch(() => {});
      cam = { stream, raf: 0 };
      const track = stream.getVideoTracks()[0];
      // Measure the real delivered frame rate.
      let frames = 0, t0 = performance.now(), fps = 0;
      const upd = () => {
        const st = track.getSettings ? track.getSettings() : {};
        camInfo.replaceChildren(kv([['Camera', track.label || 'Camera'], ['Resolution', video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : '...'], ['Frame rate', fps ? `${fps.toFixed(1)} fps measured${st.frameRate ? ` (camera reports ${Math.round(st.frameRate)})` : ''}` : 'measuring...'], ['Aspect ratio', video.videoWidth ? (video.videoWidth / video.videoHeight).toFixed(2) : ''], ['Facing', st.facingMode || '']]));
        camInfo.dataset.res = `${video.videoWidth}x${video.videoHeight}`;
        camInfo.dataset.fps = fps.toFixed(1);
      };
      const tick = () => {
        frames++;
        const now = performance.now();
        if (now - t0 >= 1000) { fps = (frames * 1000) / (now - t0); frames = 0; t0 = now; upd(); }
        if (cam) cam.raf = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
      };
      tick(); upd();
      camBtn.replaceChildren(icon('Square', 18), 'Stop camera test');
      snapBtn.disabled = false;
      listDevices();
    } catch (e) { camMsg.hidden = false; camMsg.textContent = errText(e, 'camera'); }
  }
  function stopCam() {
    if (!cam) return;
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(cam.raf); else cancelAnimationFrame(cam.raf);
    cam.stream.getTracks().forEach((t) => t.stop());
    cam = null;
    video.srcObject = null;
    stage.replaceChildren(camEmpty);
    camInfo.replaceChildren();
    camBtn.replaceChildren(icon('Video', 18), 'Start camera test');
    snapBtn.disabled = true;
  }

  /* ---------------- Speakers ---------------- */
  const spkMsg = h('div', { class: 'field-hint', 'data-spk': '' }, 'You should hear a short tone from the chosen side.');
  function tone(side) {
    const c = getCtx();
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = side === 'left' ? 440 : side === 'right' ? 554.37 : 659.25;
    const t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.03); g.gain.setValueAtTime(0.3, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    let node = o.connect(g);
    if (side !== 'both' && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = side === 'left' ? -1 : 1; node = node.connect(p); }
    node.connect(c.destination);
    o.start(t); o.stop(t + 1.05);
    spkMsg.textContent = `Playing on ${side === 'both' ? 'both speakers' : `the ${side} speaker`}...`;
    spkMsg.dataset.spk = side;
    setTimeout(() => { if (spkMsg.dataset.spk === side) spkMsg.textContent = 'Did you hear it? If not, check the volume and the output device chosen in your system settings.'; }, 1100);
  }

  if (md && md.addEventListener) md.addEventListener('devicechange', listDevices);
  listDevices();

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'm3-two' },
      h('section', { class: 'card stack' },
        h('h3', {}, 'Microphone'),
        field('Device', micSel),
        h('div', { class: 'm3-meter', title: 'Microphone level', 'data-level': '' }, levelBar),
        micWave, micInfo,
        h('div', { class: 'm3-row' }, micBtn, recBtn),
        playback, micMsg),
      h('section', { class: 'card stack' },
        h('h3', {}, 'Camera'),
        h('div', { class: 'grid2' }, field('Device', camSel), field('Resolution to request', resSel)),
        stage, camInfo,
        h('div', { class: 'm3-row' }, camBtn, snapBtn),
        camMsg)),
    h('section', { class: 'card stack' },
      h('h3', {}, 'Speakers & headphones'),
      h('div', { class: 'm3-row' },
        button('Left', () => tone('left'), { variant: 'secondary', iconName: 'Volume1' }),
        button('Right', () => tone('right'), { variant: 'secondary', iconName: 'Volume1' }),
        button('Both', () => tone('both'), { variant: 'secondary', iconName: 'Volume2' })),
      spkMsg),
    h('p', { class: 'note' }, 'Nothing is recorded or uploaded: the picture and sound stay inside this browser tab. Your browser asks for permission the first time; if you blocked it by mistake, click the icon at the left of the address bar to allow the camera and microphone again.')));

  return () => {
    stopMic(); stopCam();
    if (md && md.removeEventListener) md.removeEventListener('devicechange', listDevices);
    if (recUrl) URL.revokeObjectURL(recUrl);
    if (ctx) ctx.close().catch(() => {});
  };
}
