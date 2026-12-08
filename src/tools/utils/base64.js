import { h, segmented, dropzone, download, formatBytes, baseName, checkbox, errorMessage } from '../../ui.js';
import { textarea, copyButton, toolbar, debounce } from './_utils-common.js';
import { sniffBytes } from './_utils-sniff.js';

/** Uint8Array → base64 (chunked to avoid call-stack limits). */
export function bytesToBase64(bytes) {
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}

/** Lenient base64 → Uint8Array: accepts data URIs, URL-safe alphabet, whitespace and missing padding. */
export function base64ToBytes(input) {
  let s = String(input).trim();
  let mime = null;
  const m = /^data:([^;,]*)(?:;[^,]*)?,/i.exec(s);
  if (m) {
    if (!/;base64,/i.test(s.slice(0, m[0].length))) {
      // Percent-encoded data URI.
      return { bytes: new TextEncoder().encode(decodeURIComponent(s.slice(m[0].length))), mime: m[1] || null };
    }
    mime = m[1] || null;
    s = s.slice(m[0].length);
  }
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (/[^A-Za-z0-9+/=]/.test(s)) {
    const bad = s.match(/[^A-Za-z0-9+/=]/)[0];
    throw new Error(`Invalid Base64: unexpected character "${bad}".`);
  }
  s = s.replace(/=+$/, '');
  if (s.length % 4 === 1) throw new Error('Invalid Base64: the input length is not valid (it may be truncated).');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime };
}

const toUrlSafe = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const wrap76 = (s) => s.replace(/.{76}(?=.)/g, '$&\n');

export async function mount(root) {
  const st = { mode: 'text', urlSafe: false, wrap: false, fUrlSafe: false, fWrap: false, dataUri: false };
  const body = h('div', { class: 'stack' });

  /* ---------------- Text mode ---------------- */
  const plain = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Plain text (UTF-8)...', 'aria-label': 'Plain text' });
  const encoded = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Base64...', 'aria-label': 'Base64' });
  const textMsg = h('div', {});
  const encode = () => {
    textMsg.replaceChildren();
    let b = bytesToBase64(new TextEncoder().encode(plain.value));
    if (st.urlSafe) b = toUrlSafe(b);
    if (st.wrap) b = wrap76(b);
    encoded.value = b;
  };
  const decode = () => {
    textMsg.replaceChildren();
    if (!encoded.value.trim()) { plain.value = ''; return; }
    try {
      const { bytes } = base64ToBytes(encoded.value);
      try {
        plain.value = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        plain.value = '';
        const t = sniffBytes(bytes);
        textMsg.replaceChildren(h('div', { class: 'note warn' }, `This Base64 decodes to binary data (${formatBytes(bytes.length)}${t ? `, looks like ${t.name}` : ''}), not text. Use "Base64 → File" to download it.`));
      }
    } catch (e) {
      textMsg.replaceChildren(h('div', { class: 'ut-err' }, errorMessage(e)));
    }
  };
  plain.addEventListener('input', debounce(encode, 120));
  encoded.addEventListener('input', debounce(decode, 120));
  const textView = h('div', { class: 'card stack' },
    toolbar(
      checkbox('URL-safe (- _ no padding)', st.urlSafe, (v) => { st.urlSafe = v; encode(); }),
      checkbox('Wrap lines at 76 chars (MIME)', st.wrap, (v) => { st.wrap = v; encode(); })),
    textMsg,
    h('div', { class: 'ut-split' },
      h('div', { class: 'ut-col' }, toolbar(h('span', { class: 'field-label' }, 'Text'), h('span', { class: 'ut-spacer' }), copyButton(() => plain.value, { class: 'btn btn-ghost btn-sm' })), plain),
      h('div', { class: 'ut-col' }, toolbar(h('span', { class: 'field-label' }, 'Base64'), h('span', { class: 'ut-spacer' }), copyButton(() => encoded.value, { class: 'btn btn-ghost btn-sm' })), encoded)),
    h('p', { class: 'muted small' }, 'Type in either box. The other updates automatically.'));

  /* ---------------- File → Base64 ---------------- */
  const fileOut = h('div', { class: 'stack' });
  let lastFile = null;
  const renderFileOut = async () => {
    const f = lastFile;
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) { fileOut.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, 'Files over 50 MB are too large to show as Base64 text in the browser.')); return; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    let b = bytesToBase64(bytes);
    if (st.fUrlSafe) b = toUrlSafe(b);
    const mime = f.type || (sniffBytes(bytes.subarray(0, 4096)) || {}).mime || 'application/octet-stream';
    const out = st.dataUri ? `data:${mime};base64,${b}` : st.fWrap ? wrap76(b) : b;
    const ta = textarea({ class: 'textarea ut-textarea-tall', readonly: true, 'aria-label': 'Base64 output' });
    ta.value = out.length > 5e6 ? out.slice(0, 5e6) : out;
    fileOut.replaceChildren(...[
      toolbar(h('strong', {}, f.name), h('span', { class: 'pill' }, `${formatBytes(f.size)} → ${formatBytes(out.length)} of text`), h('span', { class: 'ut-spacer' }),
        copyButton(() => out, { label: 'Copy' }),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => download(new Blob([out], { type: 'text/plain' }), `${baseName(f.name)}.b64.txt`) }, 'Download .txt')),
      out.length > 5e6 ? h('div', { class: 'note' }, 'Preview truncated; Copy and Download include the full text.') : null,
      ta].filter(Boolean));
  };
  const fileView = h('div', { class: 'card stack' },
    toolbar(
      checkbox('Output as data URI', st.dataUri, (v) => { st.dataUri = v; renderFileOut(); }),
      checkbox('URL-safe', st.fUrlSafe, (v) => { st.fUrlSafe = v; renderFileOut(); }),
      checkbox('Wrap at 76 chars', st.fWrap, (v) => { st.fWrap = v; renderFileOut(); })),
    dropzone({ label: 'Choose a file to encode', hint: 'Any file up to 50 MB', compact: false, onFiles: ([f]) => { lastFile = f; renderFileOut(); } }),
    fileOut);

  /* ---------------- Base64 → File ---------------- */
  const b64In = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Paste Base64 or a data: URI...', 'aria-label': 'Base64 to decode' });
  const nameIn = h('input', { class: 'input', placeholder: 'File name (optional)', 'aria-label': 'File name' });
  const decOut = h('div', {});
  const decodeFile = () => {
    try {
      const { bytes, mime } = base64ToBytes(b64In.value);
      if (!bytes.length) throw new Error('Nothing to decode.');
      const t = sniffBytes(bytes.subarray(0, 4096));
      const ext = t ? t.ext : 'bin';
      const type = mime || (t && t.mime) || 'application/octet-stream';
      let name = nameIn.value.trim() || `decoded.${ext}`;
      if (!/\.[a-z0-9]{1,6}$/i.test(name) && ext) name += `.${ext}`;
      const blob = new Blob([bytes], { type });
      const isImg = type.startsWith('image/') && type !== 'image/svg+xml';
      decOut.replaceChildren(h('div', { class: 'ut-result' },
        h('div', {}, h('strong', {}, name), ` · ${formatBytes(bytes.length)} · ${t ? t.name : 'binary data'}`),
        isImg ? h('img', { src: URL.createObjectURL(blob), alt: 'Decoded image', style: { maxWidth: '320px', maxHeight: '240px', borderRadius: '8px' } }) : null,
        h('div', {}, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => download(blob, name) }, 'Download file'))));
    } catch (e) {
      decOut.replaceChildren(h('div', { class: 'status', 'data-kind': 'error' }, errorMessage(e)));
    }
  };
  const decView = h('div', { class: 'card stack' }, b64In,
    h('div', { class: 'row' }, h('div', { class: 'field', style: { flex: 1 } }, nameIn),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: decodeFile }, 'Decode to file')),
    h('p', { class: 'muted small' }, 'The file type is detected automatically from its content.'),
    decOut);

  const views = { text: textView, file: fileView, decode: decView };
  const render = () => body.replaceChildren(views[st.mode]);
  root.append(h('div', { class: 'stack' },
    segmented([['text', 'Text ⇄ Base64'], ['file', 'File → Base64'], ['decode', 'Base64 → File']], st.mode, (m) => { st.mode = m; render(); }),
    body));
  render();
}
