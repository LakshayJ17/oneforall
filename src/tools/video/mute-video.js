import { h, uniqueNamer } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, getDuration, outName } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import { extOf } from '../../ui.js';

const KEEP = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'flv', '3gp', 'ts', 'mpg', 'mpeg', 'ogv', 'wmv'];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    multiple: true,
    reorder: false,
    preview: false,
    dropLabel: 'Choose videos',
    dropHint: SIZE_HINT,
    actionLabel: 'Remove audio',
    options: () => h('p', { class: 'note' }, 'The audio track is removed without re-encoding the video, so quality is unchanged and it is fast.'),
    async run(state, status) {
      const items = [];
      const uniq = uniqueNamer();
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const e = extOf(f.name);
        const ext = KEEP.includes(e) ? e : 'mkv';
        const name = inName(f);
        const out = `out.${ext}`;
        const duration = await getDuration(f, (s) => status.busy(s));
        const args = ['-i', name, '-map', '0:v', '-c', 'copy', '-an', '-sn', '-dn'];
        if (['mp4', 'mov', 'm4v'].includes(ext)) args.push('-movflags', '+faststart');
        args.push(out);
        const [res] = await runJob(status, { inputs: [{ name, file: f }], args, output: out, duration, label: state.files.length > 1 ? `Removing audio (${i + 1}/${state.files.length})` : 'Removing audio' });
        items.push({ name: uniq(outName(f, '-muted', ext)), blob: outBlob(res.data, MIME[ext] || f.type || 'video/mp4') });
      }
      return { items, zipName: 'muted-videos.zip' };
    },
  });
}
