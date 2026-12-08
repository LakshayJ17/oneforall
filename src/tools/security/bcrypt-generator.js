// Bcrypt Hash Generator & Verifier - bcrypt (bcryptjs), PBKDF2 (WebCrypto / noble) and scrypt (noble).
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { h, button, select, segmented, slider, field, numberInput, createStatus, errorMessage } from '../../ui.js';
import { copyButton, toolbar } from '../utils/_utils-common.js';
import { enc, b64, unb64, hex, randomBytes, passwordField, panel } from './_security-common.js';

const nopad = (bytes) => b64(bytes).replace(/=+$/, '');
const SALT_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function randomSaltText(n = 22) { const r = randomBytes(n); return [...r].map((b) => SALT_CHARS[b % 62]).join('').slice(0, n); }

async function pbkdf2(password, salt, iterations, hashName, len) {
  const pw = enc.encode(password);
  if (globalThis.crypto?.subtle) {
    const k = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: hashName === 'sha512' ? 'SHA-512' : 'SHA-256', salt, iterations }, k, len * 8));
  }
  return pbkdf2Async(hashName === 'sha512' ? sha512 : sha256, pw, salt, { c: iterations, dkLen: len });
}

/** Django-compatible: pbkdf2_sha256$<iterations>$<salt>$<base64 hash> */
export async function pbkdf2Hash(password, { iterations = 600000, hash = 'sha256', salt = randomSaltText() } = {}) {
  const dk = await pbkdf2(password, enc.encode(salt), iterations, hash, hash === 'sha512' ? 64 : 32);
  return `pbkdf2_${hash}$${iterations}$${salt}$${b64(dk)}`;
}
/** PHC string: $scrypt$ln=<log2 N>,r=<r>,p=<p>$<salt b64>$<hash b64> (Base64 without padding) */
export async function scryptHash(password, { ln = 15, r = 8, p = 1, salt = randomBytes(16), onProgress } = {}) {
  const dk = await scryptAsync(enc.encode(password), salt, { N: 2 ** ln, r, p, dkLen: 32, onProgress });
  return `$scrypt$ln=${ln},r=${r},p=${p}$${nopad(salt)}$${nopad(dk)}`;
}

const eq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

export function detect(hashStr) {
  const s = hashStr.trim();
  if (/^\$2[abxy]\$\d\d\$[./A-Za-z0-9]{53}$/.test(s)) return 'bcrypt';
  if (/^pbkdf2_sha(256|512)\$\d+\$[^$]+\$[A-Za-z0-9+/=]+$/.test(s)) return 'pbkdf2';
  if (/^\$scrypt\$ln=\d+,r=\d+,p=\d+\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/.test(s)) return 'scrypt';
  return null;
}

export async function verify(password, hashStr) {
  const s = hashStr.trim();
  const kind = detect(s);
  if (kind === 'bcrypt') {
    const bcrypt = (await import('bcryptjs')).default;
    return bcrypt.compare(password, s.replace(/^\$2x\$/, '$2a$'));
  }
  if (kind === 'pbkdf2') {
    const [algo, it, salt, want] = s.split('$');
    const w = unb64(want);
    const iterations = +it;
    if (iterations > 20000000) throw new Error('The iteration count in this hash is unreasonably high.');
    return eq(await pbkdf2(password, enc.encode(salt), iterations, algo.slice(7), w.length), w);
  }
  if (kind === 'scrypt') {
    const [, , params, salt, want] = s.split('$');
    const m = params.match(/ln=(\d+),r=(\d+),p=(\d+)/);
    const ln = +m[1];
    if (ln > 22) throw new Error('This hash needs more memory than a browser tab can use.');
    const w = unb64(want);
    return eq(await scryptAsync(enc.encode(password), unb64(salt), { N: 2 ** ln, r: +m[2], p: +m[3], dkLen: w.length }), w);
  }
  throw new Error('Unrecognised hash. Supported: bcrypt ($2a$, $2b$, $2y$), PBKDF2 (pbkdf2_sha256$...) and scrypt ($scrypt$...).');
}

export async function mount(root) {
  const st = { mode: 'hash', alg: 'bcrypt', cost: 10, iterations: 600000, pbHash: 'sha256', ln: 15, r: 8, p: 1 };
  const body = h('div', { class: 'stack' });
  root.append(h('div', { class: 'tool-work' }, segmented([['hash', 'Create hash'], ['verify', 'Verify password']], st.mode, (v) => { st.mode = v; render(); }), body));

  function render() {
    const status = createStatus();
    const out = h('div', { class: 'stack' });
    if (st.mode === 'hash') {
      const pw = passwordField({ placeholder: 'Password to hash', autocomplete: 'off' });
      const optBox = h('div', { class: 'stack' });
      const renderOpts = () => {
        if (st.alg === 'bcrypt') optBox.replaceChildren(field('Cost factor (rounds)', slider(st.cost, { min: 4, max: 15, onChange: (v) => { st.cost = v; }, format: (v) => `${v} (2^${v})` }), 'Each step doubles the work. 10-12 is typical for web apps; higher takes noticeably longer here.'));
        else if (st.alg === 'pbkdf2') optBox.replaceChildren(h('div', { class: 'row' },
          field('Hash', select([['sha256', 'SHA-256'], ['sha512', 'SHA-512']], st.pbHash, (v) => { st.pbHash = v; })),
          field('Iterations', numberInput(st.iterations, { min: 1000, max: 10000000, step: 1000, onChange: (v) => { st.iterations = v; } }), 'OWASP suggests 600,000 for SHA-256.')));
        else optBox.replaceChildren(h('div', { class: 'row' },
          field('Work factor N', select([14, 15, 16, 17, 18].map((n) => [String(n), `2^${n} (${(2 ** n * 8 * 128 / 1048576) | 0} MB at r=8)`]), String(st.ln), (v) => { st.ln = +v; })),
          field('Block size r', numberInput(st.r, { min: 1, max: 32, onChange: (v) => { st.r = v; } })),
          field('Parallelism p', numberInput(st.p, { min: 1, max: 16, onChange: (v) => { st.p = v; } }))));
      };
      renderOpts();
      const go = button('Generate hash', async () => {
        try {
          const password = pw.value;
          if (!password) throw new Error('Enter a password to hash.');
          go.disabled = true;
          status.busy('Hashing...', 0);
          await new Promise((r) => setTimeout(r, 30));
          const t0 = performance.now();
          let result; let notes = [];
          if (st.alg === 'bcrypt') {
            const bcrypt = (await import('bcryptjs')).default;
            if (bcrypt.truncates(password)) notes.push('bcrypt only uses the first 72 bytes of a password; the rest of this one is ignored.');
            result = await bcrypt.hash(password, st.cost, undefined, (p) => status.progress(p));
            if (typeof result !== 'string' || result.length !== 60) throw new Error('Hashing failed.');
          } else if (st.alg === 'pbkdf2') {
            if (!(st.iterations >= 1000 && st.iterations <= 10000000)) throw new Error('Iterations must be between 1,000 and 10,000,000.');
            result = await pbkdf2Hash(password, { iterations: Math.round(st.iterations), hash: st.pbHash });
            notes.push('Format: pbkdf2_<hash>$<iterations>$<salt>$<Base64 hash>, as used by Django.');
          } else {
            if (!(st.r >= 1 && st.r <= 32 && st.p >= 1 && st.p <= 16)) throw new Error('r must be 1-32 and p 1-16.');
            if (2 ** st.ln * st.r * 128 > 1.5 * 2 ** 30) throw new Error('These settings need more than 1.5 GB of memory. Lower N or r.');
            result = await scryptHash(password, { ln: st.ln, r: Math.round(st.r), p: Math.round(st.p), onProgress: (p) => status.progress(p) });
            notes.push('Format: PHC string, $scrypt$ln=<log2 N>,r=,p=$<salt>$<hash> (Base64 without padding, 32-byte key).');
          }
          const ms = performance.now() - t0;
          status.clear();
          out.replaceChildren(panel('Hash', h('textarea', { class: 'textarea sec-out', readOnly: true, rows: 3, id: 'hash-out', 'aria-label': 'Hash', value: result }),
            toolbar(copyButton(result)),
            h('p', { class: 'sec-muted' }, `Took ${ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`} on this device. A new random salt is used every time, so the same password gives a different hash on each run; that is expected.`),
            notes.map((n) => h('p', { class: 'sec-muted' }, n))));
        } catch (e) { status.error(errorMessage(e)); } finally { go.disabled = false; }
      }, { iconName: 'Hash' });
      body.replaceChildren(panel(null,
        field('Algorithm', segmented([['bcrypt', 'bcrypt'], ['pbkdf2', 'PBKDF2'], ['scrypt', 'scrypt']], st.alg, (v) => { st.alg = v; renderOpts(); })),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
        optBox, h('div', { class: 'run-row' }, go), status.el), out);
    } else {
      const pw = passwordField({ placeholder: 'Password to check', autocomplete: 'off' });
      const hashIn = h('textarea', { class: 'textarea sec-out', rows: 3, placeholder: '$2b$10$...  or  pbkdf2_sha256$...  or  $scrypt$...', spellcheck: 'false', 'aria-label': 'Hash' });
      const kindEl = h('span', { class: 'field-hint' });
      hashIn.addEventListener('input', () => { const k = detect(hashIn.value); kindEl.textContent = hashIn.value.trim() ? (k ? `Detected: ${k}` : 'Unrecognised hash format') : ''; });
      const go = button('Verify', async () => {
        try {
          if (!hashIn.value.trim()) throw new Error('Paste the hash to check against.');
          if (!pw.value) throw new Error('Enter the password.');
          go.disabled = true;
          status.busy('Checking...');
          await new Promise((r) => setTimeout(r, 30));
          const ok = await verify(pw.value, hashIn.value);
          status.clear();
          out.replaceChildren(h('div', { class: ok ? 'sec-ok' : 'sec-bad', id: 'verify-result' }, ok ? 'Match: this password produces this hash.' : 'No match: this password does not produce this hash.'));
        } catch (e) { out.replaceChildren(); status.error(errorMessage(e)); } finally { go.disabled = false; }
      }, { iconName: 'ShieldCheck' });
      body.replaceChildren(panel(null,
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Hash'), hashIn, kindEl),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el),
        h('div', { class: 'run-row' }, go), status.el, out));
    }
  }
  render();
}
