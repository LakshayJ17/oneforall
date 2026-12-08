import { h, uniqueNamer } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs } from '../video/_media-common.js';
import { audioOutputFields } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    multiple: true,
    reorder: false,
    preview: false,
    dropLabel: 'Choose audio files',
    dropHint: 'MP3, WAV, M4A, AAC, OGG, OPUS, FLAC, WMA, AIFF, AMR, and video files too.',
    defaults: { fmt: 'mp3', bitrate: 192, sampleRate: 0, channels: 0 },
    actionLabel: 'Convert',
    options: (state) => h('div', { class: 'stack' },
      audioOutputFields(state.opts, { advanced: true }),
      h('p', { class: 'note' }, 'MP3 plays everywhere. M4A/AAC and OPUS sound better at the same size. WAV and FLAC are lossless.')),
    async run(state, status) {
      const { fmt, bitrate, sampleRate, channels } = state.opts;
      const items = [];
      const uniq = uniqueNamer();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const name = inName(f);
        const out = `out.${fmt}`;
        const duration = await getDuration(f, (x) => status.busy(x));
        const args = ['-i', name, '-map', '0:a:0', ...audioArgs(fmt, { bitrate, sampleRate, channels }), out];
        const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: state.files.length > 1 ? `Converting (${i + 1}/${state.files.length})` : 'Converting' });
        items.push({ name: uniq(outName(f, '', fmt)), blob: outBlob(res.data, MIME[fmt]) });
      }
      return { items, zipName: 'converted-audio.zip' };
    },
  });
}
