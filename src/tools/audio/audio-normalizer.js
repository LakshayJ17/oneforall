import { h, field, segmented, numberInput, select } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { ffLog, dB } from './_media3-common.js';
import { parseLoudnorm } from './_media3-dsp.mjs';

/** Integrated loudness (LUFS), true peak (dBTP), loudness range and sample peak (dBFS) of the first audio stream. */
export async function measure(file, name, { onStatus, duration, onProgress } = {}) {
  const lines = await ffLog([{ name, file }], ['-i', name, '-map', '0:a:0', '-af', 'volumedetect,loudnorm=print_format=json', '-f', 'null', '-'], { onStatus, duration, onProgress });
  const m = parseLoudnorm(lines);
  if (!m) throw new Error('Could not measure this file. It may have no audio track.');
  const mv = /max_volume:\s*(-?[\d.]+|-?inf) dB/.exec(lines.join('\n'));
  m.peak = mv ? (/inf/.test(mv[1]) ? -Infinity : parseFloat(mv[1])) : m.tp;
  return m;
}

/** Decide the gain and whether a limiter is needed. Exported for tests. */
export function planGain(m, s) {
  if (s.mode === 'peak') return { gain: s.peakTarget - m.peak, limit: false };
  let gain = s.target - m.i;
  const over = m.tp + gain - s.ceiling;
  if (over > 0) {
    if (s.clip === 'reduce') return { gain: s.ceiling - m.tp, limit: false, reduced: over };
    return { gain, limit: true };
  }
  return { gain, limit: false };
}

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    multiple: true,
    reorder: false,
    audioOnly: true,
    dropLabel: 'Choose audio files',
    dropHint: 'One file or a whole batch: every file is brought to the same loudness. MP3, WAV, M4A, OGG, FLAC or video.',
    defaults: { mode: 'lufs', target: -16, custom: -18, ceiling: -1, clip: 'limit', peakTarget: -1, fmt: 'same', bitrate: 192 },
    actionLabel: 'Normalize',
    options(state) {
      const s = state.opts;
      const preset = [-14, -16, -23].includes(s.target) ? String(s.target) : 'custom';
      const customF = field('Custom target (LUFS)', numberInput(s.custom, { min: -40, max: -5, step: 0.5, onChange: (v) => { s.custom = v; if (Number.isFinite(v)) s.target = v; } }));
      customF.hidden = preset !== 'custom';
      const lufsBox = h('div', { class: 'stack' },
        field('Target loudness', segmented([['-14', '−14 Streaming'], ['-16', '−16 Podcast'], ['-23', '−23 Broadcast'], ['custom', 'Custom']], preset, (v) => { customF.hidden = v !== 'custom'; s.target = v === 'custom' ? s.custom : +v; }),
          'Integrated loudness, measured the EBU R128 / ITU-R BS.1770 way. Spotify and YouTube use about −14 LUFS, podcasts −16, TV broadcast −23.'),
        customF,
        h('div', { class: 'grid2' },
          field('True-peak ceiling (dBTP)', numberInput(s.ceiling, { min: -9, max: 0, step: 0.1, onChange: (v) => { if (Number.isFinite(v)) s.ceiling = Math.min(0, v); } })),
          field('If the target would clip', select([['limit', 'Use a limiter (reach the target)'], ['reduce', 'Stay quieter (no limiter)']], s.clip, (v) => { s.clip = v; }))));
      const peakBox = h('div', { class: 'stack' },
        field('Peak target (dBFS)', numberInput(s.peakTarget, { min: -20, max: 0, step: 0.1, onChange: (v) => { if (Number.isFinite(v)) s.peakTarget = Math.min(0, v); } }), 'The loudest sample is moved to this level. Perceived loudness can still differ between files.'));
      const show = () => { lufsBox.hidden = s.mode !== 'lufs'; peakBox.hidden = s.mode !== 'peak'; };
      show();
      return h('div', { class: 'stack' },
        field('Method', segmented([['lufs', 'Loudness (LUFS)'], ['peak', 'Peak']], s.mode, (v) => { s.mode = v; show(); })),
        lufsBox, peakBox, audioOutputFields(s, { allowSame: true }));
    },
    async run(state, status) {
      const s = state.opts;
      if (s.mode === 'lufs' && !(s.target <= -5 && s.target >= -40)) throw new Error('Choose a target between −40 and −5 LUFS.');
      const items = [];
      const n = state.files.length;
      for (let k = 0; k < n; k++) {
        const f = state.files[k];
        const tag = n > 1 ? `(${k + 1}/${n}) ` : '';
        const name = inName(f);
        const fmt = resolveFormat(s.fmt, f);
        const out = `out.${fmt}`;
        const D = await getDuration(f, (x) => status.busy(x));
        status.busy(`${tag}Measuring loudness...`);
        const m = await measure(f, name, { duration: D, onProgress: (p) => status.progress(p, `${tag}Measuring loudness... ${Math.round(p * 100)}%`) });
        if (!Number.isFinite(m.i) && s.mode === 'lufs') throw new Error(`${f.name} is silent (or too short to measure), so it cannot be normalized.`);
        if (!Number.isFinite(m.peak) && s.mode === 'peak') throw new Error(`${f.name} is silent, so it cannot be normalized.`);
        let plan = planGain(m, s);
        let after = null;
        let blob = null;
        // A limiter is not exact: measure the result, correct the gain, and finally trim so the true peak
        // is never above the ceiling (a plain gain after the limiter moves the true peak exactly).
        let post = 0;
        let lastMiss = Infinity;
        for (let pass = 0; pass < 5; pass++) {
          let af = `volume=${plan.gain.toFixed(2)}dB`;
          if (plan.limit) af += `,alimiter=limit=${Math.pow(10, (s.ceiling - 0.3) / 20).toFixed(4)}:level=false:attack=5:release=60`;
          if (post) af += `,volume=${post.toFixed(2)}dB`;
          const [res] = await runJob(status, { inputs: [{ name, file: f }], args: ['-i', name, '-map', '0:a:0', '-af', af, ...audioArgs(fmt, { bitrate: s.bitrate }), out], output: out, duration: D, label: `${tag}Normalizing` });
          blob = outBlob(res.data, MIME[fmt]);
          status.busy(`${tag}Checking the result...`);
          after = await measure(blob, `chk.${fmt}`, { duration: D });
          if (!plan.limit || pass === 4) break;
          const over = after.tp - s.ceiling;
          if (post || over > 0.05) {
            // Final step: only pull the level down until the peak fits.
            if (over <= 0.05) break;
            post -= over + 0.1;
            continue;
          }
          const miss = s.target - after.i;
          if (Math.abs(miss) <= 0.3) break;
          if (pass >= 3 || Math.abs(miss) > Math.abs(lastMiss) - 0.2) break;
          lastMiss = miss;
          plan = { ...plan, gain: plan.gain + miss };
        }
        const short = s.mode === 'lufs' && after.i < s.target - 0.5 && !plan.reduced;
        const note = s.mode === 'lufs'
          ? `${m.i.toFixed(1)} → ${after.i.toFixed(1)} LUFS · true peak ${dB(after.tp)} dBTP${plan.limit ? ' · limiter used' : ''}${short ? ` · ${(s.target - after.i).toFixed(1)} dB under the target: going louder would distort the peaks` : ''}${plan.reduced ? ` · kept ${plan.reduced.toFixed(1)} dB quieter to avoid clipping` : ''}`
          : `peak ${dB(m.peak)} → ${dB(after.peak)} dBFS · ${after.i.toFixed(1)} LUFS`;
        items.push({ name: outName(f, '-normalized', fmt), blob, note });
      }
      return { items, zipName: 'normalized-audio.zip' };
    },
  });
}
