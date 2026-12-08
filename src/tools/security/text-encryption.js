// Encrypt / Decrypt Text - AES-256-GCM with a PBKDF2-derived key (see _security-common.js "OFAT" container).
import { h, button, segmented, createStatus, errorMessage, download } from '../../ui.js';
import { textarea, copyButton, toolbar } from '../utils/_utils-common.js';
import { enc, dec, b64, unb64, b64url, encryptMessage, decryptMessage, passwordField, panel, PBKDF2_ITERATIONS } from './_security-common.js';

const BEGIN = '-----BEGIN OFA ENCRYPTED MESSAGE-----';
const END = '-----END OFA ENCRYPTED MESSAGE-----';

export const armor = (bytes) => `${BEGIN}\n${b64(bytes).match(/.{1,64}/g).join('\n')}\n${END}`;

/** Accepts an armored block, bare Base64 / Base64url, or a share link containing #m=... */
export function parseCipherText(text) {
  let t = text.trim();
  const link = t.match(/#m=([A-Za-z0-9_-]+)/);
  if (link) t = link[1];
  else if (t.includes(BEGIN)) t = t.slice(t.indexOf(BEGIN) + BEGIN.length, t.includes(END) ? t.indexOf(END) : undefined);
  t = t.replace(/\s+/g, '');
  if (!t) throw new Error('Paste the encrypted message first.');
  if (/[^A-Za-z0-9+/=_-]/.test(t)) throw new Error('This does not look like an encrypted message from this tool.');
  return unb64(t);
}

export async function mount(root) {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get('m');
  let mode = fromLink ? 'dec' : 'enc';
  const status = createStatus();
  const body = h('div', { class: 'stack' });
  const seg = segmented([['enc', 'Encrypt'], ['dec', 'Decrypt']], mode, (v) => { mode = v; render(); });
  root.append(h('div', { class: 'tool-work' }, seg, body));

  function render() {
    status.clear();
    const out = h('div', { class: 'stack' });
    if (mode === 'enc') {
      const input = textarea({ class: 'textarea prose', placeholder: 'Type or paste the text to protect...', 'aria-label': 'Text to encrypt' });
      const pw = passwordField({ meter: true, generate: true, autocomplete: 'new-password' });
      const go = button('Encrypt text', async () => {
        try {
          if (!input.value) throw new Error('Enter some text to encrypt.');
          if (!pw.value) throw new Error('Enter a password.');
          go.disabled = true;
          status.busy('Encrypting...');
          const bytes = await encryptMessage(enc.encode(input.value), pw.value);
          status.clear();
          const armored = armor(bytes);
          const link = `${location.origin}${location.pathname}#m=${b64url(bytes)}`;
          const box = h('textarea', { class: 'textarea sec-out', readOnly: true, rows: Math.min(12, armored.split('\n').length + 1), 'aria-label': 'Encrypted message', value: armored });
          const linkBox = link.length <= 8000 ? h('div', { class: 'stack' },
            h('span', { class: 'field-label' }, 'Share as a link'),
            h('input', { class: 'input mono', readOnly: true, value: link, 'aria-label': 'Share link', onclick: (e) => e.target.select() }),
            h('p', { class: 'sec-muted' }, 'The link opens this tool with the message filled in. The encrypted text sits after the # and is never sent to a server. Send the password separately, by another channel.'),
            toolbar(copyButton(link, { label: 'Copy link' }))) : h('p', { class: 'sec-muted' }, 'This message is too long for a share link. Send the encrypted text or the file instead.');
          out.replaceChildren(panel('Encrypted message', box,
            toolbar(copyButton(armored, { label: 'Copy message' }), button('Download .txt', () => download(new Blob([armored + '\n'], { type: 'text/plain' }), 'encrypted-message.txt'), { variant: 'secondary', iconName: 'Download' })),
            linkBox,
            h('div', { class: 'note warn' }, 'There is no way to recover a lost password.')));
        } catch (e) { status.error(errorMessage(e)); out.replaceChildren(); } finally { go.disabled = false; }
      }, { iconName: 'Lock' });
      body.replaceChildren(
        panel(null, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Text'), input),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
          h('div', { class: 'run-row' }, go), status.el,
          h('p', { class: 'sec-muted' }, `AES-256-GCM with a key derived from your password (PBKDF2-HMAC-SHA256, ${PBKDF2_ITERATIONS.toLocaleString()} iterations, random salt). Nothing leaves your device.`)),
        out);
    } else {
      const input = textarea({ placeholder: 'Paste the encrypted message or the share link...', 'aria-label': 'Encrypted message' });
      if (fromLink) input.value = fromLink;
      const pw = passwordField({ autocomplete: 'off' });
      const go = button('Decrypt text', async () => {
        try {
          const bytes = parseCipherText(input.value);
          if (!pw.value) throw new Error('Enter the password.');
          go.disabled = true;
          status.busy('Decrypting...');
          const plain = await decryptMessage(bytes, pw.value);
          let text;
          try { text = dec.decode(plain); } catch { throw new Error('The message decrypted, but it is not text.'); }
          status.clear();
          const box = h('textarea', { class: 'textarea prose', readOnly: true, rows: Math.min(14, text.split('\n').length + 2), 'aria-label': 'Decrypted text', value: text });
          out.replaceChildren(panel('Decrypted text', box, toolbar(copyButton(text, { label: 'Copy text' }))));
        } catch (e) { status.error(errorMessage(e)); out.replaceChildren(); } finally { go.disabled = false; }
      }, { iconName: 'LockOpen' });
      pw.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
      body.replaceChildren(
        panel(null, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Encrypted message'), input),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
          h('div', { class: 'run-row' }, go), status.el),
        out);
    }
  }
  render();
}
