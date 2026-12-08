// 2FA / TOTP Code Generator - RFC 6238 (TOTP) and RFC 4226 (HOTP).
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { h, button, select, segmented, checkbox, numberInput, field } from '../../ui.js';
import { copyButton, toolbar } from '../utils/_utils-common.js';
import { panel, randomBytes } from './_security-common.js';

const HASH = { SHA1: sha1, SHA256: sha256, SHA512: sha512 };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Decode(s) {
  const c = s.toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (!c) throw new Error('Enter the secret key.');
  let bits = 0; let val = 0; const out = [];
  for (const ch of c) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error(`The secret key contains "${ch}", which is not a Base32 character (A-Z and 2-7).`);
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { bits -= 8; out.push((val >>> bits) & 0xff); }
  }
  if (!out.length) throw new Error('The secret key is too short.');
  return new Uint8Array(out);
}
export function base32Encode(bytes) {
  let bits = 0; let val = 0; let out = '';
  for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += B32[(val >>> bits) & 31]; } }
  if (bits) out += B32[(val << (5 - bits)) & 31];
  return out;
}

/** RFC 4226 HOTP. counter may exceed 2^32 (Number up to 2^53). */
export function hotp(key, counter, digits = 6, alg = 'SHA1') {
  const msg = new Uint8Array(8);
  const dv = new DataView(msg.buffer);
  dv.setUint32(0, Math.floor(counter / 0x100000000));
  dv.setUint32(4, counter >>> 0);
  const mac = hmac(HASH[alg], key, msg);
  const o = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[o] & 0x7f) * 0x1000000) + (mac[o + 1] << 16) + (mac[o + 2] << 8) + mac[o + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export const totp = (key, timeSec, { digits = 6, alg = 'SHA1', period = 30 } = {}) => hotp(key, Math.floor(timeSec / period), digits, alg);

/** Parse otpauth://totp/Label?secret=...&issuer=...&algorithm=...&digits=...&period=... */
export function parseOtpauth(uri) {
  const u = new URL(uri.trim());
  if (u.protocol !== 'otpauth:') throw new Error('Not an otpauth:// link.');
  const type = u.host.toLowerCase() || u.pathname.replace(/^\/+/, '').split('/')[0].toLowerCase();
  if (type !== 'totp' && type !== 'hotp') throw new Error('Only TOTP and HOTP codes are supported.');
  const p = u.searchParams;
  const label = decodeURIComponent(u.pathname.replace(/^\/+/, '').replace(/^(totp|hotp)\//i, ''));
  const alg = (p.get('algorithm') || 'SHA1').toUpperCase().replace('-', '');
  if (!HASH[alg]) throw new Error(`Unsupported algorithm: ${alg}`);
  const secret = p.get('secret');
  if (!secret) throw new Error('The link has no secret.');
  return { type, label, issuer: p.get('issuer') || '', secret, alg, digits: +(p.get('digits') || 6), period: +(p.get('period') || 30), counter: +(p.get('counter') || 0) };
}

const STORE = 'ofa-totp';

export async function mount(root) {
  const st = { type: 'totp', secret: '', alg: 'SHA1', digits: 6, period: 30, counter: 0, label: '', remember: false };
  try { const saved = JSON.parse(localStorage.getItem(STORE)); if (saved && saved.secret) Object.assign(st, saved, { remember: true }); } catch { /* ignore */ }

  const secretIn = h('input', { class: 'input mono', type: 'text', placeholder: 'Secret key (Base32) or otpauth:// link', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Secret key', value: st.secret });
  const errEl = h('div', { class: 'ut-err', hidden: true });
  const codeEl = h('div', { class: 'sec-big', id: 'totp-code', 'aria-live': 'off' }, '--- ---');
  const nextEl = h('div', { class: 'sec-muted' });
  const R = 24; const CIRC = 2 * Math.PI * R;
  const ringFg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 56 56'); ring.setAttribute('class', 'sec-ring'); ring.setAttribute('aria-hidden', 'true');
  const ringBg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const c of [ringBg, ringFg]) { c.setAttribute('cx', 28); c.setAttribute('cy', 28); c.setAttribute('r', R); }
  ringBg.setAttribute('class', 'sec-ring-bg'); ringFg.setAttribute('class', 'sec-ring-fg');
  ringFg.setAttribute('stroke-dasharray', CIRC);
  ring.append(ringBg, ringFg);
  const leftEl = h('span', { class: 'sec-muted' });
  const optsBox = h('div', { class: 'stack' });
  const labelEl = h('div', { class: 'sec-muted' });
  let key = null;
  let current = '';

  function persist() {
    try {
      if (st.remember && st.secret) localStorage.setItem(STORE, JSON.stringify({ type: st.type, secret: st.secret, alg: st.alg, digits: st.digits, period: st.period, counter: st.counter, label: st.label }));
      else localStorage.removeItem(STORE);
    } catch { /* private mode */ }
  }

  function applySecret(raw) {
    errEl.hidden = true;
    let v = raw.trim();
    try {
      if (/^otpauth:/i.test(v)) {
        const o = parseOtpauth(v);
        Object.assign(st, { type: o.type, secret: o.secret, alg: o.alg, digits: o.digits === 8 ? 8 : 6, period: o.period > 0 ? o.period : 30, counter: o.counter, label: [o.issuer, o.label].filter(Boolean).join(' · ') });
        secretIn.value = o.secret;
        v = o.secret;
        renderOpts();
      } else st.secret = v;
      key = v ? base32Decode(v) : null;
    } catch (e) { key = null; if (v) { errEl.textContent = e.message; errEl.hidden = false; } }
    labelEl.textContent = st.label;
    persist();
    tick();
  }

  function fmt(code) { return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : `${code.slice(0, 4)} ${code.slice(4)}`; }

  function tick() {
    if (!key) { codeEl.textContent = st.digits === 8 ? '---- ----' : '--- ---'; current = ''; nextEl.textContent = ''; leftEl.textContent = ''; ringFg.setAttribute('stroke-dashoffset', CIRC); return; }
    if (st.type === 'hotp') {
      current = hotp(key, st.counter, st.digits, st.alg);
      codeEl.textContent = fmt(current);
      ring.style.display = 'none'; leftEl.textContent = `Counter ${st.counter}`; nextEl.textContent = '';
      return;
    }
    ring.style.display = '';
    const now = Date.now() / 1000;
    const left = st.period - (now % st.period);
    current = totp(key, now, st);
    codeEl.textContent = fmt(current);
    nextEl.textContent = `Next: ${fmt(totp(key, now + st.period, st))}`;
    leftEl.textContent = `${Math.ceil(left)} s`;
    ringFg.setAttribute('stroke-dashoffset', CIRC * (1 - left / st.period));
    ring.classList.toggle('low', left <= 5);
  }

  function renderOpts() {
    optsBox.replaceChildren(...[
      h('div', { class: 'row' },
        field('Type', segmented([['totp', 'Time-based (TOTP)'], ['hotp', 'Counter (HOTP)']], st.type, (v) => { st.type = v; renderOpts(); persist(); tick(); })),
        field('Algorithm', select([['SHA1', 'SHA-1 (default)'], ['SHA256', 'SHA-256'], ['SHA512', 'SHA-512']], st.alg, (v) => { st.alg = v; persist(); tick(); })),
        field('Digits', select([['6', '6'], ['8', '8']], String(st.digits), (v) => { st.digits = +v; persist(); tick(); })),
        st.type === 'totp'
          ? field('Period (seconds)', numberInput(st.period, { min: 5, max: 300, onChange: (v) => { if (v >= 5 && v <= 300) { st.period = Math.round(v); persist(); tick(); } } }))
          : field('Counter', numberInput(st.counter, { min: 0, onChange: (v) => { if (v >= 0) { st.counter = Math.floor(v); persist(); tick(); } } }))),
      st.type === 'hotp' ? toolbar(button('Next code (counter + 1)', () => { st.counter += 1; renderOpts(); persist(); tick(); }, { variant: 'secondary', iconName: 'Plus' })) : null].filter(Boolean));
  }

  // QR image → otpauth link
  const qrIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const { default: jsQR } = await import('jsqr');
      const bmp = await createImageBitmap(f);
      let found = null;
      for (const max of [1200, 800, 2000, 500]) {
        const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
        const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bmp, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        found = jsQR(d.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
        if (found) break;
      }
      if (!found) throw new Error('No QR code found in that image.');
      if (!/^otpauth:/i.test(found.data)) throw new Error(/^otpauth-migration:/i.test(found.data) ? 'This is a Google Authenticator export code, which holds several accounts in a private format. Use the QR code shown by the website when you set up 2FA instead.' : 'That QR code is not a 2FA setup code.');
      secretIn.value = found.data; applySecret(found.data);
    } catch (err) { errEl.textContent = err.message; errEl.hidden = false; }
  } });

  // New secret + setup QR
  const newOut = h('div', { class: 'stack' });
  async function makeNew() {
    const secret = base32Encode(randomBytes(20));
    const uri = `otpauth://totp/${encodeURIComponent('OneForAll:me')}?secret=${secret}&issuer=OneForAll`;
    const QRCode = (await import('qrcode')).default;
    const canvas = h('canvas', {});
    await QRCode.toCanvas(canvas, uri, { width: 160, margin: 1 });
    newOut.replaceChildren(h('div', { class: 'sec-share' }, canvas, h('div', { class: 'sec-share-body' }, h('code', {}, secret), h('code', {}, uri),
      toolbar(copyButton(secret, { label: 'Copy secret' }), button('Use it above', () => { secretIn.value = uri; applySecret(uri); }, { variant: 'ghost' })))));
  }

  secretIn.addEventListener('input', () => applySecret(secretIn.value));
  renderOpts();
  root.append(h('div', { class: 'tool-work' },
    panel(null,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Secret key'), secretIn,
        h('span', { class: 'field-hint' }, 'The "setup key" a website shows when you turn on two-factor authentication.')),
      toolbar(button('Read from QR image', () => qrIn.click(), { variant: 'secondary', iconName: 'QrCode' }), qrIn,
        checkbox('Remember on this device', st.remember, (v) => { st.remember = v; persist(); })),
      errEl, optsBox),
    panel('Current code', labelEl, h('div', { class: 'sec-totp' }, codeEl, ring, leftEl), nextEl,
      toolbar(copyButton(() => current, { label: 'Copy code' }))),
    panel('Create a new secret', h('p', { class: 'sec-muted' }, 'For testing or for your own app: a random 160-bit secret with a QR code that authenticator apps can scan.'),
      toolbar(button('Generate secret', makeNew, { variant: 'secondary', iconName: 'Dices' })), newOut),
    h('p', { class: 'sec-muted' }, 'Codes are computed on your device from the secret and the current time (RFC 6238). Unless you tick "Remember", the secret is forgotten when you leave the page. The clock on this device must be correct.')));
  applySecret(st.secret);
  const iv = setInterval(tick, 250);
  return () => clearInterval(iv);
}
