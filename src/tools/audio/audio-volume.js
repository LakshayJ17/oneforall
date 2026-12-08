import { h, field, segmented, slider, checkbox } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, OGG, FLAC and more.',
    defaults: { mode: 'gain', gain: 6, limit: true, target: -14, fmt: 'same', bitrate: 192 },
    actionLabel: 'Apply',
    options(state, ctx) {
      const s = state.opts;
      // Live preview of the gain through WebAudio (boost beyond 100% needs a GainNode).
      let ac = null;
      let gainNode = null;
      const media = ctx.preview && ctx.preview.media;
      const setPreviewGain = () => { if (gainNode) gainNode.gain.value = s.mode === 'gain' ? Math.pow(10, s.gain / 20) : 1; };
      if (media) {
        media.addEventListener('play', () => {
          if (ac) return;
          try {
            ac = new AudioContext();
            gainNode = ac.createGain();
            ac.createMediaElementSource(media).connect(gainNode).connect(ac.destination);
            setPreviewGain();
          } catch { /* preview gain is optional */ }
        });
        ctx.bag.push(() => { if (ac) ac.close().catch(() => {}); });
      }
      const gainBox = h('div', { class: 'stack' },
        field('Volume change', slider(s.gain, { min: -30, max: 30, step: 1, format: (v) => `${v > 0 ? '+' : ''}${v} dB (${Math.round(Math.pow(10, v / 20) * 100)}%)`, onChange: (v) => { s.gain = v; setPreviewGain(); } })),
        checkbox('Prevent clipping / distortion (limiter)', s.limit, (v) => { s.limit = v; }),
        h('p', { class: 'field-hint' }, '+6 dB is about twice as loud in amplitude. Press play to preview the change.'));
      const normBox = h('div', { class: 'stack' },
        field('Target loudness', segmented([['-23', 'Broadcast (−23)'], ['-16', 'Podcast (−16)'], ['-14', 'Streaming (−14)'], ['-9', 'Loud (−9)']], String(s.target), (v) => { s.target = +v; })),
        h('p', { class: 'field-hint' }, 'Normalizes perceived loudness (EBU R128, LUFS) so files sound equally loud.'));
      const sync = () => { gainBox.hidden = s.mode !== 'gain'; normBox.hidden = s.mode !== 'norm'; setPreviewGain(); };
      sync();
      return h('div', { class: 'stack' },
        field('Mode', segmented([['gain', 'Adjust volume'], ['norm', 'Normalize loudness']], s.mode, (v) => { s.mode = v; sync(); })),
        gainBox, normBox,
        audioOutputFields(s, { allowSame: true }));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const fmt = resolveFormat(s.fmt, f);
      const name = inName(f);
      const duration = await getDuration(f, (x) => status.busy(x));
      let af;
      if (s.mode === 'gain') {
        if (s.gain === 0 && !s.limit) throw new Error('A 0 dB change would not change anything.');
        af = `volume=${s.gain}dB`;
        if (s.limit) af += ',alimiter=limit=0.97:level=false';
      } else {
        af = `loudnorm=I=${s.target}:TP=-1.5:LRA=11`;
      }
      const out = `out.${fmt}`;
      // loudnorm upsamples to 192 kHz internally; resample back to a normal rate.
      const extra = s.mode === 'norm' && !['opus'].includes(fmt) ? ['-ar', '48000'] : [];
      const args = ['-i', name, '-map', '0:a:0', '-af', af, ...audioArgs(fmt, { bitrate: s.bitrate }), ...extra, out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: s.mode === 'norm' ? 'Normalizing' : 'Adjusting volume' });
      return [{ name: outName(f, s.mode === 'norm' ? '-normalized' : `-${s.gain > 0 ? '+' : ''}${s.gain}dB`, fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}
