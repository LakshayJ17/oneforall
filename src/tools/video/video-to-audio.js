import { h, field, select, uniqueNamer } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, outName, audioArgs, AUDIO_FORMATS, BITRATES, DEFAULT_BITRATE, LOSSLESS } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

// Codec → container for "keep original" stream copy.
const COPY = { aac: 'm4a', mp3: 'mp3', opus: 'opus', vorbis: 'ogg', flac: 'flac', alac: 'm4a', pcm_s16le: 'wav', pcm_s24le: 'wav', ac3: 'ac3', eac3: 'eac3' };

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    multiple: true,
    reorder: false,
    preview: false,
    dropLabel: 'Choose videos',
    dropHint: SIZE_HINT,
    defaults: { fmt: 'mp3', bitrate: 192 },
    actionLabel: 'Extract audio',
    options(state) {
      const s = state.opts;
      const brWrap = h('div');
      const drawBr = () => {
        if (s.fmt === 'copy' || LOSSLESS.has(s.fmt)) { brWrap.replaceChildren(); return; }
        const list = BITRATES[s.fmt];
        if (!list.includes(s.bitrate)) s.bitrate = DEFAULT_BITRATE[s.fmt];
        brWrap.replaceChildren(field('Bitrate', select(list.map((b) => [b, `${b} kbps`]), s.bitrate, (v) => { s.bitrate = +v; })));
      };
      drawBr();
      return h('div', { class: 'stack' },
        field('Format', select([...AUDIO_FORMATS, ['copy', 'Original (no re-encode)']], s.fmt, (v) => { s.fmt = v; drawBr(); })),
        brWrap,
        h('p', { class: 'note' }, '"Original" copies the audio track exactly as it is stored in the video: fastest, with no quality loss.'));
    },
    async run(state, status) {
      const items = [];
      const uniq = uniqueNamer();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const p = await ffProbe(f, (x) => status.busy(x));
        if (!p.hasAudio) throw new Error(`"${f.name}" has no audio track.`);
        const name = inName(f);
        let fmt = state.opts.fmt;
        let args;
        if (fmt === 'copy') {
          fmt = COPY[p.acodec] || 'mka';
          args = ['-i', name, '-vn', '-sn', '-dn', '-c:a', 'copy'];
          if (fmt === 'm4a') args.push('-movflags', '+faststart');
        } else {
          args = ['-i', name, ...audioArgs(fmt, { bitrate: state.opts.bitrate })];
        }
        const out = `out.${fmt}`;
        args.push(out);
        const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration: p.duration, label: state.files.length > 1 ? `Extracting (${i + 1}/${state.files.length})` : 'Extracting audio' });
        items.push({ name: uniq(outName(f, '', fmt)), blob: outBlob(res.data, MIME[fmt] || 'audio/x-matroska') });
      }
      return { items, zipName: 'extracted-audio.zip' };
    },
  });
}
