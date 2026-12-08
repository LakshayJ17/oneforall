import { h, dropzone, button, createStatus, errorMessage, download, baseName, icon, hooks } from '../../ui.js';
import { copyText } from './_image-lib.js';
import { readMetadata } from './_image2-exif.js';
import './_image2.css';

const ACCEPT = 'image/*,.jpg,.jpeg,.png,.webp,.tif,.tiff,.heic,.heif,.avif,.gif,.bmp,.dng';

export async function mount(root) {
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  let urls = [];
  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  const url = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };

  function start() {
    freeUrls();
    wrap.replaceChildren(dropzone({ accept: ACCEPT, label: 'Choose a photo', hint: 'JPG, PNG, WEBP, HEIC, AVIF, TIFF, GIF. Read entirely on your device.', onFiles: ([f]) => show(f) }), status.el);
  }

  async function show(file) {
    status.busy('Reading metadata...');
    let m;
    try { m = await readMetadata(file); } catch (e) { status.error(errorMessage(e)); return; }
    status.clear();
    freeUrls();
    const camera = findRow(m, ['Make', 'Model']).join(' ');
    const date = findRow(m, ['Date Time Original'])[0] || findRow(m, ['Date Time'])[0];
    const summary = h('div', { class: 'stat-grid' },
      stat(m.format, 'Format'),
      stat(m.width ? `${m.width}×${m.height}` : '-', 'Dimensions'),
      stat(camera || '-', 'Camera'),
      stat(date || '-', 'Taken'),
      stat(m.gps ? 'Yes' : 'No', 'GPS location'));

    const gpsBox = m.gps ? h('div', { class: 'i2-mapbox' },
      icon('MapPin', 22),
      h('div', { class: 'i2-grow' },
        h('div', { class: 'i2-warn' }, 'This photo contains its GPS location'),
        h('div', { class: 'mono small' }, `${m.gps.lat.toFixed(6)}, ${m.gps.lon.toFixed(6)}${m.gps.alt != null ? ` · ${m.gps.alt.toFixed(1)} m` : ''}`)),
      h('a', { class: 'btn btn-secondary', href: `https://www.openstreetmap.org/?mlat=${m.gps.lat.toFixed(6)}&mlon=${m.gps.lon.toFixed(6)}#map=16/${m.gps.lat.toFixed(6)}/${m.gps.lon.toFixed(6)}`, target: '_blank', rel: 'noopener noreferrer' }, icon('ExternalLink', 16), 'Open in OpenStreetMap'),
      h('a', { class: 'btn btn-ghost', href: '#/remove-exif', onclick: (e) => { if (hooks.openIn) { e.preventDefault(); hooks.openIn('remove-exif', [file]); } } }, 'Remove it')) : null;

    const preview = /^(JPEG|PNG|WEBP|GIF|AVIF|BMP)/.test(m.format) ? h('img', { src: url(file), alt: file.name, style: { maxHeight: '260px', borderRadius: '10px', objectFit: 'contain' } }) : null;
    const thumb = m.thumbnail ? h('div', { class: 'stack' }, h('strong', { class: 'small' }, 'Embedded thumbnail'), h('img', { src: url(m.thumbnail), alt: 'EXIF thumbnail', style: { maxWidth: '160px', borderRadius: '8px', border: '1px solid var(--border)' } })) : null;

    const sections = m.sections.map((s, i) => h('details', { class: 'i2-section', open: i < 4 || s.title.startsWith('GPS') },
      h('summary', {}, s.title, h('span', { class: 'i2-pill' }, s.rows.length)),
      h('table', { class: 'i2-meta' }, h('tbody', {}, s.rows.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, String(v)))))),
      s.xmp ? h('details', {}, h('summary', { class: 'small' }, 'Raw XMP'), h('pre', { class: 'output-box' }, s.xmp)) : null));
    const hasMeta = m.sections.some((s) => !['File', 'Image'].includes(s.title));
    const json = () => JSON.stringify({ file: file.name, format: m.format, width: m.width, height: m.height, gps: m.gps, sections: Object.fromEntries(m.sections.map((s) => [s.title, Object.fromEntries(s.rows)])) }, null, 2);
    const copyBtn = button('Copy as JSON', (e) => copyText(json(), e.currentTarget), { variant: 'secondary', iconName: 'Copy' });

    wrap.replaceChildren(
      h('div', { class: 'panel stack' },
        h('div', { class: 'i2-row', style: { justifyContent: 'space-between' } }, h('h3', {}, file.name),
          h('div', { class: 'i2-row' }, copyBtn,
            button('Download JSON', () => download(json(), `${baseName(file.name)}-metadata.json`, 'application/json'), { variant: 'secondary', iconName: 'Download' }),
            button('Another file', start, { variant: 'ghost', iconName: 'RefreshCw' }))),
        summary, gpsBox,
        hasMeta ? null : h('p', { class: 'note' }, 'No EXIF/XMP/IPTC metadata found in this file. Only basic file and image information is shown.'),
        h('div', { class: 'i2-row', style: { alignItems: 'flex-start', gap: '20px' } }, preview, thumb)),
      h('div', { class: 'panel' }, sections),
      status.el);
  }
  start();
  return freeUrls;
}

function findRow(m, labels) {
  const out = [];
  for (const l of labels) for (const s of m.sections) { const r = s.rows.find(([k]) => k === l); if (r) { out.push(String(r[1])); break; } }
  return out;
}
function stat(v, label) { return h('div', { class: 'stat' }, h('div', { class: 'stat-val', style: { fontSize: '16px', wordBreak: 'break-word' } }, String(v)), h('div', { class: 'stat-label' }, label)); }
