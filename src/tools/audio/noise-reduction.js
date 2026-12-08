import { h, field, slider, segmented, checkbox } from '../../ui.js';
import { fxTool, note, decodeAudio } from './_audio2-common.js';

const STRENGTH = { light: { nr: 10, s: 3 }, medium: { nr: 18, s: 15 }, strong: { nr: 28, s: 60 } };

/** Estimate the background noise level (dBFS): RMS of the quietest 10% of 50 ms frames. */
export function estimateNoiseDb(ab) {
  const sr = ab.sampleRate;
  const frame = Math.round(sr * 0.05);
  const chans = [];
  for (let c = 0; c < ab.numberOfChannels; c++) chans.push(ab.getChannelData(c));
  const n = Math.floor(ab.length / frame);
  if (n < 4) return -60;
  const lv = [];
  for (let f = 0; f < n; f++) {
    let s = 0;
    for (const d of chans) for (let i = f * frame; i < (f + 1) * frame; i++) s += d[i] * d[i];
    const rms = s / (frame * chans.length);
    if (rms > 1e-12) lv.push(10 * Math.log10(rms)); // skip digital silence
  }
  if (!lv.length) return -90;
  lv.sort((a, b) => a - b);
  return lv[Math.floor(lv.length * 0.1)];
}

export async function mount(root) {
  const cache = new WeakMap();
  const noiseOf = (f) => {
    if (!cache.has(f)) { const p = decodeAudio(f).then(estimateNoiseDb); p.catch(() => cache.delete(f)); cache.set(f, p); }
    return cache.get(f);
  };
  return fxTool(root, {
    actionLabel: 'Reduce noise',
    label: 'Reducing noise',
    suffix: '-denoised',
    defaults: { level: 'medium', auto: true, nf: -40, method: 'fft', highpass: true, hum: 'off', voice: false, detected: null },
    controls(s, ctx, state) {
      const f = state.files[0];
      const detected = h('div', { class: 'note' }, 'Measuring background noise…');
      const nfField = field('Noise floor (manual)', slider(s.nf, { min: -80, max: -20, step: 1, format: (v) => `${v} dB`, onChange: (v) => { s.nf = v; } }),
        'Set it a bit above the hiss level. Too low = little effect; too high = muffled sound.');
      const sync = () => { nfField.hidden = s.auto; };
      sync();
      s.detected = null;
      noiseOf(f).then((db) => {
        s.detected = db;
        detected.textContent = db < -75 ? 'This recording is already very clean (background below −75 dBFS).' : `Detected background noise: about ${db.toFixed(0)} dBFS.`;
      }).catch(() => { detected.textContent = 'Could not measure the noise level automatically — set the noise floor manually.'; s.auto = false; sync(); });
      return h('div', { class: 'stack' },
        detected,
        field('Strength', segmented([['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']], s.level, (v) => { s.level = v; })),
        field('Method', segmented([['fft', 'Spectral (hiss, fans)'], ['nlm', 'Non-local means'], ['both', 'Both']], s.method, (v) => { s.method = v; }),
          'Spectral is fast and works for most steady noise. Non-local means is slower but can sound more natural on voice.'),
        checkbox('Detect the noise level automatically', s.auto, (v) => { s.auto = v; sync(); }),
        nfField,
        field('Remove electrical hum', segmented([['off', 'Off'], ['50', '50 Hz (EU/Asia)'], ['60', '60 Hz (Americas)']], s.hum, (v) => { s.hum = v; })),
        checkbox('Cut low rumble (high-pass 80 Hz)', s.highpass, (v) => { s.highpass = v; }),
        checkbox('Voice focus (also cut above 12 kHz)', s.voice, (v) => { s.voice = v; }),
        note('Use "Preview 10 s" on a noisy part to compare. Works best on steady noise (hiss, hum, fans, air conditioning) — not on background voices or music.'));
    },
    validate(s) {
      if (s.auto && s.detected == null) throw new Error('Still measuring the noise level — try again in a moment, or set it manually.');
    },
    filter(s) {
      const f = [];
      const st = STRENGTH[s.level] || STRENGTH.medium;
      if (s.highpass) f.push('highpass=f=80');
      if (s.hum !== 'off') {
        const base = +s.hum;
        for (let k = 1; k <= 4; k++) f.push(`bandreject=f=${base * k}:width_type=q:w=30`);
      }
      const nf = Math.round(Math.min(-20, Math.max(-80, s.auto ? s.detected + 10 : s.nf)));
      if (s.method === 'fft' || s.method === 'both') f.push(`afftdn=nr=${st.nr}:nf=${nf}`);
      if (s.method === 'nlm' || s.method === 'both') f.push(`anlmdn=s=${st.s}`);
      if (s.voice) f.push('lowpass=f=12000');
      return f.join(',');
    },
  });
}
