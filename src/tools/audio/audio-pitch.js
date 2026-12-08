import { h, field, slider, segmented } from '../../ui.js';
import { fxTool, note } from './_audio2-common.js';
import { atempoChain } from '../video/_media-common.js';

const SR = 44100;

/** Pitch shift keeping tempo: resample to change pitch, then time-stretch back with atempo. */
export function pitchFilter(semis, cents = 0) {
  const r = Math.pow(2, (semis + cents / 100) / 12);
  if (Math.abs(r - 1) < 1e-6) return 'anull';
  return `aresample=${SR},asetrate=${Math.round(SR * r)},aresample=${SR},${atempoChain(1 / r)}`;
}

export async function mount(root) {
  return fxTool(root, {
    actionLabel: 'Change pitch',
    label: 'Shifting pitch',
    defaults: { semis: 2, cents: 0 },
    suffix: (s) => `-pitch${s.semis >= 0 ? '+' : ''}${s.semis}${s.cents ? `.${Math.abs(s.cents)}c` : ''}`,
    controls(s) {
      const readout = h('div', { class: 'field-hint' });
      const upd = () => {
        const r = Math.pow(2, (s.semis + s.cents / 100) / 12);
        readout.textContent = `Frequency ratio ×${r.toFixed(4)} — e.g. A4 440 Hz → ${(440 * r).toFixed(1)} Hz. Tempo stays the same.`;
      };
      upd();
      return h('div', { class: 'stack' },
        field('Semitones', slider(s.semis, { min: -12, max: 12, step: 1, format: (v) => `${v > 0 ? '+' : ''}${v} st`, onChange: (v) => { s.semis = v; upd(); } })),
        field('Fine tune (cents)', slider(s.cents, { min: -100, max: 100, step: 1, format: (v) => `${v > 0 ? '+' : ''}${v}¢`, onChange: (v) => { s.cents = v; upd(); } })),
        readout,
        note('+12 semitones = one octave up. Shifts larger than ±5 semitones can sound artificial on voices.'));
    },
    validate(s) { if (!s.semis && !s.cents) throw new Error('Choose a pitch change other than 0.'); },
    filter: (s) => pitchFilter(s.semis, s.cents),
  });
}
