import { simpleTool, h, segmented, checkbox, field, slider } from '../../ui.js';
import { IMAGE_ACCEPT, decode, drawScaled, encode, outName, formatOf } from './_image-lib.js';
import { inspect, strip } from './_image-exif.js';

const ORIENT = { 1: 'Normal', 2: 'Mirrored', 3: 'Rotated 180°', 4: 'Mirrored vertically', 5: 'Mirrored + 90° CCW', 6: 'Rotated 90° CW', 7: 'Mirrored + 90° CW', 8: 'Rotated 90° CCW' };

function fmtVal(k, v) {
  if (k === 'ExposureTime' && typeof v === 'number') return v < 1 ? `1/${Math.round(1 / v)} s` : `${v} s`;
  if (k === 'FNumber' && typeof v === 'number') return `f/${v.toFixed(1)}`;
  if (k === 'FocalLength' && typeof v === 'number') return `${Math.round(v * 10) / 10} mm`;
  if (k === 'Orientation') return ORIENT[v] || v;
  return Array.isArray(v) ? v.join(', ') : String(v);
}

function metaCard(file, info) {
  const t = info.exif ? info.exif.tags : {};
  const rows = [];
  const camera = [t.Make, t.Model].filter(Boolean).join(' ');
  if (camera) rows.push(['Camera', camera]);
  if (t.LensModel) rows.push(['Lens', t.LensModel]);
  if (t.DateTimeOriginal || t.DateTime) rows.push(['Taken', t.DateTimeOriginal || t.DateTime]);
  if (t.Software) rows.push(['Software', t.Software]);
  for (const k of ['Artist', 'Copyright', 'CameraOwnerName', 'BodySerialNumber', 'ExposureTime', 'FNumber', 'ISO', 'FocalLength']) {
    if (t[k] != null && t[k] !== '') rows.push([k.replace(/([a-z])([A-Z])/g, '$1 $2'), fmtVal(k, t[k])]);
  }
  if (info.orientation > 1) rows.push(['Orientation', fmtVal('Orientation', info.orientation)]);
  const gps = info.gpsDecimal
    ? h('span', { class: 'ofa-img-badge-warn' }, `Location found: ${info.gpsDecimal[0].toFixed(5)}, ${info.gpsDecimal[1].toFixed(5)}`)
    : info.exif && info.exif.hasGpsIFD ? h('span', { class: 'ofa-img-badge-warn' }, 'GPS block present') : h('span', { class: 'ofa-img-badge-ok' }, 'No GPS location');
  return h('div', { class: 'card stack', style: { padding: '12px' } },
    h('div', { class: 'ofa-img-filecard' }, h('span', { class: 'ofa-img-fname', title: file.name }, file.name), gps),
    info.segments.length
      ? h('div', { class: 'row' }, info.segments.map((s) => h('span', { class: 'pill' }, s)))
      : h('p', { class: 'muted small' }, info.format === 'unknown' ? 'Metadata inspection supports JPG, PNG and WEBP; this file will be re-encoded.' : 'No metadata found.'),
    rows.length ? h('dl', { class: 'ofa-img-meta' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])) : null);
}

export async function mount(root) {
  simpleTool(root, {
    accept: IMAGE_ACCEPT,
    multiple: true,
    reorder: false,
    dropLabel: 'Choose photos',
    dropHint: 'Removes GPS location, camera details, dates and other hidden data.',
    actionLabel: 'Remove metadata',
    showOriginalSize: true,
    defaults: { mode: 'lossless', keepOrientation: true, keepICC: true, quality: 92 },
    async onFiles(state) {
      state.meta = state.meta || new Map();
      for (const f of state.files) {
        if (state.meta.has(f)) continue;
        try { state.meta.set(f, inspect(new Uint8Array(await f.arrayBuffer()))); } catch { state.meta.set(f, { format: 'unknown', segments: [], orientation: 1 }); }
      }
    },
    describe: async (f) => {
      const info = inspect(new Uint8Array(await f.arrayBuffer()));
      return info.gpsDecimal ? 'has GPS location' : info.segments.length ? `${info.segments.length} metadata block${info.segments.length > 1 ? 's' : ''}` : 'no metadata';
    },
    options: (state) => {
      const o = state.opts;
      const lossBox = h('div', { class: 'stack' },
        checkbox('Keep photo orientation (rotation flag only)', o.keepOrientation, (v) => { o.keepOrientation = v; }),
        checkbox('Keep color profile (ICC), not personal data', o.keepICC, (v) => { o.keepICC = v; }));
      const reBox = field('Quality (JPG/WEBP)', slider(o.quality, { min: 50, max: 100, onChange: (v) => { o.quality = v; }, format: (v) => `${v}%` }));
      const sync = () => { lossBox.hidden = o.mode !== 'lossless'; reBox.hidden = o.mode !== 'reencode'; };
      sync();
      const shown = state.files.slice(0, 6);
      return h('div', {},
        field('Method', segmented([['lossless', 'Lossless (recommended)'], ['reencode', 'Re-encode pixels']], o.mode, (v) => { o.mode = v; sync(); }),
          'Lossless removes metadata bytes without touching image quality (JPG, PNG, WEBP). Other formats are always re-encoded.'),
        lossBox, reBox,
        h('h4', { style: { fontSize: '14px' } }, 'Metadata found'),
        ...shown.map((f) => metaCard(f, (state.meta && state.meta.get(f)) || { format: 'unknown', segments: [], orientation: 1 })),
        state.files.length > shown.length ? h('p', { class: 'muted small' }, `...and ${state.files.length - shown.length} more.`) : null);
    },
    async run(state, status) {
      const o = state.opts;
      const items = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Cleaning ${f.name} (${i + 1}/${state.files.length})...`, i / state.files.length);
        const u8 = new Uint8Array(await f.arrayBuffer());
        let out = o.mode === 'lossless' ? strip(u8, { keepOrientation: o.keepOrientation, keepICC: o.keepICC }) : null;
        if (out) {
          // Sanity check: the cleaned file must still decode.
          const blob = new Blob([out], { type: f.type || 'image/jpeg' });
          try { (await decode(blob)).close(); items.push({ name: outName(f, f.name.split('.').pop(), '-clean'), blob, note: 'lossless' }); continue; } catch { /* fall back to re-encode */ }
        }
        const dec = await decode(f);
        try {
          let fmt = formatOf(f);
          if (!['jpg', 'png', 'webp'].includes(fmt)) fmt = 'png';
          const blob = await encode(drawScaled(dec, dec.width, dec.height), fmt, o.quality / 100);
          items.push({ name: outName(f, fmt, '-clean'), blob, note: 're-encoded' });
        } finally { dec.close(); }
      }
      return { items, zipName: 'clean-images.zip' };
    },
  });
}
