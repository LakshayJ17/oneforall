// JWT signing with WebCrypto (HS, RS, PS, ES 256/384/512, EdDSA with Ed25519, and "none").
// DOM-free so it can be unit tested in Node (globalThis.crypto.subtle).

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export const ALGS = ['HS256', 'HS384', 'HS512', 'RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512', 'EdDSA', 'none'];
const HASH = { 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };
const CURVE = { 256: 'P-256', 384: 'P-384', 512: 'P-521' };

export const family = (alg) => (alg === 'EdDSA' ? 'Ed' : alg === 'none' ? 'none' : alg.slice(0, 2));
const bitsOf = (alg) => alg.slice(2);

export function b64url(data) {
  const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64ToBytes(s) {
  const t = String(s).trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(t) || t.length % 4 === 1) throw new Error('The secret is not valid base64 or base64url.');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---- tiny DER helpers (to wrap PKCS#1 RSA keys as PKCS#8) ----
function derLen(n) {
  if (n < 0x80) return [n];
  const b = []; while (n > 0) { b.unshift(n & 0xff); n >>>= 8; }
  return [0x80 | b.length, ...b];
}
const der = (tag, bytes) => Uint8Array.from([tag, ...derLen(bytes.length), ...bytes]);
const RSA_ALG_ID = Uint8Array.from([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
function pkcs1ToPkcs8(pkcs1) {
  return der(0x30, [...Uint8Array.from([0x02, 0x01, 0x00]), ...RSA_ALG_ID, ...der(0x04, pkcs1)]);
}

function pemBody(pem) {
  const m = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]+?)-----END \1-----/.exec(pem);
  if (!m) return null;
  return { label: m[1], der: Uint8Array.from(atob(m[2].replace(/[^A-Za-z0-9+/=]/g, '')), (c) => c.charCodeAt(0)) };
}

function importParams(alg) {
  const f = family(alg); const bits = bitsOf(alg);
  if (f === 'RS') return { name: 'RSASSA-PKCS1-v1_5', hash: HASH[bits] };
  if (f === 'PS') return { name: 'RSA-PSS', hash: HASH[bits] };
  if (f === 'ES') return { name: 'ECDSA', namedCurve: CURVE[bits] };
  if (f === 'Ed') return { name: 'Ed25519' };
  throw new Error(`Unsupported algorithm ${alg}`);
}

const friendly = (e, alg) => {
  const f = family(alg);
  if (e && e.name === 'NotSupportedError' && f === 'Ed') return new Error('This browser does not support Ed25519 in WebCrypto, so EdDSA tokens cannot be signed here. Try a current version of Chrome, Edge, Firefox or Safari.');
  if (e && (e.name === 'DataError' || e.name === 'NotSupportedError')) {
    const what = f === 'ES' ? `an EC private key on curve ${CURVE[bitsOf(alg)]}` : f === 'Ed' ? 'an Ed25519 private key' : 'an RSA private key';
    return new Error(`The key could not be used for ${alg}. It must be ${what} (PEM PKCS#8 or JWK).`);
  }
  return e instanceof Error ? e : new Error(String(e));
};

/** Import a private key from PEM (PKCS#8, or PKCS#1 for RSA) or JWK text. */
export async function importPrivateKey(text, alg) {
  const t = String(text || '').trim();
  if (!t) throw new Error('Paste a private key (PEM or JWK), or click Generate key pair.');
  const params = importParams(alg);
  try {
    if (t.startsWith('{')) {
      let jwk;
      try { jwk = JSON.parse(t); } catch { throw new Error('The JWK is not valid JSON.'); }
      if (Array.isArray(jwk.keys)) jwk = jwk.keys.find((k) => k.d) || jwk.keys[0];
      if (!jwk || !jwk.d) throw new Error('This JWK has no private part ("d"). Paste the private JWK.');
      const clean = { ...jwk }; delete clean.alg; delete clean.use; delete clean.key_ops; delete clean.ext;
      return await subtle().importKey('jwk', clean, params, false, ['sign']);
    }
    const p = pemBody(t);
    if (!p) throw new Error('Paste a PEM private key (-----BEGIN PRIVATE KEY-----) or a JWK.');
    if (p.label === 'ENCRYPTED PRIVATE KEY') throw new Error('This private key is encrypted with a password. Decrypt it first: openssl pkcs8 -in key.pem -nocrypt -out plain.pem');
    if (/PUBLIC KEY|CERTIFICATE/.test(p.label)) throw new Error('That is a public key or certificate. Signing needs the private key.');
    if (p.label === 'EC PRIVATE KEY') throw new Error('SEC1 "EC PRIVATE KEY" format is not supported; convert it to PKCS#8: openssl pkcs8 -topk8 -nocrypt -in key.pem -out pkcs8.pem');
    let bytes = p.der;
    if (p.label === 'RSA PRIVATE KEY') {
      if (!['RS', 'PS'].includes(family(alg))) throw new Error(`${alg} needs ${family(alg) === 'ES' ? 'an EC' : 'an Ed25519'} key, not an RSA key.`);
      bytes = pkcs1ToPkcs8(bytes);
    } else if (p.label !== 'PRIVATE KEY') throw new Error(`Unsupported PEM type "${p.label}". Use PKCS#8 (BEGIN PRIVATE KEY).`);
    return await subtle().importKey('pkcs8', bytes, params, false, ['sign']);
  } catch (e) { throw friendly(e, alg); }
}

/** Sign raw signing input ("header.payload") and return the base64url signature. */
export async function signInput(signingInput, alg, { secret = '', secretBase64 = false, privateKey = '' } = {}) {
  const data = enc.encode(signingInput);
  const f = family(alg);
  if (f === 'none') return '';
  if (f === 'HS') {
    const raw = secretBase64 ? b64ToBytes(secret) : enc.encode(secret);
    if (!raw.length) throw new Error('Enter a secret.');
    const k = await subtle().importKey('raw', raw, { name: 'HMAC', hash: HASH[bitsOf(alg)] }, false, ['sign']);
    return b64url(await subtle().sign('HMAC', k, data));
  }
  const key = typeof privateKey === 'string' ? await importPrivateKey(privateKey, alg) : privateKey;
  const bits = bitsOf(alg);
  const params = f === 'RS' ? { name: 'RSASSA-PKCS1-v1_5' } : f === 'PS' ? { name: 'RSA-PSS', saltLength: +bits / 8 } : f === 'ES' ? { name: 'ECDSA', hash: HASH[bits] } : { name: 'Ed25519' };
  try {
    return b64url(await subtle().sign(params, key, data)); // ECDSA output from WebCrypto is already r||s as JWS needs
  } catch (e) { throw friendly(e, alg); }
}

/** Build and sign a JWT. header and payload are objects; header.alg is set to alg. */
export async function signJWT(header, payload, alg, keyOpts = {}) {
  const h = { ...header, alg };
  const signingInput = `${b64url(JSON.stringify(h))}.${b64url(JSON.stringify(payload))}`;
  const sig = await signInput(signingInput, alg, keyOpts);
  return `${signingInput}.${sig}`;
}

function b64std(buf) {
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const pem = (label, buf) => `-----BEGIN ${label}-----\n${b64std(buf).match(/.{1,64}/g).join('\n')}\n-----END ${label}-----\n`;

/** Generate a key pair for alg and return PEM texts plus public JWK (for verification elsewhere). */
export async function generateKeyPair(alg, { modulusLength = 2048 } = {}) {
  const f = family(alg); const bits = bitsOf(alg);
  let params;
  if (f === 'RS' || f === 'PS') params = { name: f === 'RS' ? 'RSASSA-PKCS1-v1_5' : 'RSA-PSS', modulusLength, publicExponent: new Uint8Array([1, 0, 1]), hash: HASH[bits] };
  else if (f === 'ES') params = { name: 'ECDSA', namedCurve: CURVE[bits] };
  else if (f === 'Ed') params = { name: 'Ed25519' };
  else throw new Error('Key pairs are only needed for RS, PS, ES and EdDSA.');
  let kp;
  try { kp = await subtle().generateKey(params, true, ['sign', 'verify']); } catch (e) { throw friendly(e, alg); }
  const [pk8, spki, jwk] = await Promise.all([subtle().exportKey('pkcs8', kp.privateKey), subtle().exportKey('spki', kp.publicKey), subtle().exportKey('jwk', kp.publicKey)]);
  delete jwk.key_ops; delete jwk.ext;
  return { privatePem: pem('PRIVATE KEY', pk8), publicPem: pem('PUBLIC KEY', spki), publicJwk: { ...jwk, alg, use: 'sig' } };
}

/** True when this runtime can sign with Ed25519. */
export async function ed25519Supported() {
  try { await subtle().generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']); return true; } catch { return false; }
}

/** Random base64url string of n bytes (for secrets and jti). */
export function randomB64url(n = 32) { return b64url(globalThis.crypto.getRandomValues(new Uint8Array(n))); }

/** "15m", "2h", "7d", "1w", "30s" or plain seconds to seconds. */
export function parseDuration(s) {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?|d|days?|w|weeks?|y|years?)?\s*$/i.exec(String(s));
  if (!m) return NaN;
  const n = +m[1]; const u = (m[2] || 's').toLowerCase()[0];
  return Math.round(n * { s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 }[u]);
}

/** Minimum recommended HMAC secret length in bytes (RFC 7518 3.2: at least the hash size). */
export const minSecretBytes = (alg) => +bitsOf(alg) / 8;
