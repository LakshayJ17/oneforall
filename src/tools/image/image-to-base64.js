import { h, download, dropzone, segmented, button, icon, formatBytes, readDataURL, results, errorMessage, createStatus } from '../../ui.js';
import { IMAGE_ACCEPT, copyText, decode } from './_image-lib.js';

function snippetBox(title, text) {
  const ta = h('textarea', { class: 'textarea', readonly: true, rows: 4, spellcheck: false }, text);
  const btn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => copyText(text, btn) }, icon('Copy', 14), h('span', { class: 'ofa-img-copylabel' }, 'Copy'));
  return h('div', { class: 'ofa-img-snip' }, h('div', { class: 'ofa-img-snip-head' }, h('strong', {}, title), btn), ta);
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'image/bmp': 'bmp', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' };

export async function mount(root) {
  let mode = 'enc';
  const body = h('div', { class: 'tool-work' });
  root.append(h('div', { style: { marginBottom: '16px' } }, segmented([['enc', 'Image → Base64'], ['dec', 'Base64 → Image']], mode, (v) => { mode = v; render(); })), body);

  function render() { if (mode === 'enc') encUI(); else decUI(); }

  function encUI() {
    body.replaceChildren(dropzone({ accept: IMAGE_ACCEPT, label: 'Choose an image', hint: 'Best for small images (icons, logos). Base64 is about 33% larger than the file.', onFiles: ([f]) => show(f) }));
  }

  async function show(f) {
    try {
      let mime = f.type;
      if (!mime) mime = Object.keys(EXT).find((k) => EXT[k] === f.name.split('.').pop().toLowerCase()) || 'application/octet-stream';
      const url = await readDataURL(new Blob([f], { type: mime }));
      const b64 = url.slice(url.indexOf(',') + 1);
      let dims = '';
      try { const d = await decode(f); dims = `${d.width}×${d.height}`; d.close(); } catch { /* not decodable: still encode */ }
      const alt = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      body.replaceChildren(h('div', { class: 'ofa-img-layout' },
        h('div', { class: 'card stack' },
          h('div', { class: 'ofa-img-headrow', style: { marginBottom: 0 } }, h('h3', {}, f.name), button('Choose another', encUI, { variant: 'ghost', iconName: 'RefreshCw' })),
          h('div', { class: 'stat-grid' },
            h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, formatBytes(f.size)), h('div', { class: 'stat-label' }, 'File size')),
            h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, formatBytes(url.length)), h('div', { class: 'stat-label' }, 'Data URI length')),
            dims ? h('div', { class: 'stat' }, h('div', { class: 'stat-val' }, dims), h('div', { class: 'stat-label' }, 'Dimensions')) : null),
          f.size > 100 * 1024 ? h('p', { class: 'note warn' }, 'This image is over 100 KB. Inlining large images makes pages slower; consider linking the file instead.') : null,
          snippetBox('Data URI', url),
          snippetBox('Base64 only', b64),
          snippetBox('HTML <img>', `<img src="${url}" alt="${alt}"${dims ? ` width="${dims.split('×')[0]}" height="${dims.split('×')[1]}"` : ''}>`),
          snippetBox('CSS background', `background-image: url("${url}");`),
          snippetBox('Markdown', `![${alt}](${url})`),
          h('div', { class: 'row' },
            button('Download as .txt', () => download(new Blob([url], { type: 'text/plain' }), `${f.name}.base64.txt`), { variant: 'secondary', iconName: 'Download' }))),
        h('div', { class: 'card' }, h('div', { class: 'ofa-img-stage' }, h('img', { src: url, alt: f.name })))));
    } catch (e) { encUI(); body.append(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e))); }
  }

  function decUI() {
    const status = createStatus();
    const out = h('div');
    const ta = h('textarea', { class: 'textarea', rows: 8, placeholder: 'Paste a data URI (data:image/png;base64,...) or raw Base64 here', spellcheck: false });
    const go = button('Decode image', async () => {
      out.replaceChildren(); status.clear();
      try {
        let text = ta.value.trim();
        if (!text) throw new Error('Paste some Base64 first.');
        let mime = null;
        const m = /^data:([^;,]+)?(;[^,]*)?,/i.exec(text);
        if (m) {
          if (!/;base64/i.test(m[2] || '')) throw new Error('Only base64-encoded data URIs are supported.');
          mime = m[1];
          text = text.slice(m[0].length);
        }
        text = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
        while (text.length % 4) text += '=';
        let bin;
        try { bin = atob(text); } catch { throw new Error('That is not valid Base64.'); }
        const u8 = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        mime = mime || sniff(u8);
        if (!mime || !mime.startsWith('image/')) throw new Error('The decoded data is not a recognizable image.');
        const blob = new Blob([u8], { type: mime });
        (await decode(blob)).close?.();
        out.replaceChildren(results([{ name: `decoded.${EXT[mime] || 'bin'}`, blob }], {}));
      } catch (e) { status.error(errorMessage(e)); }
    }, { iconName: 'Zap', class: 'btn btn-primary btn-lg' });
    body.replaceChildren(h('div', { class: 'card stack' }, ta, h('div', { class: 'run-row' }, go), status.el), out);
  }

  render();
}

function sniff(u8) {
  const s = (o, n) => String.fromCharCode(...u8.subarray(o, o + n));
  if (u8[0] === 0x89 && s(1, 3) === 'PNG') return 'image/png';
  if (u8[0] === 0xff && u8[1] === 0xd8) return 'image/jpeg';
  if (s(0, 3) === 'GIF') return 'image/gif';
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'image/webp';
  if (s(0, 2) === 'BM') return 'image/bmp';
  if (s(4, 8) === 'ftypavif') return 'image/avif';
  if (u8[0] === 0 && u8[1] === 0 && u8[2] === 1 && u8[3] === 0) return 'image/x-icon';
  if (/^\s*(<\?xml|<svg)/i.test(s(0, 100))) return 'image/svg+xml';
  return null;
}
