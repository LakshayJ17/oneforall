// Key pair generation and export (PKCS#8 / SPKI PEM, JWK, OpenSSH) shared by the key and CSR tools.
// Generation is WebCrypto; Ed25519 falls back to @noble/curves where the browser lacks it.
import { enc, concat, unb64, b64, pem, randomBytes, needSubtle } from './_security-core.js';

export const KEY_TYPES = [
  ['rsa-2048', 'RSA 2048'], ['rsa-3072', 'RSA 3072'], ['rsa-4096', 'RSA 4096'],
  ['ec-P-256', 'ECDSA P-256'], ['ec-P-384', 'ECDSA P-384'], ['ed25519', 'Ed25519'],
];

const ED_PKCS8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
const ED_SPKI = new Uint8Array([0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00]);

const u = (s) => unb64(s); // base64url → bytes (unb64 accepts both alphabets)

/**
 * Generate a key pair.
 * Returns { type, pkcs8:Uint8Array, spki:Uint8Array, jwkPrivate, jwkPublic, privateKey?, publicKey? (CryptoKey, signing usage) }
 */
export async function generateKeyPair(type) {
  const subtle = needSubtle();
  if (type === 'ed25519') {
    try {
      const kp = await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      return await exportPair(type, kp);
    } catch {
      const { ed25519 } = await import('@noble/curves/ed25519.js');
      const seed = randomBytes(32);
      const pub = ed25519.getPublicKey(seed);
      const x = b64(pub).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const d = b64(seed).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return { type, pkcs8: concat(ED_PKCS8, seed), spki: concat(ED_SPKI, pub), jwkPublic: { kty: 'OKP', crv: 'Ed25519', x }, jwkPrivate: { kty: 'OKP', crv: 'Ed25519', x, d } };
    }
  }
  let alg;
  if (type.startsWith('rsa-')) alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: +type.slice(4), publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  else alg = { name: 'ECDSA', namedCurve: type.slice(3) };
  const kp = await subtle.generateKey(alg, true, ['sign', 'verify']);
  return exportPair(type, kp);
}

async function exportPair(type, kp) {
  const subtle = needSubtle();
  const [pkcs8, spki, jwkPrivate, jwkPublic] = await Promise.all([
    subtle.exportKey('pkcs8', kp.privateKey), subtle.exportKey('spki', kp.publicKey), subtle.exportKey('jwk', kp.privateKey), subtle.exportKey('jwk', kp.publicKey)]);
  const clean = (j) => { const o = { ...j }; delete o.key_ops; delete o.ext; delete o.alg; return o; };
  return { type, pkcs8: new Uint8Array(pkcs8), spki: new Uint8Array(spki), jwkPrivate: clean(jwkPrivate), jwkPublic: clean(jwkPublic), privateKey: kp.privateKey, publicKey: kp.publicKey };
}

export const privatePem = (pair) => pem('PRIVATE KEY', pair.pkcs8);
export const publicPem = (pair) => pem('PUBLIC KEY', pair.spki);

/** Passphrase-protected PKCS#8 ("ENCRYPTED PRIVATE KEY"): PBES2, PBKDF2-HMAC-SHA256, AES-256-CBC (via node-forge). */
export async function encryptedPrivatePem(pair, passphrase) {
  const forge = (await import('node-forge')).default;
  const der = forge.util.createBuffer(String.fromCharCode.apply(null, pair.pkcs8));
  const info = forge.asn1.fromDer(der);
  const encInfo = forge.pki.encryptPrivateKeyInfo(info, forge.util.encodeUtf8(passphrase.normalize('NFC')), { algorithm: 'aes256', count: 600000, saltSize: 16, prfAlgorithm: 'sha256' });
  return forge.pki.encryptedPrivateKeyToPem(encInfo).replace(/\r\n/g, '\n');
}

/* ------------------------------ OpenSSH formats ------------------------------ */

const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
const sshStr = (b) => { const d = typeof b === 'string' ? enc.encode(b) : b; return concat(u32(d.length), d); };
function mpint(bytes) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let b = bytes.subarray(i);
  if (b[0] & 0x80) b = concat(new Uint8Array([0]), b);
  return sshStr(b);
}
const SSH_CURVE = { 'P-256': 'nistp256', 'P-384': 'nistp384', 'P-521': 'nistp521' };

function sshParts(pair) {
  const j = pair.jwkPrivate;
  if (j.kty === 'RSA') return { name: 'ssh-rsa', pub: concat(sshStr('ssh-rsa'), mpint(u(j.e)), mpint(u(j.n))),
    priv: (comment) => concat(sshStr('ssh-rsa'), mpint(u(j.n)), mpint(u(j.e)), mpint(u(j.d)), mpint(u(j.qi)), mpint(u(j.p)), mpint(u(j.q)), sshStr(comment)) };
  if (j.kty === 'EC') {
    const curve = SSH_CURVE[j.crv];
    const name = `ecdsa-sha2-${curve}`;
    const q = concat(new Uint8Array([4]), u(j.x), u(j.y));
    return { name, pub: concat(sshStr(name), sshStr(curve), sshStr(q)), priv: (comment) => concat(sshStr(name), sshStr(curve), sshStr(q), mpint(u(j.d)), sshStr(comment)) };
  }
  const pub = u(j.x);
  return { name: 'ssh-ed25519', pub: concat(sshStr('ssh-ed25519'), sshStr(pub)),
    priv: (comment) => concat(sshStr('ssh-ed25519'), sshStr(pub), sshStr(concat(u(j.d), pub)), sshStr(comment)) };
}

/** "ssh-ed25519 AAAA... comment" */
export function sshPublicKey(pair, comment = '') {
  const p = sshParts(pair);
  return `${p.name} ${b64(p.pub)}${comment ? ` ${comment.replace(/\s+/g, '-')}` : ''}`;
}

/** Unencrypted OpenSSH private key (openssh-key-v1). */
export function sshPrivateKey(pair, comment = '') {
  const p = sshParts(pair);
  const check = randomBytes(4);
  let inner = concat(check, check, p.priv(comment));
  const pad = (8 - (inner.length % 8)) % 8;
  inner = concat(inner, Uint8Array.from({ length: pad }, (_, i) => i + 1));
  const blob = concat(enc.encode('openssh-key-v1\0'), sshStr('none'), sshStr('none'), sshStr(''), u32(1), sshStr(p.pub), sshStr(inner));
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64(blob).match(/.{1,70}/g).join('\n')}\n-----END OPENSSH PRIVATE KEY-----\n`;
}

/** SHA256:... fingerprint as shown by ssh-keygen -l */
export async function sshFingerprint(pair) {
  const d = new Uint8Array(await needSubtle().digest('SHA-256', sshParts(pair).pub));
  return `SHA256:${b64(d).replace(/=+$/, '')}`;
}
