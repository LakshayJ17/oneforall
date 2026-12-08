import { h, dropzone, formatBytes, formatTime, extOf, button, createStatus, errorMessage, loadImage } from '../../ui.js';
import { sniffBlob, hexDump } from './_utils-sniff.js';
import { hashBlob } from './hash-generator.js';
import { copyText, toolbar } from './_utils-common.js';

function probe(file, kind) {
  return new Promise((resolve) => {
    const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (v) => { if (done) return; done = true; clearTimeout(timer); URL.revokeObjectURL(url); el.removeAttribute('src'); el.load(); resolve(v); };
    el.preload = 'metadata';
    el.muted = true;
    el.onloadedmetadata = () => {
      const fin = () => finish({ duration: el.duration, width: el.videoWidth || 0, height: el.videoHeight || 0 });
      if (el.duration === Infinity) { el.ontimeupdate = () => { el.ontimeupdate = null; fin(); }; el.currentTime = 1e101; } else fin();
    };
    el.onerror = () => finish(null);
    const timer = setTimeout(() => finish(null), 10000);
    el.src = url;
  });
}

function kv(rows) {
  return h('dl', { class: 'ut-kv' }, rows.filter(Boolean).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

async function details(file, type, zipEntries) {
  const rows = [];
  try {
    if (type.kind === 'image' && type.ext !== 'heic' && type.ext !== 'heif' && type.ext !== 'psd' && type.ext !== 'tiff') {
      const img = await loadImage(file);
      rows.push(['Dimensions', `${img.naturalWidth} × ${img.naturalHeight} px`], ['Megapixels', (img.naturalWidth * img.naturalHeight / 1e6).toFixed(2)]);
    } else if (type.kind === 'video' || type.kind === 'audio') {
      const p = await probe(file, type.kind);
      if (p) {
        if (Number.isFinite(p.duration)) rows.push(['Duration', formatTime(p.duration)]);
        if (p.width) rows.push(['Resolution', `${p.width} × ${p.height}`]);
        if (Number.isFinite(p.duration) && p.duration > 0) rows.push(['Average bitrate', `${Math.round((file.size * 8) / p.duration / 1000)} kbps`]);
      } else rows.push(['Playback', 'Your browser cannot play this format, so duration is unavailable.']);
    } else if (type.ext === 'pdf') {
      const { openPdfjs } = await import('../../lib/pdf.js');
      try {
        const doc = await openPdfjs(file);
        rows.push(['Pages', doc.numPages]);
        const page = await doc.getPage(1);
        const vp = page.getViewport({ scale: 1 });
        rows.push(['Page 1 size', `${Math.round(vp.width)} × ${Math.round(vp.height)} pt (${(vp.width / 72 * 25.4).toFixed(0)} × ${(vp.height / 72 * 25.4).toFixed(0)} mm)`]);
        const meta = await doc.getMetadata().catch(() => null);
        const info = meta && meta.info ? meta.info : {};
        if (info.Title) rows.push(['Title', info.Title]);
        if (info.Author) rows.push(['Author', info.Author]);
        if (info.Creator) rows.push(['Creator', info.Creator]);
        if (info.Producer) rows.push(['Producer', info.Producer]);
        if (info.PDFFormatVersion) rows.push(['PDF version', info.PDFFormatVersion]);
        doc.destroy();
      } catch (e) {
        rows.push(['PDF', e.code === 'NEEDS_PASSWORD' ? 'Password-protected (encrypted)' : errorMessage(e)]);
      }
    } else if (type.kind === 'text') {
      const text = await file.slice(0, 5 * 1024 * 1024).text();
      const lines = text.split(/\r\n|\r|\n/).length;
      rows.push([file.size > 5 * 1024 * 1024 ? 'Lines (first 5 MB)' : 'Lines', lines.toLocaleString()],
        ['Line endings', /\r\n/.test(text) ? 'Windows (CRLF)' : /\r/.test(text) ? 'Classic Mac (CR)' : /\n/.test(text) ? 'Unix (LF)' : '-'],
        ['Byte order mark', text.charCodeAt(0) === 0xfeff ? 'Yes (UTF-8 BOM)' : 'No']);
    }
  } catch (e) {
    rows.push(['Details', errorMessage(e)]);
  }
  if (zipEntries) {
    const total = zipEntries.reduce((s, e) => s + (e.size || 0), 0);
    rows.push(['Files inside', zipEntries.length.toLocaleString()]);
    if (total) rows.push(['Uncompressed size', `${formatBytes(total)} (${((1 - file.size / total) * 100).toFixed(1)}% compression)`]);
  }
  return rows;
}

async function inspect(file, out) {
  const status = createStatus();
  out.replaceChildren(status.el);
  status.busy('Inspecting...');
  try {
    const { type, zipEntries } = await sniffBlob(file);
    const ext = extOf(file.name);
    const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
    let verdict;
    if (!type) verdict = h('span', { class: 'ut-badge warn' }, 'Unknown binary format');
    else if (!ext) verdict = h('span', { class: 'ut-badge ' + (type.exts.includes('') ? 'ok' : 'warn') }, type.exts.includes('') ? `No extension (normal for ${type.name})` : `No extension. Looks like .${type.ext}`);
    else if (type.exts.includes(ext)) verdict = h('span', { class: 'ut-badge ok' }, `✓ Extension ".${ext}" matches the content`);
    else verdict = h('span', { class: 'ut-badge warn' }, `⚠ Extension ".${ext}" does not match. Content looks like .${type.ext}`);
    const extra = await details(file, type || { kind: 'other', ext: '' }, zipEntries);

    const hashBox = h('div', {});
    const hashBtn = button('Calculate hashes', async () => {
      hashBtn.disabled = true;
      const st = createStatus();
      hashBox.replaceChildren(st.el);
      st.busy('Hashing...', 0);
      try {
        const res = await hashBlob(file, (p) => st.progress(p));
        hashBox.replaceChildren(kv(Object.entries(res).map(([k, v]) => [k, h('code', { class: 'mono' }, v)])));
      } catch (e) { st.error(errorMessage(e)); }
      hashBtn.disabled = false;
    }, { variant: 'secondary', iconName: 'Fingerprint' });

    const dump = hexDump(head);
    const zipList = zipEntries && zipEntries.length ? h('details', { class: 'card' },
      h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, `Archive contents (${zipEntries.length})`),
      h('div', { class: 'table-wrap', style: { marginTop: '10px' } }, h('table', { class: 'data' },
        h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Size')),
        zipEntries.slice(0, 1000).map((e) => h('tr', {}, h('td', {}, e.name), h('td', {}, e.size != null ? formatBytes(e.size) : '')))))) : null;

    out.replaceChildren(...[
      h('div', { class: 'card stack' },
        h('div', { class: 'panel-head', style: { margin: 0 } }, h('h3', { style: { wordBreak: 'break-all' } }, file.name), verdict),
        kv([
          ['Detected type', type ? type.name : 'Unknown'],
          ['Detected MIME', type ? h('code', { class: 'mono' }, type.mime) : '-'],
          ['Browser-reported MIME', file.type ? h('code', { class: 'mono' }, file.type) : '(none)'],
          ['Extension', ext ? `.${ext}` : '(none)'],
          ['Size', `${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`],
          file.lastModified ? ['Last modified', new Date(file.lastModified).toLocaleString()] : null,
          ...extra,
        ])),
      h('div', { class: 'card stack' },
        toolbar(h('span', { class: 'field-label' }, `First ${head.length} bytes`), h('span', { class: 'ut-spacer' }),
          button('Copy hex', () => copyText(dump), { variant: 'ghost', iconName: 'Copy' })),
        h('pre', { class: 'ut-hex' }, dump || '(empty file)')),
      h('div', { class: 'card stack' }, toolbar(h('span', { class: 'field-label' }, 'Checksums'), h('span', { class: 'ut-spacer' }), hashBtn), hashBox),
      zipList].filter(Boolean));
  } catch (e) {
    status.error(errorMessage(e));
  }
}

export async function mount(root) {
  const out = h('div', { class: 'stack' });
  const drop = dropzone({ label: 'Choose any file', hint: 'We read the first bytes to identify the real format. Nothing is uploaded.', onFiles: ([f]) => {
    root.replaceChildren(h('div', { class: 'stack' }, dropzone({ compact: true, label: 'Inspect another file', onFiles: ([g]) => inspect(g, out) }), out));
    inspect(f, out);
  } });
  root.append(drop);
}
