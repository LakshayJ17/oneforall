import { h, field, segmented, numberInput, formatTime } from '../../ui.js';
import { mediaTool, MEDIA_ACCEPT, inName, runJob, outName, rangeEditor, computePeaks } from '../video/_media-common.js';
import { outBlob } from '../../lib/ffmpeg.js';
import { note } from './_audio2-common.js';

const IPHONE_MAX = 40;

export async function mount(root) {
  return mediaTool(root, {
    accept: MEDIA_ACCEPT,
    audioOnly: true,
    dropLabel: 'Choose a song',
    dropHint: 'MP3, M4A, WAV, FLAC... or a video. Pick the best 30 seconds.',
    defaults: { target: 'iphone', fadeIn: 0.5, fadeOut: 1.5 },
    actionLabel: 'Make ringtone',
    options(state, ctx) {
      const s = state.opts;
      const f = state.files[0];
      if (s.forFile !== f) { s.forFile = f; s.start = 0; s.end = null; s.duration = null; s.peaks = computePeaks(f); }
      const warn = h('div', { class: 'note warn', hidden: true });
      const checkLen = () => {
        const len = (s.end ?? 0) - (s.start ?? 0);
        const tooLong = (s.target === 'iphone' || s.target === 'both') && len > IPHONE_MAX + 0.01;
        warn.hidden = !tooLong;
        warn.textContent = `iPhone ringtones can be at most ${IPHONE_MAX} seconds. Your selection is ${formatTime(len)}. Shorten it, or choose Android only.`;
      };
      const slot = h('div', {}, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Reading audio...'));
      ctx.preview.ready.then((info) => {
        if (!Number.isFinite(info.duration) || info.duration <= 0) { slot.replaceChildren(note('Could not read the audio length.', 'warn')); return; }
        s.duration = info.duration;
        if (s.end == null || s.end > info.duration) s.end = Math.min(info.duration, s.start + 30);
        const ed = rangeEditor({ duration: info.duration, media: ctx.preview.media && !ctx.preview.media.hidden ? ctx.preview.media : null, peaks: s.peaks, start: s.start, end: s.end, lengthLabel: 'Ringtone length',
          onChange: (a, b) => { s.start = a; s.end = b; checkLen(); } });
        ctx.bag.push(ed.destroy);
        slot.replaceChildren(ed.el);
        checkLen();
      });
      return h('div', { class: 'stack' },
        slot, warn,
        field('Phone', segmented([['iphone', 'iPhone (.m4r)'], ['android', 'Android (.mp3)'], ['ogg', 'Android (.ogg)'], ['both', 'iPhone + Android']], s.target, (v) => { s.target = v; checkLen(); })),
        h('div', { class: 'grid2' },
          field('Fade in (s)', numberInput(s.fadeIn, { min: 0, max: 10, step: 0.5, onChange: (v) => { s.fadeIn = v || 0; } })),
          field('Fade out (s)', numberInput(s.fadeOut, { min: 0, max: 10, step: 0.5, onChange: (v) => { s.fadeOut = v || 0; } }))),
        h('details', { class: 'note' }, h('summary', {}, 'How to install the ringtone'),
          h('p', {}, h('strong', {}, 'iPhone: '), 'connect to a Mac (Finder) or PC (iTunes / Apple Devices app), then drag the .m4r file onto your iPhone in the sidebar. On the phone: Settings → Sounds & Haptics → Ringtone. Without a computer, you can import the file into GarageBand on the iPhone and use Share → Ringtone.'),
          h('p', {}, h('strong', {}, 'Android: '), 'copy the file to the phone\'s "Ringtones" folder (or open it from Downloads), then Settings → Sound → Phone ringtone.')));
    },
    async run(state, status) {
      const f = state.files[0];
      const s = state.opts;
      if (s.duration == null) throw new Error('The audio is still loading. Try again in a moment.');
      const len = s.end - s.start;
      if (!(len > 0.5)) throw new Error('Select at least half a second.');
      if ((s.target === 'iphone' || s.target === 'both') && len > IPHONE_MAX + 0.01) throw new Error(`iPhone ringtones can be at most ${IPHONE_MAX} seconds. Shorten the selection.`);
      const name = inName(f);
      const fl = [];
      const fi = Math.min(s.fadeIn || 0, len / 2);
      const fo = Math.min(s.fadeOut || 0, len / 2);
      if (fi > 0) fl.push(`afade=t=in:st=0:d=${fi.toFixed(3)}`);
      if (fo > 0) fl.push(`afade=t=out:st=${(len - fo).toFixed(3)}:d=${fo.toFixed(3)}`);
      const base = ['-ss', s.start.toFixed(3), '-t', len.toFixed(3), '-i', name, '-map', '0:a:0', '-vn'];
      if (fl.length) base.push('-af', fl.join(','));
      const outs = [];
      const args = [...base];
      const want = s.target === 'both' ? ['iphone', 'android'] : [s.target];
      for (const t of want) {
        if (t === 'iphone') { args.push('-c:a', 'aac', '-b:a', '256k', '-ar', '44100', '-ac', '2', '-f', 'ipod', '-movflags', '+faststart', 'tone.m4r'); outs.push('tone.m4r'); }
        if (t === 'android') { args.push('-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', 'tone.mp3'); outs.push('tone.mp3'); }
        if (t === 'ogg') { args.push('-c:a', 'libvorbis', '-q:a', '6', '-ar', '44100', 'tone.ogg'); outs.push('tone.ogg'); }
        // Second output reuses the same input & filter: repeat mapping for it.
        if (want.length > 1 && t !== want[want.length - 1]) { args.push('-map', '0:a:0'); if (fl.length) args.push('-af', fl.join(',')); }
      }
      const res = await runJob(status, { inputs: [{ name, file: f }], args, output: outs, duration: len, label: 'Making ringtone' });
      const mime = { m4r: 'audio/x-m4r', mp3: 'audio/mpeg', ogg: 'audio/ogg' };
      return { items: res.map((r) => { const ext = r.name.split('.').pop(); return { name: outName(f, '-ringtone', ext), blob: outBlob(r.data, mime[ext]), note: `${len.toFixed(1)} s` }; }), zipName: outName(f, '-ringtones', 'zip') };
    },
  });
}
