import { h, field, segmented, slider, checkbox, formatTime } from '../../ui.js';
import { mediaTool, VIDEO_ACCEPT, AUDIO_ACCEPT, SIZE_HINT, inName, runJob, outName, getDuration, ffProbe, elementInfo, parseTime, timeStr } from './_media-common.js';
import { audioCodecFor, copyExt } from './_video2-common.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';

export async function mount(root) {
  return mediaTool(root, {
    accept: VIDEO_ACCEPT,
    dropLabel: 'Choose a video',
    dropHint: SIZE_HINT,
    defaults: { mode: 'replace', audio: null, videoVol: 100, musicVol: 100, loop: true, offset: 0, skip: 0, fade: 2 },
    actionLabel: 'Add audio',
    options(state) {
      const s = state.opts;
      const info = h('div', { class: 'mt-info' });
      const audioIn = h('input', { type: 'file', accept: AUDIO_ACCEPT, class: 'input', style: { paddingTop: '8px' },
        onchange: async (e) => {
          s.audio = e.target.files[0] || null;
          info.textContent = '';
          if (s.audio) { const i = await elementInfo(s.audio); info.textContent = `${s.audio.name} · ${Number.isFinite(i.duration) ? formatTime(i.duration) : 'length unknown'}`; }
        } });
      const mixBox = h('div', {}, field('Original video sound', slider(s.videoVol, { min: 0, max: 200, step: 5, format: (v) => `${v}%`, onChange: (v) => { s.videoVol = v; } })));
      mixBox.hidden = s.mode !== 'mix';
      const tIn = (key) => { const i = h('input', { class: 'input mono', value: timeStr(s[key]), onchange: () => { const t = parseTime(i.value); if (Number.isFinite(t)) s[key] = t; i.value = timeStr(s[key]); } }); return i; };
      return h('div', { class: 'stack' },
        field('Audio file (MP3, WAV, M4A, OGG...)', audioIn), info,
        field('How to add it', segmented([['replace', 'Replace original audio'], ['mix', 'Mix with original audio']], s.mode, (v) => { s.mode = v; mixBox.hidden = v !== 'mix'; })),
        field('New audio volume', slider(s.musicVol, { min: 0, max: 200, step: 5, format: (v) => `${v}%`, onChange: (v) => { s.musicVol = v; } })),
        mixBox,
        h('div', { class: 'grid2' },
          field('Start the audio at (video time)', tIn('offset')),
          field('Skip into the audio by', tIn('skip'))),
        checkbox('Loop the audio if it is shorter than the video', s.loop, (v) => { s.loop = v; }),
        field('Fade out at the end', slider(s.fade, { min: 0, max: 10, step: 0.5, format: (v) => (v ? `${v}s` : 'Off'), onChange: (v) => { s.fade = v; } })),
        h('p', { class: 'note' }, 'The video picture is copied without re-encoding, so quality is unchanged. The result is exactly as long as the video.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (!s.audio) throw new Error('Choose an audio file to add.');
      const D = await getDuration(f, (m) => status.busy(m));
      if (!Number.isFinite(D) || D <= 0) throw new Error('Could not read the video length.');
      if (s.offset >= D) throw new Error('The audio start time is after the end of the video.');
      let hasVideoAudio = false;
      if (s.mode === 'mix') hasVideoAudio = (await ffProbe(f, (m) => status.busy(m))).hasAudio;
      const vName = inName(f, 0);
      const aName = inName(s.audio, 1);
      const ext = copyExt(f);
      const music = [];
      music.push('aresample=48000', 'aformat=channel_layouts=stereo', `volume=${(s.musicVol / 100).toFixed(3)}`);
      if (s.offset > 0) music.push(`adelay=${Math.round(s.offset * 1000)}:all=1`);
      music.push('apad', `atrim=0:${D.toFixed(3)}`);
      const parts = [`[1:a]${music.join(',')}[m]`];
      let last = 'm';
      if (s.mode === 'mix' && hasVideoAudio) {
        parts.push(`[0:a:0]aresample=48000,aformat=channel_layouts=stereo,volume=${(s.videoVol / 100).toFixed(3)}[o]`);
        parts.push('[o][m]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,apad,atrim=0:' + D.toFixed(3) + '[mx]');
        last = 'mx';
      }
      const fade = Math.min(s.fade, D);
      parts.push(`[${last}]${fade > 0 ? `afade=t=out:st=${(D - fade).toFixed(3)}:d=${fade.toFixed(3)}` : 'anull'}[aout]`);
      const args = ['-i', vName];
      if (s.loop) args.push('-stream_loop', '-1');
      if (s.skip > 0) args.push('-ss', s.skip.toFixed(3));
      args.push('-i', aName, '-filter_complex', parts.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:v', 'copy', ...audioCodecFor(ext), '-t', D.toFixed(3), '-sn', '-dn');
      if (ext === 'mp4' || ext === 'mov') args.push('-movflags', '+faststart');
      const out = `out.${ext}`;
      args.push(out);
      const [res] = await runJob(status, { inputs: [{ name: vName, file: f }, { name: aName, file: s.audio }], args, output: out, duration: D, label: 'Adding audio' });
      return [{ name: outName(f, '-with-audio', ext), blob: outBlob(res.data, MIME[ext] || 'video/mp4') }];
    },
  });
}
