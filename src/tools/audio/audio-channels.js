import { h, field, select } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, getDuration, outName, audioArgs, ffProbe } from '../video/_media-common.js';
import { audioOutputFields, resolveFormat } from '../video/_media-audio.js';
import { outBlob, MIME } from '../../lib/ffmpeg.js';
import './_audio2-common.js';

const MODES = [
  ['mono', 'Stereo → Mono (mix both channels)', 'Combines left and right into one channel. Smaller file, same sound on every speaker.'],
  ['stereo', 'Mono → Stereo', 'Copies the single channel to both left and right.'],
  ['swap', 'Swap left and right', 'Left becomes right and right becomes left.'],
  ['split', 'Split into two files (left + right)', 'Saves the left and right channels as separate mono files.'],
  ['leftBoth', 'Left channel to both sides', 'Use only the left channel, played on both speakers (fixes one-sided recordings).'],
  ['rightBoth', 'Right channel to both sides', 'Use only the right channel, played on both speakers.'],
  ['muteLeft', 'Mute left channel', 'Silences the left side, keeps the right.'],
  ['muteRight', 'Mute right channel', 'Silences the right side, keeps the left.'],
];
const NEEDS_STEREO = new Set(['mono', 'swap', 'split', 'leftBoth', 'rightBoth', 'muteLeft', 'muteRight']);

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose an audio file',
    dropHint: 'MP3, WAV, M4A, OGG, FLAC, or a video file.',
    defaults: { mode: 'mono', fmt: 'same', bitrate: 192 },
    actionLabel: 'Convert channels',
    options(state) {
      const s = state.opts;
      const f = state.files[0];
      const desc = h('p', { class: 'field-hint' });
      const chInfo = h('div', { class: 'note' }, 'Detecting channels...');
      const upd = () => { desc.textContent = MODES.find((m) => m[0] === s.mode)[2]; };
      upd();
      ffProbe(f).then((i) => {
        s.channels = i.channels;
        chInfo.textContent = i.channels === 1 ? 'This file is mono (1 channel).' : i.channels === 2 ? 'This file is stereo (2 channels).' : i.channels ? `This file has ${i.channels} channels; the first two are used as left/right.` : 'Channel layout could not be detected.';
        if (i.channels === 1 && s.mode !== 'stereo') { s.mode = 'stereo'; sel.value = 'stereo'; upd(); }
      }).catch(() => { chInfo.textContent = 'Channel layout could not be detected.'; });
      const sel = select(MODES.map(([v, l]) => [v, l]), s.mode, (v) => { s.mode = v; upd(); });
      return h('div', { class: 'stack' }, chInfo, field('Operation', sel), desc, audioOutputFields(s, { allowSame: true }));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      const info = await ffProbe(f, (x) => status.busy(x));
      if (!info.hasAudio) throw new Error('This file has no audio track.');
      if (NEEDS_STEREO.has(s.mode) && info.channels === 1) throw new Error('This file is mono: it only has one channel. Choose "Mono → Stereo" instead.');
      if (s.mode === 'stereo' && info.channels >= 2) throw new Error('This file is already stereo.');
      const fmt = resolveFormat(s.fmt, f);
      const name = inName(f);
      const duration = await getDuration(f);
      const enc = audioArgs(fmt, { bitrate: s.bitrate });
      const job = { inputs: [{ name, file: f }], duration, label: 'Converting channels' };
      if (s.mode === 'split') {
        const graph = '[0:a:0]pan=stereo|c0=c0|c1=c1,channelsplit=channel_layout=stereo[L][R]';
        const [lo, ro] = [`left.${fmt}`, `right.${fmt}`];
        job.args = ['-i', name, '-filter_complex', graph, '-map', '[L]', ...enc, lo, '-map', '[R]', ...enc, ro];
        job.output = [lo, ro];
        const res = await runJob(status, job);
        return { items: res.map((r) => ({ name: outName(f, r.name.startsWith('left') ? '-left' : '-right', fmt), blob: outBlob(r.data, MIME[fmt]) })), zipName: outName(f, '-channels', 'zip') };
      }
      const af = {
        mono: 'pan=mono|c0=0.5*c0+0.5*c1',
        stereo: 'pan=stereo|c0=c0|c1=c0',
        swap: 'pan=stereo|c0=c1|c1=c0',
        leftBoth: 'pan=stereo|c0=c0|c1=c0',
        rightBoth: 'pan=stereo|c0=c1|c1=c1',
        muteLeft: 'pan=stereo|c0=0*c0|c1=c1',
        muteRight: 'pan=stereo|c0=c0|c1=0*c1',
      }[s.mode];
      const out = `out.${fmt}`;
      job.args = ['-i', name, '-map', '0:a:0', '-af', af, ...enc, out];
      job.output = out;
      const [res] = await runJob(status, job);
      const suffix = { mono: '-mono', stereo: '-stereo', swap: '-swapped', leftBoth: '-left', rightBoth: '-right', muteLeft: '-right-only', muteRight: '-left-only' }[s.mode];
      return [{ name: outName(f, suffix, fmt), blob: outBlob(res.data, MIME[fmt]) }];
    },
  });
}

