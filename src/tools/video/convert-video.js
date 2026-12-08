import { h, field, select, segmented, checkbox, uniqueNamer } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, VIDEO_FORMATS, QUALITIES, videoArgs, inName, runJob, getDuration, ffProbe, outName, EVEN } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

// Containers that can hold a stream copy of the given codecs.
const COPY_OK = {
  mp4: { v: ['h264', 'hevc', 'mpeg4', 'av1'], a: ['aac', 'mp3', 'ac3', 'eac3', 'opus', 'alac', 'flac'] },
  mov: { v: ['h264', 'hevc', 'mpeg4', 'prores', 'mjpeg'], a: ['aac', 'mp3', 'alac', 'pcm_s16le', 'pcm_s24le', 'ac3'] },
  mkv: { v: null, a: null },
  webm: { v: ['vp8', 'vp9', 'av1'], a: ['vorbis', 'opus'] },
  avi: { v: ['mpeg4', 'h264', 'mjpeg', 'msmpeg4v2'], a: ['mp3', 'ac3', 'pcm_s16le'] },
};

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    multiple: true,
    reorder: false,
    preview: false,
    dropLabel: 'Choose videos',
    dropHint: `MP4, MOV, WEBM, MKV, AVI, FLV, WMV, 3GP and more. ${SIZE_HINT}`,
    defaults: { fmt: 'mp4', quality: 'medium', remux: false },
    actionLabel: 'Convert',
    options: (state) => h('div', { class: 'stack' },
      field('Convert to', select(VIDEO_FORMATS, state.opts.fmt, (v) => { state.opts.fmt = v; })),
      field('Quality', segmented(QUALITIES, state.opts.quality, (v) => { state.opts.quality = v; })),
      checkbox('Fast remux (no re-encoding) when the codecs allow it', state.opts.remux, (v) => { state.opts.remux = v; }),
      h('p', { class: 'note' }, 'Remuxing only changes the container and keeps the original quality. If the codecs don\'t fit the new format, the video is re-encoded instead. WEBM encoding is slower than MP4.')),
    async run(state, status) {
      const { fmt, quality, remux } = state.opts;
      const items = [];
      const uniq = uniqueNamer();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const tag = state.files.length > 1 ? ` (${i + 1}/${state.files.length})` : '';
        const duration = await getDuration(f, (s) => status.busy(s));
        const name = inName(f);
        const out = `out.${fmt}`;
        let args = null;
        let note = '';
        if (remux) {
          const p = await ffProbe(f, (s) => status.busy(s));
          const rule = COPY_OK[fmt];
          const vOk = !p.hasVideo || !rule.v || rule.v.includes(p.vcodec);
          const aOk = !p.hasAudio || !rule.a || rule.a.includes(p.acodec);
          if (vOk && aOk) {
            args = ['-i', name, '-map', '0:v?', '-map', '0:a?', '-c', 'copy', '-sn', '-dn'];
            if (fmt === 'mp4' || fmt === 'mov') args.push('-movflags', '+faststart');
            args.push(out);
            note = 'remuxed, original quality';
          } else note = 're-encoded (codecs not compatible with remux)';
        }
        if (!args) args = ['-i', name, '-vf', EVEN, ...videoArgs(fmt, quality), out];
        const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: `Converting${tag}` });
        items.push({ name: uniq(outName(f, '', fmt)), blob: outBlob(res.data, MIME[fmt]), note });
      }
      return { items, zipName: 'converted-videos.zip' };
    },
  });
}
