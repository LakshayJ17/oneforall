import SparkMD5 from 'spark-md5';
import { h, icon, segmented, dropzone, formatBytes, createStatus, errorMessage, checkbox } from '../../ui.js';
import { textarea, toolbar, copyText } from './_utils-common.js';

const CHUNK = 4 * 1024 * 1024;
// crypto.subtle.digest needs the whole input in memory; above this size we only stream MD5/CRC32.
const SHA_LIMIT = 1024 * 1024 * 1024;
const SHA = [['SHA-1', 'SHA-1'], ['SHA-256', 'SHA-256'], ['SHA-384', 'SHA-384'], ['SHA-512', 'SHA-512']];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32Update(crc, buf) {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Hash a Blob. Streams MD5 + CRC32 in chunks; SHA via Web Crypto when the file fits. */
export async function hashBlob(blob, onProgress) {
  const md5 = new SparkMD5.ArrayBuffer();
  let crc = 0;
  for (let off = 0; off < blob.size; off += CHUNK) {
    const buf = new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer());
    md5.append(buf.buffer);
    crc = crc32Update(crc, buf);
    onProgress && onProgress(Math.min(1, (off + buf.length) / Math.max(1, blob.size)) * (blob.size <= SHA_LIMIT ? 0.5 : 1));
  }
  const out = { MD5: md5.end(), CRC32: crc.toString(16).padStart(8, '0') };
  if (blob.size <= SHA_LIMIT && globalThis.crypto && crypto.subtle) {
    const whole = await blob.arrayBuffer();
    for (let i = 0; i < SHA.length; i++) {
      out[SHA[i][1]] = hex(await crypto.subtle.digest(SHA[i][0], whole));
      onProgress && onProgress(0.5 + (0.5 * (i + 1)) / SHA.length);
    }
  }
  return out;
}

const ORDER = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512', 'CRC32'];

export async function mount(root) {
  const st = { mode: 'file', upper: false, expected: '' };
  const body = h('div', { class: 'stack' });
  const expectedInput = h('input', { class: 'input mono', placeholder: 'Paste an expected hash to verify (optional)', 'aria-label': 'Expected hash', oninput: (e) => { st.expected = e.target.value.trim().toLowerCase().replace(/^0x/, '').replace(/\s+/g, ''); highlight(); } });
  const verdict = h('div', {});
  const cards = h('div', { class: 'stack' });
  const textResults = h('div', {});
  const renderers = new Set();

  function highlight() {
    let any = false;
    for (const row of root.querySelectorAll('.ut-hash-row')) {
      const m = !!st.expected && row.dataset.hash === st.expected;
      row.classList.toggle('match', m);
      any ||= m;
    }
    const hasRows = root.querySelector('.ut-hash-row');
    verdict.replaceChildren(!st.expected || !hasRows ? '' : any
      ? h('span', { class: 'ut-badge ok' }, '✓ Match: the hash matches the highlighted value')
      : h('span', { class: 'ut-badge warn' }, '✗ No match: none of the hashes equal the expected value'));
  }

  function hashRows(hashes) {
    return h('div', { class: 'stack', style: { gap: '6px' } }, ORDER.filter((k) => hashes[k]).map((k) => {
      const v = hashes[k];
      const code = h('code', {}, st.upper ? v.toUpperCase() : v);
      const row = h('div', { class: 'ut-hash-row', 'data-hash': v },
        h('span', { class: 'ut-hash-alg' }, k), code,
        h('button', { type: 'button', class: 'icon-btn', title: `Copy ${k}`, onclick: async (e) => { const b = e.currentTarget; await copyText(code.textContent); b.style.color = 'var(--ok)'; setTimeout(() => { b.style.color = ''; }, 900); } }, icon('Copy', 16)));
      return row;
    }));
  }

  async function addFiles(files) {
    for (const f of files) {
      const status = createStatus();
      const card = h('div', { class: 'card stack' },
        h('div', { class: 'panel-head', style: { margin: 0 } }, h('h3', { style: { wordBreak: 'break-all' } }, f.name), h('span', { class: 'pill' }, formatBytes(f.size))),
        status.el);
      cards.prepend(card);
      status.busy('Hashing...', 0);
      try {
        const hashes = await hashBlob(f, (p) => status.progress(p, `Hashing... ${Math.round(p * 100)}%`));
        status.clear();
        let rows = hashRows(hashes);
        card.append(rows);
        renderers.add(() => { const n = hashRows(hashes); rows.replaceWith(n); rows = n; });
        if (!hashes['SHA-256']) card.append(h('div', { class: 'note warn' }, globalThis.crypto && crypto.subtle
          ? `SHA hashes are skipped for files over ${formatBytes(SHA_LIMIT)} because the browser must load the whole file into memory. MD5 and CRC32 were computed by streaming.`
          : 'SHA hashes need a secure (https) connection. MD5 and CRC32 were computed.'));
      } catch (e) {
        status.error(errorMessage(e));
      }
      highlight();
    }
  }

  const textInput = textarea({ class: 'textarea', placeholder: 'Type or paste text to hash (UTF-8)...', 'aria-label': 'Text to hash', style: { minHeight: '140px' } });
  let textTimer;
  textInput.addEventListener('input', () => { clearTimeout(textTimer); textTimer = setTimeout(hashText, 150); });
  async function hashText() {
    const blob = new Blob([textInput.value]);
    const hashes = await hashBlob(blob);
    textResults.replaceChildren(hashRows(hashes));
    renderers.clear();
    renderers.add(() => textResults.replaceChildren(hashRows(hashes)));
    highlight();
  }

  const drop = dropzone({ multiple: true, label: 'Choose files to hash', hint: 'Any file type, any size. Files never leave your device.', onFiles: addFiles });

  function render() {
    renderers.clear();
    if (st.mode === 'file') body.replaceChildren(drop, cards);
    else { body.replaceChildren(textInput, textResults); hashText(); }
    highlight();
  }

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      toolbar(
        segmented([['file', 'Files'], ['text', 'Text']], st.mode, (m) => { st.mode = m; cards.replaceChildren(); render(); }),
        checkbox('Uppercase', st.upper, (v) => { st.upper = v; renderers.forEach((r) => r()); highlight(); }),
        h('span', { class: 'ut-spacer' })),
      expectedInput,
      verdict),
    body));
  render();
}
