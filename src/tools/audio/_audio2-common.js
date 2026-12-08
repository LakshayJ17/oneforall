// Shared helpers for the audio tools.
import './_audio2.css';
import { h, button, icon, formatTime } from '../../ui.js';
import { runFFmpeg, outBlob, MIME } from '../../lib/ffmpeg.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs, ffProbe } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';

export { MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs, audioOutputFields, resolveFormat, outBlob, MIME };

/* ------------------------------------------------------------------ */
/* WAV                                                                 */
/* ------------------------------------------------------------------ */

/** Encode Float32 channel arrays as a 16-bit PCM WAV Blob. */
export function encodeWav(channels, sampleRate) {
  const nCh = channels.length;
  const len = channels[0].length;
  const dataBytes = len * nCh * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nCh, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * nCh * 2, true); v.setUint16(32, nCh * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, dataBytes, true);
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < nCh; c++) {
      let s = channels[c][i];
      s = s > 1 ? 1 : s < -1 ? -1 : s;
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** AudioBuffer → WAV Blob */
export function audioBufferToWav(ab) {
  const ch = [];
  for (let c = 0; c < ab.numberOfChannels; c++) ch.push(ab.getChannelData(c));
  return encodeWav(ch, ab.sampleRate);
}

/* ------------------------------------------------------------------ */
/* Decoding                                                            */
/* ------------------------------------------------------------------ */

/**
 * Decode any audio/video file to an AudioBuffer. Uses the browser decoder, falling back to
 * ffmpeg (→ WAV) for formats the browser can't decode.
 */
export async function decodeAudio(file, onStatus) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error('Your browser does not support the Web Audio API.');
  const ctx = new AC();
  try {
    try {
      return await ctx.decodeAudioData(await file.arrayBuffer());
    } catch {
      onStatus && onStatus('Decoding with the media engine...');
      const name = inName(file);
      const [res] = await runFFmpeg({
        inputs: [{ name, file }],
        args: ['-i', name, '-map', '0:a:0', '-c:a', 'pcm_f32le', 'dec.wav'],
        output: 'dec.wav',
        onStatus,
      }).catch(() => { throw new Error('This file has no audio track the browser can read.'); });
      return await ctx.decodeAudioData(res.data.buffer.slice(res.data.byteOffset, res.data.byteOffset + res.data.byteLength));
    }
  } finally {
    ctx.close?.();
  }
}

/** Resample / downmix an AudioBuffer with OfflineAudioContext. */
export async function resample(ab, sampleRate, channels = 1) {
  const len = Math.max(1, Math.ceil(ab.duration * sampleRate));
  const off = new OfflineAudioContext(channels, len, sampleRate);
  const src = off.createBufferSource();
  src.buffer = ab;
  src.connect(off.destination);
  src.start();
  return off.startRendering();
}

/** Mono Float32 mix of an AudioBuffer. */
export function monoMix(ab) {
  if (ab.numberOfChannels === 1) return ab.getChannelData(0);
  const out = new Float32Array(ab.length);
  for (let c = 0; c < ab.numberOfChannels; c++) {
    const d = ab.getChannelData(c);
    for (let i = 0; i < d.length; i++) out[i] += d[i];
  }
  const k = 1 / ab.numberOfChannels;
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return out;
}

/**
 * Turn a WAV blob into the requested format (WAV is returned as-is).
 * Returns { blob, ext }.
 */
export async function encodeFrom(wav, fmt, { bitrate, status, duration, label = 'Encoding', extraArgs = [] } = {}) {
  if (fmt === 'wav' && !extraArgs.length) return { blob: wav, ext: 'wav' };
  const out = `out.${fmt}`;
  const [res] = await runJob(status, {
    inputs: [{ name: 'src.wav', file: wav }],
    args: ['-i', 'src.wav', ...extraArgs, ...audioArgs(fmt, { bitrate }), out],
    output: out, duration, label,
  });
  return { blob: outBlob(res.data, MIME[fmt]), ext: fmt };
}

/** Let the UI paint between heavy chunks. */
export const yieldUI = () => new Promise((r) => setTimeout(r, 0));

/* ------------------------------------------------------------------ */
/* Simple "apply an audio filter" scaffold with a short preview         */
/* ------------------------------------------------------------------ */

/**
 * cfg = {
 *   dropHint, actionLabel, label (progress verb), suffix (file name suffix),
 *   defaults, controls(s, ctx) → Node, filter(s, info) → string (-af chain) | { complex, map },
 *   needsInfo: bool (probe sample rate/channels via ffmpeg before building the filter),
 *   validate(s, info) → throws, previewable (default true), outDuration(s, dur) → seconds
 * }
 */
export function fxTool(root, cfg) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: cfg.dropHint || 'MP3, WAV, M4A, OGG, FLAC, or a video file. Processing happens on your device.',
    defaults: { fmt: 'same', bitrate: 192, ...cfg.defaults },
    actionLabel: cfg.actionLabel || 'Apply',
    options(state, ctx) {
      const s = state.opts;
      const controls = cfg.controls(s, ctx, state);
      const parts = [controls];
      if (cfg.previewable !== false) parts.push(previewBox(state, ctx, cfg));
      parts.push(audioOutputFields(s, { allowSame: true }));
      return h('div', { class: 'stack' }, parts);
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const fmt = resolveFormat(s.fmt, f);
      const name = inName(f);
      const duration = await getDuration(f, (x) => status.busy(x));
      const info = cfg.needsInfo ? await probeAudio(f, status) : null;
      cfg.validate && cfg.validate(s, info);
      const out = `out.${fmt}`;
      const args = ['-i', name, ...filterArgs(cfg.filter(s, info, f)), ...audioArgs(fmt, { bitrate: s.bitrate }), out];
      const outDur = cfg.outDuration ? cfg.outDuration(s, duration) : duration;
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: outDur, label: cfg.label || 'Processing' });
      const blob = outBlob(res.data, MIME[fmt]);
      const item = { name: outName(f, typeof cfg.suffix === 'function' ? cfg.suffix(s) : cfg.suffix, fmt), blob };
      if (cfg.after) await cfg.after(item, { duration, s });
      return [item];
    },
  });
}

/** -af chain or -filter_complex graph → ffmpeg args */
export function filterArgs(f) {
  if (typeof f === 'string') return ['-map', '0:a:0', '-af', f];
  return ['-filter_complex', f.complex, '-map', f.map || '[out]'];
}

/** Channels / sample rate via ffmpeg header read (cached per file by ffProbe). */
export async function probeAudio(file, status) {
  const i = await ffProbe(file, (x) => status && status.busy(x));
  if (!i.hasAudio) throw new Error('This file has no audio track.');
  return i;
}

/** "Preview 10 s" - renders a short excerpt with the current settings, plays it next to the original. */
function previewBox(state, ctx, cfg) {
  const player = h('audio', { class: 'a2-prev-audio', controls: true, hidden: true });
  const msg = h('span', { class: 'a2-prev-msg' }, 'Hear the effect on 10 seconds before processing the whole file.');
  let url = null;
  ctx.bag.push(() => { if (url) URL.revokeObjectURL(url); });
  const btn = button('Preview 10 s', async () => {
    const f = state.files[0];
    const s = state.opts;
    btn.disabled = true;
    msg.textContent = 'Rendering preview...';
    try {
      const media = ctx.preview && ctx.preview.media;
      const dur = await getDuration(f);
      let start = media && !media.hidden && Number.isFinite(media.currentTime) ? media.currentTime : 0;
      if (Number.isFinite(dur) && start > dur - 10) start = Math.max(0, dur - 10);
      const info = cfg.needsInfo ? await probeAudio(f) : null;
      cfg.validate && cfg.validate(s, info);
      const name = inName(f);
      const fa = cfg.filter(s, info, f);
      const [res] = await runFFmpeg({
        inputs: [{ name, file: f }],
        args: ['-ss', start.toFixed(2), '-t', '10', '-i', name, ...filterArgs(fa), '-c:a', 'pcm_s16le', 'prev.wav'],
        output: 'prev.wav',
        onStatus: (x) => { if (/Loading/.test(x)) msg.textContent = x; },
      });
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([res.data], { type: 'audio/wav' }));
      player.src = url;
      player.hidden = false;
      if (media && !media.paused) media.pause();
      player.play().catch(() => {});
      msg.textContent = `Preview from ${formatTime(start)} (move the original player to preview another part).`;
    } catch (e) {
      msg.textContent = e.message || String(e);
    } finally {
      btn.disabled = false;
    }
  }, { variant: 'secondary', iconName: 'Headphones', class: 'btn btn-secondary btn-sm' });
  return h('div', { class: 'a2-prev' }, h('div', { class: 'a2-prev-head' }, btn, msg), player);
}

/** Small info banner. */
export function note(text, kind = '') {
  return h('div', { class: `note ${kind}` }, text);
}

export function badge(text, iconName) {
  return h('span', { class: 'pill' }, iconName ? icon(iconName, 12) : null, text);
}
