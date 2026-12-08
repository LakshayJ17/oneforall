// Shared helpers for the video and audio tools.
import './_media.css';
import { h, icon, simpleTool, formatTime, formatBytes, extOf, button } from '../../ui.js';
import { runFFmpeg, probeMedia, getFFmpeg } from '../../lib/ffmpeg.js';

export const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.avi,.flv,.wmv,.3gp,.3g2,.ts,.mts,.m2ts,.mpg,.mpeg,.ogv,.vob';
export const AUDIO_ACCEPT = 'audio/*,.mp3,.wav,.ogg,.oga,.opus,.m4a,.aac,.flac,.wma,.aiff,.aif,.amr,.mka,.weba,.webm,.caf';
export const MEDIA_ACCEPT = `${AUDIO_ACCEPT},${VIDEO_ACCEPT}`;
export const SIZE_HINT = 'Works best with files under ~1 GB. Processing happens on your device.';

/** Force even dimensions (required by H.264 with yuv420p). */
export const EVEN = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

/** Safe in-memory filename for ffmpeg's virtual FS. */
export function inName(file, i = 0) {
  const e = extOf(file.name || '').replace(/[^a-z0-9]/g, '');
  return `in${i}.${e || 'dat'}`;
}

/* ------------------------------------------------------------------ */
/* Probing                                                             */
/* ------------------------------------------------------------------ */

const elCache = new WeakMap();
/** Fast metadata via a <video>/<audio> element (no engine needed). */
export function elementInfo(file) {
  if (!elCache.has(file)) elCache.set(file, probeMedia(file));
  return elCache.get(file);
}

const ffCache = new WeakMap();
/**
 * Accurate stream info by asking ffmpeg to read the header.
 * → { duration, hasVideo, hasAudio, vcodec, acodec, width, height, fps, sampleRate, channels }
 */
export function ffProbe(file, onStatus) {
  if (!ffCache.has(file)) {
    const p = (async () => {
      const name = inName(file);
      const lines = [];
      await runFFmpeg({
        inputs: [{ name, file }],
        args: ['-hide_banner', '-i', name, '-f', 'ffmetadata', 'probe_meta.txt'],
        output: 'probe_meta.txt',
        onStatus: (s) => onStatus && /Loading/.test(s) && onStatus(s),
        onLog: (l) => lines.push(l),
      }).catch((e) => { if (!lines.some((l) => /Stream #/.test(l))) throw e; });
      return parseProbe(lines.join('\n'));
    })();
    p.catch(() => ffCache.delete(file));
    ffCache.set(file, p);
  }
  return ffCache.get(file);
}

export function parseProbe(text) {
  const info = { duration: NaN, hasVideo: false, hasAudio: false, vcodec: '', acodec: '', width: 0, height: 0, fps: 0, sampleRate: 0, channels: 0 };
  const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
  if (d) info.duration = +d[1] * 3600 + +d[2] * 60 + +d[3];
  for (const line of text.split('\n')) {
    if (!/Stream #\d+:\d+/.test(line)) continue;
    const v = /Video:\s*([\w-]+)/.exec(line);
    if (v && !/attached pic/.test(line)) {
      if (!info.hasVideo) {
        info.hasVideo = true;
        info.vcodec = v[1];
        const r = /,\s*(\d{2,5})x(\d{2,5})/.exec(line);
        if (r) { info.width = +r[1]; info.height = +r[2]; }
        const f = /([\d.]+)\s*fps/.exec(line);
        if (f) info.fps = +f[1];
      }
    }
    const a = /Audio:\s*([\w-]+)/.exec(line);
    if (a && !info.hasAudio) {
      info.hasAudio = true;
      info.acodec = a[1];
      const sr = /(\d+)\s*Hz/.exec(line);
      if (sr) info.sampleRate = +sr[1];
      info.channels = /\bmono\b/.test(line) ? 1 : /stereo/.test(line) ? 2 : /5\.1/.test(line) ? 6 : 0;
    }
  }
  return info;
}

/** Duration: element first (fast), ffmpeg as fallback. */
export async function getDuration(file, onStatus) {
  const e = await elementInfo(file);
  if (Number.isFinite(e.duration) && e.duration > 0) return e.duration;
  const f = await ffProbe(file, onStatus);
  return f.duration;
}

/* ------------------------------------------------------------------ */
/* Running jobs                                                        */
/* ------------------------------------------------------------------ */

/**
 * Run an ffmpeg job while reporting to a ui.createStatus() object.
 * job: { inputs, args, output, duration, label }
 */
export function runJob(status, job) {
  const label = job.label || 'Processing';
  const dur = job.duration;
  return runFFmpeg({
    ...job,
    onStatus: (s) => status.busy(s === 'Processing...' ? `${label}...` : s),
    onProgress: (f) => {
      const pct = Math.round(f * 100);
      const tail = Number.isFinite(dur) && dur > 0 ? ` · ${formatTime(f * dur)} / ${formatTime(dur)}` : '';
      status.progress(f, `${label}... ${pct}%${tail}`);
    },
  }).catch((e) => {
    const m = String((e && (e.message || e)) || '');
    if (!m || m === 'undefined' || /memory access|RuntimeError|Aborted|unreachable|out of memory/i.test(m)) {
      throw new Error('The media engine ran out of memory or crashed on this file. It has been restarted. Try again with a smaller file or lower settings.');
    }
    throw e;
  });
}

/* ------------------------------------------------------------------ */
/* Codec presets                                                       */
/* ------------------------------------------------------------------ */

export const VIDEO_FORMATS = [
  ['mp4', 'MP4 (H.264)'],
  ['webm', 'WEBM (VP8)'],
  ['mov', 'MOV (H.264)'],
  ['mkv', 'MKV (H.264)'],
  ['avi', 'AVI (MPEG-4)'],
];

export const QUALITIES = [['high', 'High'], ['medium', 'Balanced'], ['low', 'Small file']];

/** Encoder args for a video container. quality: high | medium | low, or {crf} for x264. */
export function videoArgs(fmt, quality = 'medium', { audio = true, audioBitrate = 160 } = {}) {
  const q = typeof quality === 'string' ? quality : 'medium';
  let a;
  if (fmt === 'webm') {
    const p = { high: ['6', '4M'], medium: ['10', '2M'], low: ['24', '800k'] }[q] || ['10', '2M'];
    a = ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '5', '-crf', p[0], '-b:v', p[1], '-pix_fmt', 'yuv420p'];
    if (audio) a.push('-c:a', 'libvorbis', '-b:a', `${audioBitrate}k`);
  } else if (fmt === 'avi') {
    const qv = { high: '2', medium: '4', low: '8' }[q] || '4';
    a = ['-c:v', 'mpeg4', '-q:v', qv, '-pix_fmt', 'yuv420p'];
    if (audio) a.push('-c:a', 'libmp3lame', '-b:a', `${audioBitrate}k`);
  } else {
    const crf = typeof quality === 'object' && quality.crf != null ? String(quality.crf) : ({ high: '18', medium: '23', low: '28' }[q] || '23');
    a = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', crf, '-pix_fmt', 'yuv420p'];
    if (audio) a.push('-c:a', 'aac', '-b:a', `${audioBitrate}k`);
    if (fmt === 'mp4' || fmt === 'mov') a.push('-movflags', '+faststart');
  }
  if (!audio) a.push('-an');
  a.push('-sn', '-dn');
  return a;
}

export const AUDIO_FORMATS = [
  ['mp3', 'MP3'],
  ['wav', 'WAV'],
  ['m4a', 'M4A (AAC)'],
  ['ogg', 'OGG (Vorbis)'],
  ['opus', 'OPUS'],
  ['flac', 'FLAC'],
];
export const LOSSLESS = new Set(['wav', 'flac']);
export const BITRATES = {
  mp3: [320, 256, 192, 160, 128, 96, 64],
  m4a: [256, 192, 160, 128, 96, 64],
  ogg: [320, 256, 192, 160, 128, 96, 64],
  opus: [192, 160, 128, 96, 64, 48, 32],
};
export const DEFAULT_BITRATE = { mp3: 192, m4a: 192, ogg: 192, opus: 128 };

/** Encoder args for an audio-only output. */
export function audioArgs(fmt, { bitrate, sampleRate, channels } = {}) {
  const br = `${bitrate || DEFAULT_BITRATE[fmt] || 192}k`;
  const a = ['-vn', '-sn', '-dn'];
  switch (fmt) {
    case 'wav': a.push('-c:a', 'pcm_s16le'); break;
    case 'flac': a.push('-c:a', 'flac'); break;
    case 'm4a': a.push('-c:a', 'aac', '-b:a', br, '-movflags', '+faststart'); break;
    case 'aac': a.push('-c:a', 'aac', '-b:a', br); break;
    case 'ogg': a.push('-c:a', 'libvorbis', '-b:a', br); break;
    case 'opus': a.push('-c:a', 'libopus', '-b:a', br); break;
    default: a.push('-c:a', 'libmp3lame', '-b:a', br);
  }
  // Opus only supports 48/24/16/12/8 kHz; let ffmpeg pick 48 kHz.
  if (sampleRate && fmt !== 'opus') a.push('-ar', String(sampleRate));
  if (channels) a.push('-ac', String(channels));
  return a;
}

/** Pick an output audio format that matches the input when possible. */
export function sameAudioFormat(file) {
  const e = extOf(file.name);
  if (['mp3', 'wav', 'ogg', 'opus', 'm4a', 'flac'].includes(e)) return e;
  if (e === 'oga') return 'ogg';
  if (e === 'aac') return 'm4a';
  return 'mp3';
}

/** atempo filter chain for any speed (each stage limited to 0.5-2). */
export function atempoChain(speed) {
  const parts = [];
  let s = speed;
  while (s > 2) { parts.push('atempo=2.0'); s /= 2; }
  while (s < 0.5) { parts.push('atempo=0.5'); s /= 0.5; }
  parts.push(`atempo=${s.toFixed(6)}`);
  return parts.join(',');
}

/* ------------------------------------------------------------------ */
/* Time parsing                                                        */
/* ------------------------------------------------------------------ */

/** "75.5" | "1:15.5" | "0:01:15" → seconds (NaN if invalid). */
export function parseTime(str) {
  const s = String(str).trim();
  if (!s) return NaN;
  if (!/^\d+(?:\.\d+)?$|^\d+:\d{1,2}(?:\.\d+)?$|^\d+:\d{1,2}:\d{1,2}(?:\.\d+)?$/.test(s)) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + parseFloat(p), 0);
}

/** seconds → "1:05.25" (for inputs; up to 2 decimals). */
export function timeStr(sec) {
  if (!Number.isFinite(sec)) return '0:00';
  sec = Math.max(0, sec);
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  let ss = (Math.round((sec % 60) * 100) / 100).toFixed(2).replace(/\.?0+$/, '');
  if (parseFloat(ss) < 10) ss = '0' + ss;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

/* ------------------------------------------------------------------ */
/* Preview                                                             */
/* ------------------------------------------------------------------ */

/**
 * Media player + info line for a file. Registers its cleanup in `bag`.
 * Returns { el, media (HTMLMediaElement|null), ready: Promise<{duration,width,height,playable}> }
 */
export function mediaPreview(file, bag, { audioOnly } = {}) {
  const isAudio = audioOnly || (file.type || '').startsWith('audio/') || ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'wma', 'aiff', 'aif', 'amr', 'mka', 'weba'].includes(extOf(file.name));
  const url = URL.createObjectURL(file);
  const media = h(isAudio ? 'audio' : 'video', { class: isAudio ? 'mt-audio' : 'mt-video', controls: true, preload: 'metadata', src: url, playsinline: true });
  const info = h('div', { class: 'mt-info' }, h('span', { class: 'spinner mt-spin' }), 'Reading file...');
  const el = h('div', { class: 'mt-preview' }, media, info);
  bag.push(() => { media.pause(); media.removeAttribute('src'); media.load(); URL.revokeObjectURL(url); });
  const ready = new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    media.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(media.duration)) done({ duration: media.duration, width: media.videoWidth || 0, height: media.videoHeight || 0, playable: true });
      else elementInfo(file).then((i) => done({ ...i, playable: true }));
    }, { once: true });
    media.addEventListener('error', () => {
      media.hidden = true;
      el.prepend(h('div', { class: 'mt-noplay' }, icon(isAudio ? 'FileAudio' : 'FileVideo', 28), h('span', {}, 'Your browser can\'t preview this format, but it can still be processed.')));
      ffProbe(file, (s) => { info.textContent = s; }).then((i) => done({ duration: i.duration, width: i.width, height: i.height, playable: false }))
        .catch(() => done({ duration: NaN, width: 0, height: 0, playable: false }));
    }, { once: true });
  }).then((i) => {
    const parts = [formatTime(i.duration)];
    if (i.width) parts.push(`${i.width}×${i.height}`);
    parts.push(formatBytes(file.size));
    info.replaceChildren(...parts.flatMap((p, k) => (k ? [h('span', { class: 'mt-dot' }, '·'), p] : [p])));
    return i;
  });
  return { el, media, ready, isAudio };
}

/* ------------------------------------------------------------------ */
/* Waveform                                                            */
/* ------------------------------------------------------------------ */

/** Decode audio and return normalized peak buckets (Float32Array of 0..1), or null if undecodable. */
export async function computePeaks(file, buckets = 1200) {
  if (file.size > 300 * 1024 * 1024) return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const chans = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
    const len = buf.length;
    const step = Math.max(1, Math.floor(len / buckets));
    const peaks = new Float32Array(Math.ceil(len / step));
    let max = 0;
    for (let b = 0; b < peaks.length; b++) {
      let m = 0;
      const start = b * step;
      const end = Math.min(len, start + step);
      // Sample stride keeps this fast on long files.
      const stride = Math.max(1, Math.floor((end - start) / 400));
      for (const ch of chans) for (let i = start; i < end; i += stride) { const v = Math.abs(ch[i]); if (v > m) m = v; }
      peaks[b] = m;
      if (m > max) max = m;
    }
    if (max > 0) for (let b = 0; b < peaks.length; b++) peaks[b] /= max;
    return peaks;
  } catch {
    return null;
  } finally {
    ctx.close?.();
  }
}

/* ------------------------------------------------------------------ */
/* Range editor                                                        */
/* ------------------------------------------------------------------ */

/**
 * Timeline with draggable start/end handles, playhead, optional waveform, and time inputs.
 * opts: { duration, media, peaks(Promise|array), start, end, minGap, onChange(start,end), lengthLabel }
 * Returns { el, get() → {start,end}, set(start,end), destroy() }
 */
export function rangeEditor({ duration, media, peaks, start = 0, end = duration, minGap = 0.1, onChange, lengthLabel = 'Selection' }) {
  let s = clamp(start, 0, duration);
  let e = clamp(end, 0, duration);
  if (e - s < minGap) { s = 0; e = duration; }
  const canvas = h('canvas', { class: 'mt-wave' });
  const sel = h('div', { class: 'mt-sel' });
  const shadeL = h('div', { class: 'mt-shade' });
  const shadeR = h('div', { class: 'mt-shade' });
  const hs = h('div', { class: 'mt-handle start', role: 'slider', tabindex: 0, 'aria-label': 'Start' });
  const he = h('div', { class: 'mt-handle end', role: 'slider', tabindex: 0, 'aria-label': 'End' });
  const playhead = h('div', { class: 'mt-playhead', hidden: !media });
  const track = h('div', { class: 'mt-track' + (peaks ? ' wave' : '') }, canvas, shadeL, shadeR, sel, playhead, hs, he);

  const startIn = h('input', { class: 'input mono', value: timeStr(s), 'aria-label': 'Start time' });
  const endIn = h('input', { class: 'input mono', value: timeStr(e), 'aria-label': 'End time' });
  const lenOut = h('strong', { class: 'mono' });
  const setBtn = (which) => media ? h('button', { type: 'button', class: 'btn btn-secondary btn-sm', title: 'Use the player\'s current position',
    onclick: () => { const t = media.currentTime; if (which === 'start') set(Math.min(t, e - minGap), e); else set(s, Math.max(t, s + minGap)); } }, icon('MapPin', 14), 'Set to current') : null;
  const playSel = media ? button('Play selection', () => { media.currentTime = s; media.play(); }, { variant: 'secondary', iconName: 'Play', class: 'btn btn-secondary btn-sm' }) : null;

  startIn.addEventListener('change', () => { const t = parseTime(startIn.value); if (Number.isFinite(t)) set(Math.min(t, e - minGap), e); else startIn.value = timeStr(s); });
  endIn.addEventListener('change', () => { const t = parseTime(endIn.value); if (Number.isFinite(t)) set(s, Math.max(t, s + minGap)); else endIn.value = timeStr(e); });

  const el = h('div', { class: 'mt-range' },
    track,
    h('div', { class: 'mt-scale' }, h('span', {}, '0:00'), h('span', {}, formatTime(duration))),
    h('div', { class: 'mt-times' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Start'), h('div', { class: 'mt-tin' }, startIn, setBtn('start'))),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'End'), h('div', { class: 'mt-tin' }, endIn, setBtn('end')))),
    h('div', { class: 'mt-len' }, h('span', {}, `${lengthLabel}: `, lenOut), playSel));

  function set(ns, ne, silent) {
    s = clamp(ns, 0, duration);
    e = clamp(ne, 0, duration);
    if (e - s < minGap) { if (ns !== s || ne === e) e = Math.min(duration, s + minGap); else s = Math.max(0, e - minGap); }
    const ps = (s / duration) * 100;
    const pe = (e / duration) * 100;
    sel.style.left = `${ps}%`; sel.style.width = `${pe - ps}%`;
    shadeL.style.left = '0'; shadeL.style.width = `${ps}%`;
    shadeR.style.left = `${pe}%`; shadeR.style.width = `${100 - pe}%`;
    hs.style.left = `${ps}%`; he.style.left = `${pe}%`;
    hs.setAttribute('aria-valuenow', s.toFixed(2)); he.setAttribute('aria-valuenow', e.toFixed(2));
    if (document.activeElement !== startIn) startIn.value = timeStr(s);
    if (document.activeElement !== endIn) endIn.value = timeStr(e);
    lenOut.textContent = formatTime(e - s);
    if (!silent && onChange) onChange(s, e);
  }

  const timeAt = (clientX) => {
    const r = track.getBoundingClientRect();
    return clamp(((clientX - r.left) / r.width) * duration, 0, duration);
  };
  function dragHandle(handle, which) {
    handle.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      handle.setPointerCapture(ev.pointerId);
      handle.classList.add('drag');
      const move = (m) => {
        const t = timeAt(m.clientX);
        if (which === 'start') set(Math.min(t, e - minGap), e); else set(s, Math.max(t, s + minGap));
        if (media && media.paused) media.currentTime = which === 'start' ? s : e;
      };
      const up = () => { handle.classList.remove('drag'); handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    handle.addEventListener('keydown', (k) => {
      const d = k.shiftKey ? 1 : 0.1;
      let delta = 0;
      if (k.key === 'ArrowLeft' || k.key === 'ArrowDown') delta = -d;
      else if (k.key === 'ArrowRight' || k.key === 'ArrowUp') delta = d;
      else return;
      k.preventDefault();
      if (which === 'start') set(Math.min(s + delta, e - minGap), e); else set(s, Math.max(e + delta, s + minGap));
    });
  }
  dragHandle(hs, 'start');
  dragHandle(he, 'end');
  track.addEventListener('pointerdown', (ev) => { if (media && ev.target !== hs && ev.target !== he) media.currentTime = timeAt(ev.clientX); });

  // Playhead + stop at selection end when "Play selection" is used.
  let raf = 0;
  const tickHead = () => {
    if (!media) return;
    playhead.style.left = `${(media.currentTime / duration) * 100}%`;
    if (!media.paused && media.currentTime >= e && media.currentTime - e < 0.5) { media.pause(); }
    raf = requestAnimationFrame(tickHead);
  };
  if (media) raf = requestAnimationFrame(tickHead);

  // Waveform drawing.
  let peakData = null;
  const draw = () => {
    const r = track.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!peakData) return;
    const color = getComputedStyle(track).getPropertyValue('--mt-wave').trim() || '#888';
    ctx.fillStyle = color;
    const mid = canvas.height / 2;
    const n = peakData.length;
    for (let x = 0; x < canvas.width; x++) {
      const i0 = Math.floor((x / canvas.width) * n);
      const i1 = Math.max(i0 + 1, Math.floor(((x + 1) / canvas.width) * n));
      let m = 0;
      for (let i = i0; i < i1 && i < n; i++) if (peakData[i] > m) m = peakData[i];
      const hgt = Math.max(1, m * (canvas.height * 0.92));
      ctx.fillRect(x, mid - hgt / 2, 1, hgt);
    }
  };
  let ro = null;
  if (peaks) {
    Promise.resolve(peaks).then((p) => { peakData = p; if (!p) track.classList.remove('wave'); draw(); });
    ro = new ResizeObserver(() => draw());
    ro.observe(track);
  }

  set(s, e, true);
  return {
    el,
    get: () => ({ start: s, end: e }),
    set: (a, b) => set(a, b),
    destroy: () => { cancelAnimationFrame(raf); ro && ro.disconnect(); },
  };
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

/* ------------------------------------------------------------------ */
/* Tool scaffold                                                       */
/* ------------------------------------------------------------------ */

/**
 * simpleTool plus media preview + cleanup handling.
 * cfg: everything simpleTool takes, plus
 *   preview: true            show player for the (first) file when single-file
 *   options(state, ctx)      ctx = { preview: {el, media, ready, isAudio} | null, bag: cleanup array }
 *   run(state, status, ctx)
 * Returns the cleanup function to give back to the router.
 */
export function mediaTool(root, cfg) {
  let bag = [];
  const flush = () => { for (const f of bag) { try { f(); } catch { /* ignore */ } } bag = []; };
  const ctx = { preview: null, get bag() { return bag; } };
  simpleTool(root, {
    ...cfg,
    describe: cfg.describe || (async (f) => {
      const i = await elementInfo(f);
      if (!Number.isFinite(i.duration)) return '';
      return i.width ? `${formatTime(i.duration)} · ${i.width}×${i.height}` : formatTime(i.duration);
    }),
    options(state) {
      flush();
      ctx.preview = null;
      const parts = [];
      if (cfg.preview !== false && !cfg.multiple && state.files[0]) {
        ctx.preview = mediaPreview(state.files[0], bag, { audioOnly: cfg.audioOnly });
        parts.push(ctx.preview.el);
      }
      const node = cfg.options ? cfg.options(state, ctx) : null;
      if (!parts.length && !node) return null;
      return h('div', { class: 'mt-opts' }, parts, node);
    },
    run: (state, status) => cfg.run(state, status, ctx),
  });
  // Warm the engine in the background once a tool is opened, so the first run is quicker.
  if (cfg.preload !== false) setTimeout(() => { getFFmpeg().catch(() => {}); }, 1500);
  return flush;
}

/** Output name helper: "clip.mov" + "-trimmed" + "mp4" → "clip-trimmed.mp4" */
export function outName(file, suffix, ext) {
  const n = file.name;
  const i = n.lastIndexOf('.');
  const b = i > 0 ? n.slice(0, i) : n;
  return `${b}${suffix}.${ext}`;
}

/** MediaRecorder WebM files have no duration; seek to the end once so players can show and scrub it. */
export function fixInfiniteDuration(media) {
  media.addEventListener('loadedmetadata', () => {
    if (media.duration !== Infinity) return;
    const back = () => { media.removeEventListener('durationchange', back); media.currentTime = 0; };
    media.addEventListener('durationchange', back);
    media.currentTime = 1e101;
  }, { once: true });
  return media;
}
