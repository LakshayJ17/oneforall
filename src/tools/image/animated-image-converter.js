import { h, simpleTool, field, select, slider, checkbox, numberInput, baseName, formatTime, tick } from '../../ui.js';
import { decodeAnimation, transformFrames, encodeAnimation, totalDuration } from './_image3-anim.js';

const TARGETS = { gif: { label: 'GIF', ext: 'gif' }, webp: { label: 'Animated WebP', ext: 'webp' }, apng: { label: 'APNG', ext: 'png' } };
const SPEEDS = [[0.25, '0.25× (slower)'], [0.5, '0.5×'], [0.75, '0.75×'], [1, 'Same speed'], [1.25, '1.25×'], [1.5, '1.5×'], [2, '2×'], [3, '3×'], [4, '4× (faster)']];

export async function mount(root) {
  simpleTool(root, {
    accept: '.gif,.webp,.png,.apng,image/gif,image/webp,image/png,image/apng',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose GIF, animated WebP or APNG files',
    dropHint: 'Frame timing and loop count are kept. Everything is converted on your device.',
    defaults: { to: 'webp', speed: 1, maxWidth: 0, everyNth: 1, maxFrames: 0, loopMode: 'keep', loopCount: 3, quality: 80, lossless: false, colors: 0 },
    describe: async (file) => {
      try {
        const a = await decodeAnimation(file, { maxFrames: 5000 });
        file._anim = { frames: a.frames.length, w: a.width, h: a.height, dur: totalDuration(a), loop: a.loop };
        return `${a.width}×${a.height} · ${a.frames.length} frame${a.frames.length === 1 ? '' : 's'}${a.animated ? ` · ${(totalDuration(a) / 1000).toFixed(2)} s · ${a.loop === 0 ? 'loops forever' : `plays ${a.loop}×`}` : ' · still image'}`;
      } catch (e) { return e.message; }
    },
    options: (state) => {
      const o = state.opts;
      if (!TARGETS[o.to]) o.to = 'webp';
      const qField = field('WebP quality', slider(o.quality, { min: 30, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
      const llField = checkbox('Lossless WebP (larger, pixel-exact)', o.lossless, (v) => { o.lossless = v; qField.hidden = v; });
      const colField = field('APNG colours', select([[0, 'Full colour (lossless)'], [256, '256 colours (smaller)'], [64, '64 colours (smallest)']], o.colors, (v) => { o.colors = +v; }));
      const gifNote = h('p', { class: 'note' }, 'GIF holds at most 256 colours per frame and times frames in steps of 10 ms (20 ms minimum).');
      const loopN = numberInput(o.loopCount, { min: 1, max: 1000, onChange: (v) => { if (v >= 1) o.loopCount = Math.floor(v); }, 'aria-label': 'Number of plays' });
      loopN.hidden = o.loopMode !== 'count';
      const sync = () => { qField.hidden = o.to !== 'webp' || o.lossless; llField.hidden = o.to !== 'webp'; colField.hidden = o.to !== 'apng'; gifNote.hidden = o.to !== 'gif'; };
      sync();
      return h('div', { class: 'stack' },
        field('Convert to', select(Object.entries(TARGETS).map(([k, v]) => [k, v.label]), o.to, (v) => { o.to = v; sync(); })),
        qField, llField, colField, gifNote,
        field('Speed', select(SPEEDS, o.speed, (v) => { o.speed = +v; })),
        field('Maximum width', select([[0, 'Keep original size'], [1280, '1280 px'], [800, '800 px'], [640, '640 px'], [480, '480 px'], [320, '320 px'], [240, '240 px'], [128, '128 px']], o.maxWidth, (v) => { o.maxWidth = +v; }), 'Smaller files; never enlarges.'),
        field('Frames', select([[1, 'Keep every frame'], [2, 'Every 2nd frame (half the frames)'], [3, 'Every 3rd frame'], [4, 'Every 4th frame']], o.everyNth, (v) => { o.everyNth = +v; }), 'Dropped frames keep the same total play time.'),
        field('Frame limit', select([[0, 'No limit'], [300, 'First 300 frames'], [150, 'First 150 frames'], [60, 'First 60 frames'], [30, 'First 30 frames']], o.maxFrames, (v) => { o.maxFrames = +v; })),
        field('Looping', select([['keep', 'Same as original'], ['forever', 'Loop forever'], ['once', 'Play once'], ['count', 'Play a set number of times']], o.loopMode, (v) => { o.loopMode = v; loopN.hidden = v !== 'count'; })),
        loopN);
    },
    actionLabel: 'Convert',
    run: async (state, status) => {
      const o = state.opts;
      const items = [];
      let original = 0;
      for (let i = 0; i < state.files.length; i++) {
        const file = state.files[i];
        const label = state.files.length > 1 ? `${file.name} (${i + 1}/${state.files.length})` : file.name;
        status.busy(`Reading ${label}...`);
        await tick();
        const src = await decodeAnimation(file, { onProgress: (p) => status.progress(p * 0.3, `Reading ${label}...`) });
        const anim = transformFrames(src, { speed: o.speed, maxWidth: o.maxWidth, everyNth: o.everyNth, maxFrames: o.maxFrames });
        const loop = o.loopMode === 'forever' ? 0 : o.loopMode === 'once' ? 1 : o.loopMode === 'count' ? o.loopCount : src.loop;
        const blob = await encodeAnimation(anim, o.to, { loop, quality: o.quality / 100, lossless: o.lossless, colors: o.colors,
          onProgress: (p) => status.progress(0.3 + p * 0.7, `Encoding ${label}... ${Math.round(p * 100)}%`) });
        original += file.size;
        const n = anim.frames.length;
        items.push({ name: `${baseName(file.name)}.${TARGETS[o.to].ext}`, blob,
          note: `${anim.width}×${anim.height} · ${n} frame${n === 1 ? '' : 's'}${n > 1 ? ` · ${formatTime(totalDuration(anim) / 1000)} · ${loop === 0 ? 'loops forever' : `plays ${loop}×`}` : ''}` });
      }
      return { items, originalSize: original, zipName: 'converted-animations.zip' };
    },
    showOriginalSize: true,
  });
}
