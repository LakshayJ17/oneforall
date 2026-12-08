// Steganography: Hide Text in Image - LSB embedding, PNG in/out via UPNG so pixel values survive exactly.
import { h, button, segmented, field, checkbox, dropzone, createStatus, errorMessage, formatBytes, results, download } from '../../ui.js';
import { textarea, copyButton, toolbar } from '../utils/_utils-common.js';
import { enc, passwordField, panel } from './_security-common.js';
import { capacity, buildPayload, embed, extract, openPayload, STEGO_HEADER } from './_security-stego.js';

const getUpng = () => import('upng-js').then((m) => m.default || m);
const MAX_PIXELS = 40e6;

async function coverPixels(file) {
  // PNG covers are read exactly (canvas premultiplies alpha and would alter semi-transparent pixels).
  const sig = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47) {
    try { return await pngPixels(file); } catch { /* fall back to the browser decoder (e.g. animated or unusual PNG) */ }
  }
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This file is not an image the browser can read.'); });
  if (bmp.width * bmp.height > MAX_PIXELS) throw new Error('This image is too large (over 40 megapixels). Resize it first.');
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

/** Exact RGBA of a PNG (no canvas: premultiplied alpha would disturb the low bits). */
async function pngPixels(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!isPng) { const e = new Error('Hidden messages only survive in PNG files. This file is not a PNG, so it cannot contain one (JPEG and messaging apps re-compress images and destroy the hidden data).'); e.notPng = true; throw e; }
  const UPNG = await getUpng();
  let img;
  try { img = UPNG.decode(bytes.buffer); } catch { throw new Error('This PNG file is damaged.'); }
  if (img.width * img.height > MAX_PIXELS) throw new Error('This image is too large (over 40 megapixels).');
  return { width: img.width, height: img.height, data: new Uint8Array(UPNG.toRGBA8(img)[0]) };
}

export async function mount(root) {
  let mode = 'hide';
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'tool-work' }, segmented([['hide', 'Hide a message'], ['reveal', 'Reveal a message']], mode, (v) => { mode = v; render(); }), body));

  function renderHide() {
    const st = { cover: null, pixels: null, kind: 'text', secretFile: null, bpc: 1 };
    const status = createStatus();
    const out = h('div', {});
    const msg = textarea({ class: 'textarea prose', placeholder: 'Secret message...', 'aria-label': 'Secret message' });
    const pw = passwordField({ placeholder: 'Optional password', meter: true, autocomplete: 'new-password' });
    const capBar = h('div', {}); const capWrap = h('div', { class: 'sec-cap' }, capBar); const capText = h('span', { class: 'sec-muted', id: 'stego-cap' });
    const coverInfo = h('p', { class: 'sec-muted' });
    const secretBox = h('div', { class: 'stack' });
    const need = () => (st.kind === 'text' ? enc.encode(msg.value).length : (st.secretFile ? st.secretFile.size + 2 + enc.encode(st.secretFile.name).length : 0)) + (pw.value ? 54 : 0);
    const updateCap = () => {
      if (!st.pixels) { capWrap.hidden = true; capText.textContent = ''; return; }
      const cap = capacity(st.pixels.data, st.bpc); const n = need();
      capWrap.hidden = false; capWrap.classList.toggle('over', n > cap);
      capBar.style.width = `${Math.min(100, cap ? (n / cap) * 100 : 100)}%`;
      capText.textContent = `${formatBytes(n)} of ${formatBytes(cap)} used${n > cap ? ' (too large for this image)' : ''}`;
    };
    const renderSecret = () => {
      if (st.kind === 'text') secretBox.replaceChildren(h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Secret message'), msg));
      else secretBox.replaceChildren(dropzone({ compact: true, label: st.secretFile ? `${st.secretFile.name} · ${formatBytes(st.secretFile.size)} . Choose another` : 'Choose the file to hide', hint: 'Small files only: it must fit in the image', onFiles: (f) => { st.secretFile = f[0]; renderSecret(); updateCap(); } }));
    };
    msg.addEventListener('input', updateCap); pw.input.addEventListener('input', updateCap);
    renderSecret();
    const go = button('Hide in image', async () => {
      try {
        if (!st.pixels) throw new Error('Choose a cover image first.');
        if (st.kind === 'text' && !msg.value) throw new Error('Type the message to hide.');
        if (st.kind === 'file' && !st.secretFile) throw new Error('Choose the file to hide.');
        go.disabled = true; status.busy('Hiding...');
        await new Promise((r) => setTimeout(r, 30));
        const { body: payload, flags } = await buildPayload(st.kind === 'text' ? { text: msg.value, password: pw.value } : { file: { name: st.secretFile.name, bytes: new Uint8Array(await st.secretFile.arrayBuffer()) }, password: pw.value });
        if (payload.length > capacity(st.pixels.data, st.bpc)) throw new Error(`The message needs ${formatBytes(payload.length)} but this image can hold ${formatBytes(capacity(st.pixels.data, st.bpc))}. Use a larger image${st.bpc === 1 ? ', or turn on "Double capacity"' : ''}.`);
        const px = embed(st.pixels.data, payload, flags, st.bpc);
        const UPNG = await getUpng();
        const png = new Uint8Array(UPNG.encode([px.buffer], st.pixels.width, st.pixels.height, 0));
        // Self-check: read it back exactly as the reveal mode would.
        const back = extract(new Uint8Array(UPNG.toRGBA8(UPNG.decode(png.buffer))[0]));
        if (!back || back.body.length !== payload.length || back.body.some((v, i) => v !== payload[i])) throw new Error('Internal check failed: the message did not read back correctly. Nothing was saved.');
        status.clear();
        const name = `${st.cover.name.replace(/\.[^.]+$/, '')}-secret.png`;
        out.replaceChildren(results([{ name, blob: new Blob([png], { type: 'image/png' }), note: pw.value ? 'message hidden · password-protected' : 'message hidden' }], { title: 'Image with hidden message' }),
          h('div', { class: 'note warn' }, 'Send this PNG as a file (email attachment, cloud link, "send as document"). Messaging apps and social networks re-compress photos, and converting to JPEG, resizing or editing destroys the hidden message.'));
      } catch (e) { status.error(errorMessage(e)); } finally { go.disabled = false; }
    }, { iconName: 'EyeOff' });
    body.replaceChildren(panel('1. Cover image',
      dropzone({ accept: 'image/*', compact: true, label: 'Choose the image to hide the message in', hint: 'PNG, JPG, WebP... the result is always a PNG', onFiles: async (f) => {
        try { status.clear(); st.pixels = await coverPixels(f[0]); st.cover = f[0]; coverInfo.textContent = `${f[0].name} · ${st.pixels.width} × ${st.pixels.height}`; updateCap(); } catch (e) { st.pixels = null; coverInfo.textContent = ''; updateCap(); status.error(errorMessage(e)); }
      } }), coverInfo),
    panel('2. What to hide',
      field('Hide', segmented([['text', 'Text'], ['file', 'A file']], st.kind, (v) => { st.kind = v; renderSecret(); updateCap(); })),
      secretBox, capWrap, capText,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password (recommended)'), pw.el,
        h('span', { class: 'field-hint' }, 'Without a password anyone who suspects a hidden message can read it with this tool. With one, it is encrypted with AES-256.')),
      checkbox('Double capacity (uses 2 bits per colour; changes are slightly easier to detect)', false, (v) => { st.bpc = v ? 2 : 1; updateCap(); }),
      h('div', { class: 'run-row' }, go), status.el),
    out);
    updateCap();
  }

  function renderReveal() {
    const status = createStatus();
    const out = h('div', { class: 'stack' });
    const pw = passwordField({ placeholder: 'Password (if one was used)', autocomplete: 'off' });
    let found = null;
    const info = h('p', { class: 'sec-muted' });
    async function show() {
      out.replaceChildren();
      if (!found) return;
      try {
        status.busy('Reading...');
        const r = await openPayload(found, pw.value);
        status.clear();
        if (r.text != null) out.replaceChildren(panel('Hidden message', h('textarea', { class: 'textarea prose', readOnly: true, id: 'stego-out', rows: Math.min(14, r.text.split('\n').length + 2), 'aria-label': 'Hidden message', value: r.text }), toolbar(copyButton(r.text))));
        else out.replaceChildren(results([{ name: r.file.name, blob: new Blob([r.file.bytes]), note: 'hidden file' }], { title: 'Hidden file found' }));
      } catch (e) { if (e.needPassword) status.info('This image holds a password-protected message. Enter the password and press Reveal.'); else status.error(errorMessage(e)); }
    }
    pw.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') show(); });
    body.replaceChildren(panel(null,
      dropzone({ accept: 'image/png,.png', compact: true, label: 'Choose the PNG image', hint: 'The original PNG file, not a screenshot or a re-saved copy', onFiles: async (f) => {
        found = null; out.replaceChildren(); status.clear(); info.textContent = '';
        try {
          const px = await pngPixels(f[0]);
          found = extract(px.data);
          info.textContent = `${f[0].name} · ${px.width} × ${px.height}`;
          if (!found) { status.error('No hidden message found in this image. If it was sent through a messaging app, edited or converted, the message has been destroyed.'); return; }
          await show();
        } catch (e) { status.error(errorMessage(e)); }
      } }), info,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
      h('div', { class: 'run-row' }, button('Reveal', () => { if (!found) status.error('Choose a PNG image first.'); else show(); }, { iconName: 'Eye' })), status.el), out);
  }
  const render = () => (mode === 'hide' ? renderHide() : renderReveal());
  render();
}
