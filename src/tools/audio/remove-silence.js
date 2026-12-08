import { h, field, slider, segmented } from '../../ui.js';
import { fxTool, note } from './_audio2-common.js';
import { probeMedia } from '../../lib/ffmpeg.js';
import { formatTime } from '../../ui.js';

export function silenceFilter(s) {
  const th = `${s.threshold}dB`;
  const pad = (s.keep / 1000).toFixed(3);
  const minDur = s.minLen.toFixed(2);
  const trimStart = `silenceremove=start_periods=1:start_duration=0:start_threshold=${th}:start_silence=${pad}:detection=peak`;
  if (s.mode === 'ends') {
    // Trim the beginning, then reverse and trim the (former) end.
    return `${trimStart},areverse,${trimStart},areverse`;
  }
  return `${trimStart},silenceremove=stop_periods=-1:stop_duration=${minDur}:stop_threshold=${th}:stop_silence=${pad}:detection=peak`;
}

export async function mount(root) {
  return fxTool(root, {
    actionLabel: 'Remove silence',
    label: 'Removing silence',
    suffix: '-nosilence',
    defaults: { mode: 'all', threshold: -45, minLen: 0.5, keep: 150 },
    controls(s) {
      return h('div', { class: 'stack' },
        field('Remove', segmented([['all', 'All silent gaps'], ['ends', 'Only start & end']], s.mode, (v) => { s.mode = v; })),
        field('Silence threshold', slider(s.threshold, { min: -70, max: -20, step: 1, format: (v) => `${v} dB`, onChange: (v) => { s.threshold = v; } }),
          'Anything quieter than this counts as silence. Raise it (e.g. −35 dB) for noisy recordings.'),
        field('Minimum silence length', slider(s.minLen, { min: 0.1, max: 5, step: 0.1, format: (v) => `${v.toFixed(1)} s`, onChange: (v) => { s.minLen = v; } }),
          'Shorter pauses are left alone (applies to gaps in the middle).'),
        field('Keep padding', slider(s.keep, { min: 0, max: 1000, step: 50, format: (v) => `${v} ms`, onChange: (v) => { s.keep = v; } }),
          'Silence left at each cut so speech doesn\'t sound chopped.'),
        note('Tip: for podcasts and voice notes, −40 dB / 0.5 s / 150 ms works well.'));
    },
    filter: silenceFilter,
    async after(item, { duration }) {
      const info = await probeMedia(new File([item.blob], item.name, { type: item.blob.type }));
      if (Number.isFinite(info.duration) && Number.isFinite(duration)) {
        const cut = Math.max(0, duration - info.duration);
        item.note = `${formatTime(duration)} → ${formatTime(info.duration)} (removed ${formatTime(cut)}, ${((cut / duration) * 100).toFixed(0)}%)`;
      }
    },
  });
}
