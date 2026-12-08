import { h, field, select, segmented } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, SIZE_HINT, inName, runJob, ffProbe, videoArgs, QUALITIES } from './_media-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

const RES = [['first', 'Same as first clip'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']];

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    multiple: true,
    minFiles: 2,
    dropLabel: 'Choose videos',
    dropHint: `Select two or more clips, then drag to set the order. ${SIZE_HINT}`,
    defaults: { mode: 'encode', res: 'first', fmt: 'mp4', quality: 'medium' },
    actionLabel: 'Merge videos',
    options(state) {
      const s = state.opts;
      const enc = h('div', { class: 'stack' },
        field('Output size', select(RES, s.res, (v) => { s.res = v; })),
        h('div', { class: 'grid2' },
          field('Format', select([['mp4', 'MP4'], ['webm', 'WEBM'], ['mkv', 'MKV'], ['mov', 'MOV']], s.fmt, (v) => { s.fmt = v; })),
          field('Quality', select(QUALITIES, s.quality, (v) => { s.quality = v; }))),
        h('p', { class: 'note' }, 'Clips with different sizes are scaled to fit and centered with black bars. Clips without sound get silence.'));
      const fast = h('p', { class: 'note' }, 'Joins clips without re-encoding: instant and lossless, but every clip must have the same codecs, resolution and audio layout (e.g. parts recorded by the same camera).');
      const sync = () => { enc.hidden = s.mode !== 'encode'; fast.hidden = s.mode !== 'fast'; };
      sync();
      return h('div', { class: 'stack' },
        field('Method', segmented([['encode', 'Re-encode (any clips)'], ['fast', 'Fast join (same format)']], s.mode, (v) => { s.mode = v; sync(); })),
        enc, fast);
    },
    async run(state, status) {
      const s = state.opts;
      const files = state.files;
      const probes = [];
      for (const f of files) {
        status.busy(`Reading ${f.name}...`);
        const p = await ffProbe(f, (x) => status.busy(x));
        if (!p.hasVideo) throw new Error(`"${f.name}" has no video stream.`);
        if (!Number.isFinite(p.duration)) throw new Error(`Could not read the length of "${f.name}".`);
        probes.push(p);
      }
      const total = probes.reduce((a, p) => a + p.duration, 0);
      const inputs = files.map((f, i) => ({ name: inName(f, i), file: f }));

      if (s.mode === 'fast') {
        const a = probes[0];
        const bad = probes.findIndex((p) => p.vcodec !== a.vcodec || p.width !== a.width || p.height !== a.height || p.hasAudio !== a.hasAudio || (p.hasAudio && (p.acodec !== a.acodec || p.sampleRate !== a.sampleRate)));
        if (bad > 0) throw new Error(`"${files[bad].name}" doesn't match the first clip (codec, size or audio differ). Use "Re-encode" instead.`);
        const ext = ['h264', 'hevc'].includes(a.vcodec) ? 'mp4' : ['vp8', 'vp9'].includes(a.vcodec) ? 'webm' : 'mkv';
        const list = inputs.map((i) => `file '${i.name}'`).join('\n');
        const out = `out.${ext}`;
        const args = ['-f', 'concat', '-safe', '0', '-i', 'list.txt', '-map', '0:v', '-map', '0:a?', '-c', 'copy'];
        if (ext === 'mp4') args.push('-movflags', '+faststart');
        args.push(out);
        const [res] = await runJob(status, { inputs: [...inputs, { name: 'list.txt', file: new TextEncoder().encode(list) }], args, output: out, duration: total, label: 'Joining' });
        return [{ name: `merged.${ext}`, blob: outBlob(res.data, MIME[ext]), note: `${files.length} clips` }];
      }

      // Target canvas.
      let W, H;
      if (s.res === 'first') { W = probes[0].width; H = probes[0].height; } else {
        const t = +s.res;
        const landscape = probes[0].width >= probes[0].height;
        const ar = probes[0].width / probes[0].height;
        if (landscape) { H = t; W = Math.round(t * ar); } else { W = t; H = Math.round(t / ar); }
      }
      W = Math.max(2, Math.round(W / 2) * 2);
      H = Math.max(2, Math.round(H / 2) * 2);
      const fps = Math.min(60, Math.round(probes[0].fps || 30)) || 30;
      const parts = [];
      const extra = [];
      let concatIn = '';
      probes.forEach((p, i) => {
        parts.push(`[${i}:v:0]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        if (p.hasAudio) {
          parts.push(`[${i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=0:${p.duration.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`);
        } else {
          parts.push(`anullsrc=r=48000:cl=stereo,atrim=0:${p.duration.toFixed(3)},aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
        }
        concatIn += `[v${i}][a${i}]`;
      });
      parts.push(`${concatIn}concat=n=${files.length}:v=1:a=1[v][a]`);
      const fmt = s.fmt;
      const out = `out.${fmt}`;
      const args = [...inputs.flatMap((i) => ['-i', i.name]), ...extra, '-filter_complex', parts.join(';'), '-map', '[v]', '-map', '[a]', ...videoArgs(fmt, s.quality), out];
      const [res] = await runJob(status, { inputs, args, output: out, duration: total, label: 'Merging' });
      return [{ name: `merged.${fmt}`, blob: outBlob(res.data, MIME[fmt]), note: `${files.length} clips · ${W}×${H}` }];
    },
  });
}
