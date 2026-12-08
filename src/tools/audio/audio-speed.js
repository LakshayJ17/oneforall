import { h, field, segmented, numberInput } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, ffProbe, outName, audioArgs, atempoChain } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const SPEEDS = [['0.5', '0.5×'], ['0.75', '0.75×'], ['0.9', '0.9×'], ['1.1', '1.1×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×'], ['custom', 'Custom']];

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, OGG, FLAC and more.',
    defaults: { speed: '1.25', custom: 1.5, pitch: 'keep', fmt: 'same', bitrate: 192 },
    actionLabel: 'Change speed',
    options(state, ctx) {
      const s = state.opts;
      const media = ctx.preview && ctx.preview.media;
      const sp = () => (s.speed === 'custom' ? s.custom : +s.speed);
      const customF = field('Custom speed (0.25× – 4×)', numberInput(s.custom, { min: 0.25, max: 4, step: 0.05, onChange: (v) => { s.custom = v; upd(); } }));
      const upd = () => {
        customF.hidden = s.speed !== 'custom';
        const v = sp();
        if (media && v >= 0.25 && v <= 4) { media.playbackRate = v; media.preservesPitch = s.pitch === 'keep'; }
      };
      upd();
      return h('div', { class: 'stack' },
        field('Speed', segmented(SPEEDS, s.speed, (v) => { s.speed = v; upd(); })),
        customF,
        field('Pitch', segmented([['keep', 'Keep original pitch'], ['shift', 'Change with speed (chipmunk)']], s.pitch, (v) => { s.pitch = v; upd(); })),
        h('p', { class: 'field-hint' }, 'The player above previews the result.'),
        audioOutputFields(s, { allowSame: true }));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const v = s.speed === 'custom' ? s.custom : +s.speed;
      if (!(v >= 0.25 && v <= 4)) throw new Error('Speed must be between 0.25× and 4×.');
      if (v === 1) throw new Error('Speed 1× would not change anything.');
      const p = await ffProbe(f, (x) => status.busy(x));
      if (!p.hasAudio) throw new Error('No audio track found.');
      const fmt = resolveFormat(s.fmt, f);
      const sr = p.sampleRate || 44100;
      const af = s.pitch === 'keep' ? atempoChain(v) : `asetrate=${Math.round(sr * v)},aresample=${sr}`;
      const name = inName(f);
      const out = `out.${fmt}`;
      const args = ['-i', name, '-map', '0:a:0', '-af', af, ...audioArgs(fmt, { bitrate: s.bitrate }), out];
      const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: p.duration / v, label: 'Changing speed' });
      return [{ name: outName(f, `-${v}x`, fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}
