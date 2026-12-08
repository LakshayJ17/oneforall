// HMAC Generator - HMAC-SHA-1/256/384/512 over text or a file (streamed), hex or Base64 output, with verification.
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js';
import { h, select, segmented, field, dropzone, formatBytes, createStatus, errorMessage } from '../../ui.js';
import { textarea, copyButton, debounce } from '../utils/_utils-common.js';
import { enc, hex, unhex, b64, unb64, panel } from './_security-common.js';

const HASH = { 'SHA-1': sha1, 'SHA-256': sha256, 'SHA-384': sha384, 'SHA-512': sha512 };

export function keyBytes(text, format) {
  if (format === 'hex') return unhex(text);
  if (format === 'base64') return unb64(text);
  return enc.encode(text);
}
export const hmacBytes = (alg, key, data) => hmac(HASH[alg], key, data);

async function hmacFile(alg, key, file, onProgress) {
  const m = hmac.create(HASH[alg], key);
  const CH = 4 * 1024 * 1024;
  for (let o = 0; o < file.size; o += CH) {
    m.update(new Uint8Array(await file.slice(o, o + CH).arrayBuffer()));
    onProgress((o + CH) / file.size);
    await new Promise((r) => setTimeout(r, 0));
  }
  return m.digest();
}

export async function mount(root) {
  const st = { source: 'text', alg: 'SHA-256', keyFormat: 'text', out: 'hex', file: null };
  const status = createStatus();
  const msg = textarea({ placeholder: 'Message to sign...', 'aria-label': 'Message' });
  const keyIn = h('input', { class: 'input mono', type: 'text', placeholder: 'Secret key', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Secret key' });
  const outEl = h('textarea', { class: 'textarea sec-out', readOnly: true, rows: 3, 'aria-label': 'HMAC', id: 'hmac-out' });
  const expectIn = h('input', { class: 'input mono', type: 'text', placeholder: 'Paste a signature to compare (optional)', spellcheck: 'false', 'aria-label': 'Expected signature' });
  const verdict = h('div', { hidden: true });
  const fileInfo = h('p', { class: 'sec-muted' });
  const srcBox = h('div', { class: 'stack' });
  let mac = null;
  let seq = 0;

  function show() {
    outEl.value = mac ? (st.out === 'hex' ? hex(mac) : b64(mac)) : '';
    const exp = expectIn.value.trim();
    verdict.hidden = !(mac && exp);
    if (mac && exp) {
      const norm = (s) => s.replace(/^sha\d+=/i, '').replace(/[\s:]/g, '');
      const e = norm(exp);
      const ok = e.toLowerCase() === hex(mac) || e.replace(/=+$/, '') === b64(mac).replace(/=+$/, '') || e.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '') === b64(mac).replace(/=+$/, '');
      verdict.className = ok ? 'sec-ok' : 'sec-bad';
      verdict.textContent = ok ? 'Match: the signature is valid.' : 'No match: the signature is different.';
    }
  }

  const compute = debounce(async () => {
    const my = ++seq;
    status.clear();
    mac = null;
    try {
      if (!keyIn.value) { show(); return; }
      const key = keyBytes(keyIn.value, st.keyFormat);
      if (st.source === 'text') mac = hmacBytes(st.alg, key, enc.encode(msg.value));
      else if (st.file) {
        status.busy('Reading file...', 0);
        const r = await hmacFile(st.alg, key, st.file, (f) => { if (my === seq) status.progress(Math.min(1, f)); });
        if (my !== seq) return;
        status.clear();
        mac = r;
      }
    } catch (e) { if (my === seq) status.error(errorMessage(e)); }
    if (my === seq) show();
  }, 150);

  function renderSrc() {
    if (st.source === 'text') srcBox.replaceChildren(h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Message'), msg));
    else srcBox.replaceChildren(dropzone({ compact: !!st.file, label: st.file ? 'Choose another file' : 'Choose a file to sign', hint: 'Any file, any size', onFiles: (f) => { st.file = f[0]; fileInfo.textContent = `${st.file.name} · ${formatBytes(st.file.size)}`; renderSrc(); compute(); } }), fileInfo);
  }
  msg.addEventListener('input', compute);
  keyIn.addEventListener('input', compute);
  expectIn.addEventListener('input', show);
  renderSrc();
  root.append(h('div', { class: 'tool-work' },
    panel(null,
      field('Input', segmented([['text', 'Text'], ['file', 'File']], st.source, (v) => { st.source = v; renderSrc(); compute(); })),
      srcBox,
      h('div', { class: 'row' },
        h('label', { class: 'field', style: { flex: '3' } }, h('span', { class: 'field-label' }, 'Secret key'), keyIn),
        field('Key format', select([['text', 'Text (UTF-8)'], ['hex', 'Hex'], ['base64', 'Base64']], st.keyFormat, (v) => { st.keyFormat = v; compute(); }))),
      h('div', { class: 'row' },
        field('Algorithm', select(Object.keys(HASH).map((k) => [k, `HMAC-${k}`]), st.alg, (v) => { st.alg = v; compute(); })),
        field('Output', segmented([['hex', 'Hex'], ['base64', 'Base64']], st.out, (v) => { st.out = v; show(); }))),
      status.el),
    panel('HMAC', outEl, h('div', { class: 'ut-toolbar' }, copyButton(() => outEl.value)),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Verify'), expectIn), verdict),
    h('p', { class: 'sec-muted' }, 'Text is signed as UTF-8, exactly as typed (including line breaks). The key and message stay on your device.')));
}
