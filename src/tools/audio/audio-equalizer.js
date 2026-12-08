import { h, field, checkbox, button } from '../../ui.js';
import { fxTool, note } from './_audio2-common.js';

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
// One-octave peaking filters. Q ≈ 1.41 ↔ 1 octave bandwidth (same in WebAudio and ffmpeg).
const Q = 1.41;
export const PRESETS = {
  flat: ['Flat', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  bass: ['Bass boost', [7, 6, 4, 2, 0, 0, 0, 0, 0, 0]],
  bassCut: ['Bass reduce', [-8, -6, -4, -2, 0, 0, 0, 0, 0, 0]],
  treble: ['Treble boost', [0, 0, 0, 0, 0, 0, 2, 4, 6, 7]],
  vocal: ['Vocal / Podcast', [-4, -3, -1, 0, 2, 4, 4, 3, 1, 0]],
  loudness: ['Loudness', [6, 4, 2, 0, -1, -1, 0, 2, 4, 5]],
  rock: ['Rock', [5, 4, 2, -1, -2, -1, 2, 3, 4, 4]],
  pop: ['Pop', [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2]],
  electronic: ['Electronic', [5, 4, 1, 0, -2, 1, 0, 1, 4, 5]],
  acoustic: ['Acoustic', [3, 3, 2, 1, 1, 1, 2, 3, 2, 1]],
  phone: ['Small speakers', [-6, -4, 0, 2, 3, 3, 2, 1, 0, -2]],
};

const fmtF = (f) => (f >= 1000 ? `${f / 1000}k` : String(f));

export function eqFilter(gains, limit) {
  const parts = [];
  BANDS.forEach((f, i) => {
    const g = gains[i];
    if (!g) return;
    // The 16 kHz band would exceed Nyquist at low sample rates; ffmpeg clamps safely.
    parts.push(`equalizer=f=${f}:t=q:w=${Q}:g=${g}`);
  });
  if (!parts.length) parts.push('anull');
  // Boosts can push peaks above 0 dBFS: pre-attenuate by the max boost and limit.
  const maxBoost = Math.max(0, ...gains);
  if (limit && maxBoost > 0) parts.unshift(`volume=${(-maxBoost / 2).toFixed(1)}dB`);
  if (limit) parts.push('alimiter=limit=0.97:level=false');
  return parts.join(',');
}

export async function mount(root) {
  return fxTool(root, {
    actionLabel: 'Apply equalizer',
    label: 'Equalizing',
    suffix: '-eq',
    previewable: true,
    defaults: { gains: [...PRESETS.bass[1]], preset: 'bass', limit: true, live: true },
    controls(s, ctx) {
      // Live preview: route the original player through a matching BiquadFilter chain.
      let ac = null;
      let filters = [];
      let pre = null;
      const media = ctx.preview && ctx.preview.media;
      const applyLive = () => {
        if (!filters.length) return;
        const maxBoost = Math.max(0, ...s.gains);
        filters.forEach((bq, i) => { bq.gain.value = s.live ? s.gains[i] : 0; });
        pre.gain.value = s.live && s.limit && maxBoost > 0 ? Math.pow(10, -maxBoost / 2 / 20) : 1;
      };
      if (media && !media.hidden) {
        media.addEventListener('play', () => {
          if (ac) { ac.resume?.(); return; }
          try {
            ac = new AudioContext();
            const src = ac.createMediaElementSource(media);
            pre = ac.createGain();
            filters = BANDS.map((f) => { const b = ac.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.Q.value = Q; return b; });
            let node = src.connect(pre);
            for (const b of filters) node = node.connect(b);
            const comp = ac.createDynamicsCompressor();
            comp.threshold.value = -1; comp.ratio.value = 20; comp.attack.value = 0.003; comp.release.value = 0.1;
            node.connect(comp).connect(ac.destination);
            applyLive();
          } catch { /* live preview is optional */ }
        });
        ctx.bag.push(() => { if (ac) ac.close().catch(() => {}); });
      }

      const sliders = [];
      const vals = [];
      const eq = h('div', { class: 'a2-eq' }, BANDS.map((f, i) => {
        const val = h('span', { class: 'a2-eq-val' });
        const r = h('input', { type: 'range', min: -12, max: 12, step: 1, value: s.gains[i], 'aria-label': `${fmtF(f)}Hz gain`,
          oninput: (e) => { s.gains[i] = e.target.valueAsNumber; s.preset = 'custom'; markPreset(); show(i); applyLive(); } });
        sliders.push(r); vals.push(val);
        return h('div', { class: 'a2-eq-band' }, val, r, h('span', { class: 'a2-eq-f' }, `${fmtF(f)}Hz`));
      }));
      const show = (i) => { const g = s.gains[i]; vals[i].textContent = `${g > 0 ? '+' : ''}${g}`; };
      BANDS.forEach((_, i) => show(i));
      const presetBtns = {};
      const markPreset = () => Object.entries(presetBtns).forEach(([k, b]) => b.classList.toggle('active', k === s.preset));
      const presets = h('div', { class: 'a2-presets' }, Object.entries(PRESETS).map(([k, [label, g]]) => {
        const b = button(label, () => {
          s.gains = [...g]; s.preset = k;
          sliders.forEach((r, i) => { r.value = s.gains[i]; show(i); });
          markPreset(); applyLive();
        }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' });
        presetBtns[k] = b;
        return b;
      }));
      markPreset();
      return h('div', { class: 'stack' },
        field('Presets', presets),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '10-band equalizer (dB)'), eq),
        checkbox('Hear changes live while the player above is playing', s.live, (v) => { s.live = v; applyLive(); }),
        checkbox('Prevent clipping (auto headroom + limiter)', s.limit, (v) => { s.limit = v; applyLive(); }),
        note('Live preview runs in your browser; the export uses the same one-octave filters, so it sounds the same.'));
    },
    validate(s) { if (s.gains.every((g) => g === 0)) throw new Error('All bands are at 0 dB — move a slider or pick a preset.'); },
    filter: (s) => eqFilter(s.gains, s.limit),
  });
}
