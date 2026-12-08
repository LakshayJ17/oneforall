// Shared helpers for batch "media3".
import './_media3.css';
import { h } from '../../ui.js';
import { runFFmpeg } from '../../lib/ffmpeg.js';
import { inName } from '../video/_media-common.js';
import { parseReport } from '../video/media-info.js';

/** Run ffmpeg only for its log output (e.g. measurement filters). Never throws for "no output file". */
export async function ffLog(inputs, args, { onStatus, duration, onProgress } = {}) {
  const lines = [];
  await runFFmpeg({ inputs, args: ['-hide_banner', ...args, '-map', '0:a:0?', '-t', '0.02', '-ac', '1', '-ar', '8000', '-c:a', 'pcm_s16le', '-f', 'wav', 'm3_dummy.wav'], output: 'm3_dummy.wav', onLog: (l) => lines.push(l), onStatus, duration, onProgress, allowNonZero: true })
    .catch((e) => { if (!lines.some((l) => /Stream #|Duration:/.test(l))) throw e; });
  return lines;
}

const repCache = new WeakMap();
/** Full stream/metadata report for a file (media-info's parser): { format, duration, metadata, streams[], lines[] } */
export function probeReport(file, onStatus) {
  if (!repCache.has(file)) {
    const p = (async () => {
      const name = inName(file);
      const lines = [];
      await runFFmpeg({
        inputs: [{ name, file }],
        args: ['-hide_banner', '-i', name, '-t', '0', '-f', 'ffmetadata', 'm3_meta.txt'],
        output: 'm3_meta.txt',
        onStatus: (s) => onStatus && /Loading/.test(s) && onStatus(s),
        onLog: (l) => lines.push(l),
      }).catch((e) => { if (!lines.some((l) => /Stream #|Duration:/.test(l))) throw e; });
      const cut = lines.findIndex((l) => /^Output #0/.test(l.trim()));
      const info = parseReport(cut > 0 ? lines.slice(0, cut) : lines);
      info.lines = lines;
      return info;
    })();
    p.catch(() => repCache.delete(file));
    repCache.set(file, p);
  }
  return repCache.get(file);
}

/** Definition list from [[key, value], ...] (skips empty values). */
export function kv(rows) {
  return h('dl', { class: 'm3-kv' }, rows.filter((r) => r && r[1] != null && r[1] !== '').flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

export const dB = (v, digits = 1) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(digits)}` : '−∞');
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

/** Chip-style single choice built from secondary buttons. Returns { el, set(value) }. */
export function chips(options, value, onChange) {
  const btns = options.map(([v, l]) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm' + (v === value ? ' on' : ''), 'aria-pressed': String(v === value), 'data-v': v,
    onclick: () => { set(v); onChange && onChange(v); } }, l));
  function set(v) { btns.forEach((b) => { const on = b.dataset.v === String(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
  return { el: h('div', { class: 'm3-chips', role: 'group' }, btns), set };
}

/** True when an audio stream of codec `acodec` can be copied as-is into `fmt` (mp4/mov or webm). */
export const audioCopyable = (fmt, acodec) => (fmt === 'webm' ? /vorbis|opus/.test(acodec || '') : /aac|mp3|alac/.test(acodec || ''));
/** Replace the audio encoder in videoArgs() output with a stream copy when possible (the sound is untouched). */
export function copyAudioArgs(enc, fmt, acodec) {
  const i = enc.indexOf('-c:a');
  if (i >= 0 && audioCopyable(fmt, acodec)) enc.splice(i, 4, '-c:a', 'copy');
  return enc;
}
