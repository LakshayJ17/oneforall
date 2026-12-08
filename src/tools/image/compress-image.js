import { simpleTool, h, field, slider, select, numberInput, checkbox, segmented, formatBytes } from '../../ui.js';
import { IMAGE_ACCEPT, decode, drawScaled, encode, outName, formatOf, fitWithin, describeDims, availableFormats, hasTransparency } from './_image-lib.js';
import { encodeJpeg, encodePng } from './_compress-codecs.js';

const PNG_MODES = [
  ['256', 'Smart lossy — 256 colors (recommended, like TinyPNG)'],
  ['128', 'Strong — 128 colors'],
  ['64', 'Stronger — 64 colors'],
  ['32', 'Maximum — 32 colors'],
  ['0', 'Lossless — optimize only (no quality loss)'],
];

/** Encode a canvas in `fmt` at quality q (0..1). PNG uses palette size instead of q. */
async function encodeAs(canvas, fmt, q, pngColors) {
  if (fmt === 'jpg') return encodeJpeg(canvas, q);
  if (fmt === 'png') return encodePng(canvas, { colors: pngColors });
  return encode(canvas, fmt, q);
}

/**
 * Find the best-quality encoding that fits in `target` bytes.
 * Binary-searches quality; if even the lowest quality is too big, scales the image down and retries.
 */
async function fitToTarget(dec, w0, h0, fmt, target, onStep) {
  let scale = 1;
  let smallest = null;
  for (let round = 0; round < 10; round++) {
    const w = Math.max(1, Math.round(w0 * scale));
    const hh = Math.max(1, Math.round(h0 * scale));
    const canvas = drawScaled(dec, w, hh);
    onStep && onStep(`trying ${w}×${hh}`);
    if (fmt === 'png') {
      for (const colors of [0, 256, 128, 64, 32, 16]) {
        const b = await encodePng(canvas, { colors });
        if (b.size <= target) return { blob: b, w, h: hh, desc: colors ? `${colors} colors` : 'lossless' };
        if (!smallest || b.size < smallest.blob.size) smallest = { blob: b, w, h: hh, desc: colors ? `${colors} colors` : 'lossless' };
      }
    } else {
      const top = await encodeAs(canvas, fmt, 0.92);
      if (top.size <= target) return { blob: top, w, h: hh, desc: 'quality 92%' };
      const bottom = await encodeAs(canvas, fmt, 0.05);
      if (!smallest || bottom.size < smallest.blob.size) smallest = { blob: bottom, w, h: hh, desc: 'quality 5%' };
      if (bottom.size <= target) {
        let lo = 0.05, hi = 0.92, best = { blob: bottom, q: 0.05 };
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          const b = await encodeAs(canvas, fmt, mid);
          if (b.size <= target) { best = { blob: b, q: mid }; lo = mid; } else hi = mid;
        }
        return { blob: best.blob, w, h: hh, desc: `quality ${Math.round(best.q * 100)}%` };
      }
    }
    // Too big even at minimum settings: shrink dimensions (size scales ~ with pixel count).
    const ratio = target / smallest.blob.size;
    scale *= Math.min(0.9, Math.max(0.3, Math.sqrt(ratio) * 0.95));
    if (w0 * scale < 16 || h0 * scale < 16) break;
  }
  return { ...smallest, missed: true };
}

export async function mount(root) {
  const formats = await availableFormats(['jpg', 'webp', 'png', 'avif']);
  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose images',
    dropHint: 'JPG, PNG, WEBP, AVIF, GIF, BMP, HEIC — compress many at once. Animated GIFs keep only the first frame.',
    describe: describeDims,
    actionLabel: 'Compress images',
    showOriginalSize: true,
    defaults: { mode: 'quality', quality: 75, format: 'auto', maxDim: 2000, limit: false, pngColors: '256', target: 200, unit: 'KB' },
    options: (state) => {
      const o = state.opts;
      const maxField = numberInput(o.maxDim || 2000, { min: 16, max: 20000, onChange: (v) => { o.maxDim = v || 0; } });
      maxField.disabled = !o.limit;
      const qualityBox = h('div', { class: 'stack' },
        field('Quality', slider(o.quality, { min: 5, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }),
          'Applies to JPG, WEBP and AVIF. 70–80% is usually indistinguishable from the original.'));
      const targetBox = h('div', { class: 'stack' },
        h('div', { class: 'row' },
          field('Maximum file size', numberInput(o.target, { min: 1, step: 'any', onChange: (v) => { o.target = v; } })),
          field('Unit', select([['KB', 'KB'], ['MB', 'MB']], o.unit, (v) => { o.unit = v; }))),
        h('p', { class: 'field-hint' }, 'Each image is made as high-quality as possible while staying under this size. If needed, it is also scaled down.'));
      const pngBox = field('PNG compression', select(PNG_MODES, o.pngColors, (v) => { o.pngColors = v; }),
        'Smart lossy reduces colors with dithering-free quantization — typically 50–80% smaller and visually the same.');
      const sync = () => { qualityBox.hidden = o.mode !== 'quality'; targetBox.hidden = o.mode !== 'target'; pngBox.hidden = o.mode !== 'quality'; };
      sync();
      return h('div', {},
        field('Compression mode', segmented([['quality', 'By quality'], ['target', 'To a target size']], o.mode, (v) => { o.mode = v; sync(); })),
        qualityBox, targetBox,
        field('Output format', select([['auto', 'Same as input (recommended)'], ...formats.map(([k, l]) => [k, l])], o.format, (v) => { o.format = v; }),
          'WEBP/AVIF usually give the smallest files. JPG uses the MozJPEG encoder for extra savings.'),
        pngBox,
        checkbox('Limit maximum width/height', o.limit, (v) => { o.limit = v; maxField.disabled = !v; if (v && !o.maxDim) o.maxDim = maxField.valueAsNumber || 2000; }),
        field('Max dimension (px)', maxField, 'Larger images are scaled down proportionally.'));
    },
    async run(state, status) {
      const o = state.opts;
      const target = o.mode === 'target' ? Math.floor((o.target || 0) * (o.unit === 'MB' ? 1024 * 1024 : 1024)) : 0;
      if (o.mode === 'target' && !(target >= 1024)) throw new Error('Enter a target size of at least 1 KB.');
      const items = [];
      let kept = 0, missed = 0;
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        const label = `Compressing ${f.name} (${i + 1}/${state.files.length})`;
        status.busy(`${label}…`, i / state.files.length);
        const dec = await decode(f);
        try {
          const [w, hh] = o.limit && o.maxDim ? fitWithin(dec.width, dec.height, o.maxDim, o.maxDim) : [dec.width, dec.height];
          const inFmt = formatOf(f);
          let fmt = o.format;
          if (fmt === 'auto') {
            fmt = ['jpg', 'png', 'webp', 'avif'].includes(inFmt) && formats.some(([k]) => k === inFmt) ? inFmt
              : (hasTransparency(drawScaled(dec, Math.min(w, 256), Math.min(hh, 256))) ? 'png' : 'jpg');
          }
          const resized = w !== dec.width || hh !== dec.height;
          let blob, note, outW = w, outH = hh;
          if (o.mode === 'target') {
            if (f.size <= target && fmt === inFmt && !resized) {
              blob = f.slice(0, f.size, f.type);
              note = `already under ${formatBytes(target)} — original kept`;
              kept++;
            } else {
              const r = await fitToTarget(dec, w, hh, fmt, target, (s) => status.busy(`${label}: ${s}…`, i / state.files.length));
              blob = r.blob; outW = r.w; outH = r.h;
              note = `${outW}×${outH} · ${r.desc}`;
              if (r.missed) { missed++; note += ` · could not get under ${formatBytes(target)}; this is the smallest possible`; }
            }
          } else {
            const canvas = drawScaled(dec, w, hh);
            blob = await encodeAs(canvas, fmt, o.quality / 100, Number(o.pngColors));
            note = `${w}×${hh}`;
            // Never hand back a bigger file in the same format & size: keep the original instead.
            if (blob.size >= f.size && fmt === inFmt && !resized) {
              blob = f.slice(0, f.size, f.type);
              note = 'already optimal — original kept';
              kept++;
            } else if (blob.size >= f.size) {
              note += ' · larger than the original — try a lower quality or another format';
            }
          }
          const ext = fmt === inFmt && /\.(jpe?g)$/i.test(f.name) ? f.name.split('.').pop() : fmt;
          items.push({ name: outName(f, ext, '-compressed'), blob, note });
        } finally { dec.close(); }
      }
      const parts = [];
      if (kept) parts.push(`${kept} kept as-is`);
      if (missed) parts.push(`${missed} could not reach the target`);
      return {
        items,
        zipName: 'compressed-images.zip',
        title: parts.length ? `${items.length} image${items.length > 1 ? 's' : ''} ready (${parts.join(', ')})` : undefined,
      };
    },
  });
}
