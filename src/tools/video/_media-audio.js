// Output-format controls shared by the audio tools.
import { h, field, select } from '../../ui.js';
import { AUDIO_FORMATS, BITRATES, DEFAULT_BITRATE, LOSSLESS, sameAudioFormat } from './_media-common.js';

/**
 * Format + bitrate (+ optional sample rate / channels) controls bound to state object `s`
 * (keys: fmt, bitrate, sampleRate, channels). With allowSame, fmt 'same' keeps the input's format.
 */
export function audioOutputFields(s, { allowSame = false, advanced = false } = {}) {
  const brWrap = h('div');
  const srSel = select([['0', 'Original'], ['48000', '48 kHz'], ['44100', '44.1 kHz'], ['32000', '32 kHz'], ['22050', '22.05 kHz'], ['16000', '16 kHz']], s.sampleRate || '0', (v) => { s.sampleRate = +v || 0; });
  const srField = field('Sample rate', srSel);
  const draw = () => {
    const f = s.fmt;
    srField.hidden = f === 'opus';
    if (f === 'same' || LOSSLESS.has(f)) { brWrap.replaceChildren(); return; }
    const list = BITRATES[f];
    if (!list.includes(s.bitrate)) s.bitrate = DEFAULT_BITRATE[f];
    brWrap.replaceChildren(field('Bitrate', select(list.map((b) => [b, `${b} kbps${b === DEFAULT_BITRATE[f] ? ' (recommended)' : ''}`]), s.bitrate, (v) => { s.bitrate = +v; })));
  };
  const fmts = allowSame ? [['same', 'Same as input'], ...AUDIO_FORMATS] : AUDIO_FORMATS;
  const out = h('div', { class: 'stack' },
    h('div', { class: 'grid2' }, field('Output format', select(fmts, s.fmt, (v) => { s.fmt = v; draw(); })), brWrap));
  if (advanced) {
    out.append(h('div', { class: 'grid2' }, srField,
      field('Channels', select([['0', 'Original'], ['2', 'Stereo'], ['1', 'Mono']], String(s.channels || 0), (v) => { s.channels = +v || 0; }))));
  }
  draw();
  return out;
}

/** Resolve 'same' to a concrete format for a file. */
export function resolveFormat(fmt, file) {
  return fmt === 'same' ? sameAudioFormat(file) : fmt;
}
