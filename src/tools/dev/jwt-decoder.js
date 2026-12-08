import { h, checkbox } from '../../ui.js';
import { head, textarea, copyButton, debounce, kids } from './_dev-common.js';

export function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  if (!/^[A-Za-z0-9+/]*={0,3}$/.test(b64)) throw new Error('Invalid base64url data.');
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const td = new TextDecoder('utf-8', { fatal: true });

export function decodeJWT(token) {
  const t = token.trim().replace(/^Bearer\s+/i, '');
  const parts = t.split('.');
  if (parts.length === 5) throw new Error('This is an encrypted token (JWE, 5 parts). Its payload can only be read with the decryption key.');
  if (parts.length !== 3) throw new Error(`A JWT has 3 parts separated by dots; this has ${parts.length}.`);
  const dec = (p, name) => {
    try { return JSON.parse(td.decode(b64urlToBytes(p))); } catch { throw new Error(`The ${name} is not valid base64url-encoded JSON.`); }
  };
  return { header: dec(parts[0], 'header'), payload: dec(parts[1], 'payload'), signature: parts[2], signingInput: `${parts[0]}.${parts[1]}`, raw: parts };
}

const HASH = { 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };

function pemToDer(pem) {
  const m = /-----BEGIN ([A-Z ]+)-----([\s\S]+?)-----END \1-----/.exec(pem);
  if (!m) throw new Error('Paste a PEM public key (-----BEGIN PUBLIC KEY-----) or a JWK.');
  if (/RSA PUBLIC KEY/.test(m[1])) throw new Error('PKCS#1 "RSA PUBLIC KEY" format is not supported; convert it to "PUBLIC KEY" (SPKI), e.g. openssl rsa -pubin -RSAPublicKey_in -in key.pem -pubout.');
  if (/CERTIFICATE/.test(m[1])) throw new Error('Paste the public key, not a certificate (openssl x509 -pubkey -noout -in cert.pem).');
  if (/PRIVATE/.test(m[1])) throw new Error('That is a private key. Only paste the public key.');
  return Uint8Array.from(atob(m[2].replace(/\s+/g, '')), (c) => c.charCodeAt(0));
}

/** Verify signature. key: string (secret or PEM/JWK). Returns true/false; throws for unsupported setups. */
export async function verifyJWT(token, key, { secretBase64 = false } = {}) {
  const { header, signature, signingInput } = decodeJWT(token);
  const alg = String(header.alg || '');
  const data = new TextEncoder().encode(signingInput);
  const sig = b64urlToBytes(signature);
  const m = /^(HS|RS|PS|ES)(256|384|512)$/.exec(alg);
  if (alg === 'none') throw new Error('alg "none" means the token is unsigned. Never accept such tokens.');
  if (alg === 'EdDSA' || alg === 'Ed25519') return verifyEd25519(key.trim(), header, sig, data);
  if (!m) throw new Error(`Algorithm "${alg}" is not supported here. Supported: HS, RS, PS and ES (256/384/512) and EdDSA (Ed25519).`);
  const [, fam, bits] = m;
  const hash = HASH[bits];
  if (fam === 'HS') {
    const raw = secretBase64 ? b64urlToBytes(key.trim().replace(/=+$/, '')) : new TextEncoder().encode(key);
    const k = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash }, false, ['verify']);
    return crypto.subtle.verify('HMAC', k, sig, data);
  }
  const algo = fam === 'RS' ? { name: 'RSASSA-PKCS1-v1_5', hash } : fam === 'PS' ? { name: 'RSA-PSS', hash } : { name: 'ECDSA', namedCurve: { 256: 'P-256', 384: 'P-384', 512: 'P-521' }[bits] };
  let k;
  const kt = key.trim();
  if (kt.startsWith('{')) {
    let jwk;
    try { jwk = JSON.parse(kt); } catch { throw new Error('The JWK is not valid JSON.'); }
    if (jwk.keys) jwk = jwk.keys.find((x) => !header.kid || x.kid === header.kid) || jwk.keys[0];
    k = await crypto.subtle.importKey('jwk', jwk, algo, false, ['verify']);
  } else {
    k = await crypto.subtle.importKey('spki', pemToDer(kt), algo, false, ['verify']);
  }
  const vAlgo = fam === 'RS' ? 'RSASSA-PKCS1-v1_5' : fam === 'PS' ? { name: 'RSA-PSS', saltLength: +bits / 8 } : { name: 'ECDSA', hash };
  return crypto.subtle.verify(vAlgo, k, sig, data);
}

/** EdDSA with Ed25519 (RFC 8037): public key as PEM (SPKI) or JWK {kty:'OKP', crv:'Ed25519', x}. */
async function verifyEd25519(kt, header, sig, data) {
  let k;
  try {
    if (kt.startsWith('{')) {
      let jwk;
      try { jwk = JSON.parse(kt); } catch { throw new Error('The JWK is not valid JSON.'); }
      if (jwk.keys) jwk = jwk.keys.find((x) => !header.kid || x.kid === header.kid) || jwk.keys[0];
      if (jwk.crv && jwk.crv !== 'Ed25519') throw new Error(`EdDSA key curve "${jwk.crv}" is not supported here (only Ed25519).`);
      k = await crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['verify']);
    } else {
      k = await crypto.subtle.importKey('spki', pemToDer(kt), { name: 'Ed25519' }, false, ['verify']);
    }
  } catch (e) {
    if (e && e.name === 'NotSupportedError') throw new Error('This browser cannot verify Ed25519 signatures. Try a current version of Chrome, Edge, Firefox or Safari.');
    throw e;
  }
  return crypto.subtle.verify({ name: 'Ed25519' }, k, sig, data);
}

function rel(ms) {
  const diff = ms - Date.now();
  const abs = Math.abs(diff);
  const units = [['year', 31536e6], ['month', 2592e6], ['day', 864e5], ['hour', 36e5], ['minute', 6e4], ['second', 1e3]];
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  for (const [u, n] of units) if (abs >= n || u === 'second') return rtf.format(Math.round(diff / n), u);
  return '';
}

const CLAIMS = { iss: 'Issuer', sub: 'Subject', aud: 'Audience', exp: 'Expires', nbf: 'Not before', iat: 'Issued at', jti: 'JWT ID', name: 'Name', email: 'Email', scope: 'Scope', azp: 'Authorized party', nonce: 'Nonce' };

export async function mount(root) {
  const st = { secretB64: false };
  const tokTa = textarea({ class: 'textarea dv-ta-sm', placeholder: 'Paste a JWT (eyJhbGciOi...)', 'aria-label': 'JWT', style: { minHeight: '130px' } });
  const keyTa = textarea({ class: 'textarea', style: { minHeight: '90px' }, placeholder: 'Secret (HS256/384/512), or a PEM public key / JWK (RS, PS, ES)', 'aria-label': 'Secret or public key' });
  const out = h('div', { class: 'stack' });
  const verifyOut = h('div', {});
  const rawView = h('div', { class: 'dv-jwt-raw', hidden: true });

  function render() {
    const t = tokTa.value.trim();
    if (!t) { out.replaceChildren(); rawView.hidden = true; verifyOut.replaceChildren(); return; }
    let d;
    try { d = decodeJWT(t); } catch (e) {
      out.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`)); rawView.hidden = true; verifyOut.replaceChildren(); return;
    }
    rawView.hidden = false;
    rawView.replaceChildren(h('span', { class: 'h' }, d.raw[0]), '.', h('span', { class: 'p' }, d.raw[1]), '.', h('span', { class: 's' }, d.raw[2]));
    const now = Date.now() / 1000;
    const p = d.payload;
    const badges = [];
    if (typeof p.exp === 'number') badges.push(p.exp < now ? h('span', { class: 'dv-badge bad' }, `Expired ${rel(p.exp * 1000)}`) : h('span', { class: 'dv-badge ok' }, `Valid · expires ${rel(p.exp * 1000)}`));
    else badges.push(h('span', { class: 'dv-badge warn' }, 'No expiry (exp)'));
    if (typeof p.nbf === 'number' && p.nbf > now) badges.push(h('span', { class: 'dv-badge warn' }, `Not valid until ${rel(p.nbf * 1000)}`));
    badges.push(h('span', { class: 'dv-badge info' }, `alg: ${d.header.alg ?? '?'}`));
    if (d.header.alg === 'none') badges.push(h('span', { class: 'dv-badge bad' }, 'Unsigned token'));

    const claimRows = Object.entries(p).filter(([k]) => CLAIMS[k]).map(([k, v]) => {
      const isTime = ['exp', 'nbf', 'iat', 'auth_time'].includes(k) && typeof v === 'number';
      return h('tr', {}, h('th', {}, `${CLAIMS[k]} (${k})`), h('td', { class: 'dv-mono' },
        isTime ? `${new Date(v * 1000).toLocaleString()} · ${new Date(v * 1000).toISOString()} (${rel(v * 1000)})` : typeof v === 'object' ? JSON.stringify(v) : String(v)));
    });
    const hdr = JSON.stringify(d.header, null, 2);
    const pay = JSON.stringify(d.payload, null, 2);
    out.replaceChildren(...kids(
      h('div', { class: 'dv-opts' }, ...badges),
      h('div', { class: 'dv-split' },
        h('div', { class: 'dv-col' }, head('Header', copyButton(hdr)), h('div', { class: 'dv-out' }, hdr)),
        h('div', { class: 'dv-col' }, head('Payload', copyButton(pay)), h('div', { class: 'dv-out' }, pay))),
      claimRows.length ? h('table', { class: 'dv-table' }, h('tbody', {}, claimRows)) : null));
    verify();
  }

  let vseq = 0;
  async function verify() {
    const my = ++vseq;
    const key = keyTa.value;
    if (!key.trim() || !tokTa.value.trim()) { verifyOut.replaceChildren(h('div', { class: 'dv-muted' }, 'Enter the secret or public key to check the signature.')); return; }
    try {
      const ok = await verifyJWT(tokTa.value, key, { secretBase64: st.secretB64 });
      if (my !== vseq) return;
      verifyOut.replaceChildren(ok ? h('span', { class: 'dv-badge ok' }, '✓ Signature verified') : h('span', { class: 'dv-badge bad' }, '✗ Invalid signature'));
    } catch (e) {
      if (my !== vseq) return;
      verifyOut.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}`));
    }
  }

  tokTa.addEventListener('input', debounce(render, 150));
  keyTa.addEventListener('input', debounce(verify, 250));

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'note' }, 'Decoding and verification happen entirely in your browser. The token and keys are never sent anywhere.'),
    h('div', { class: 'dv-card' }, head('Encoded token'), tokTa, rawView),
    out,
    h('div', { class: 'dv-card' }, head('Verify signature'), keyTa,
      checkbox('Secret is base64-encoded', st.secretB64, (v) => { st.secretB64 = v; verify(); }), verifyOut)));
  render();
}
