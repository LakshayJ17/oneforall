// X.509 certificate / CSR decoding and creation on top of pkijs + asn1js.
import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';
import { hex, parsePem, unb64 } from './_security-core.js';

const DN = { '2.5.4.3': 'CN', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.5': 'serialNumber', '2.5.4.4': 'SN', '2.5.4.42': 'GN',
  '2.5.4.9': 'street', '2.5.4.17': 'postalCode', '2.5.4.12': 'title', '2.5.4.15': 'businessCategory', '2.5.4.97': 'organizationIdentifier', '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC', '0.9.2342.19200300.100.1.1': 'UID',
  '1.3.6.1.4.1.311.60.2.1.3': 'jurisdictionC', '1.3.6.1.4.1.311.60.2.1.2': 'jurisdictionST', '1.3.6.1.4.1.311.60.2.1.1': 'jurisdictionL' };
const SIG = { '1.2.840.113549.1.1.5': 'SHA-1 with RSA', '1.2.840.113549.1.1.11': 'SHA-256 with RSA', '1.2.840.113549.1.1.12': 'SHA-384 with RSA', '1.2.840.113549.1.1.13': 'SHA-512 with RSA',
  '1.2.840.113549.1.1.10': 'RSASSA-PSS', '1.2.840.113549.1.1.4': 'MD5 with RSA', '1.2.840.10045.4.1': 'ECDSA with SHA-1', '1.2.840.10045.4.3.2': 'ECDSA with SHA-256', '1.2.840.10045.4.3.3': 'ECDSA with SHA-384',
  '1.2.840.10045.4.3.4': 'ECDSA with SHA-512', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448' };
const WEAK_SIG = new Set(['1.2.840.113549.1.1.5', '1.2.840.113549.1.1.4', '1.2.840.10045.4.1']);
const KEYALG = { '1.2.840.113549.1.1.1': 'RSA', '1.2.840.10045.2.1': 'EC', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448', '1.3.101.110': 'X25519', '1.2.840.10040.4.1': 'DSA', '1.2.840.113549.1.1.10': 'RSA-PSS' };
const CURVE = { '1.2.840.10045.3.1.7': ['P-256', 256], '1.3.132.0.34': ['P-384', 384], '1.3.132.0.35': ['P-521', 521], '1.3.132.0.10': ['secp256k1', 256] };
const EXT = { '2.5.29.14': 'Subject Key Identifier', '2.5.29.15': 'Key Usage', '2.5.29.17': 'Subject Alternative Name', '2.5.29.18': 'Issuer Alternative Name', '2.5.29.19': 'Basic Constraints',
  '2.5.29.31': 'CRL Distribution Points', '2.5.29.32': 'Certificate Policies', '2.5.29.35': 'Authority Key Identifier', '2.5.29.37': 'Extended Key Usage', '2.5.29.30': 'Name Constraints',
  '1.3.6.1.5.5.7.1.1': 'Authority Information Access', '1.3.6.1.4.1.11129.2.4.2': 'Certificate Transparency SCTs', '1.3.6.1.5.5.7.1.24': 'TLS Feature (OCSP Must-Staple)', '2.5.29.36': 'Policy Constraints', '2.5.29.54': 'Inhibit Any Policy' };
const EKU = { '1.3.6.1.5.5.7.3.1': 'TLS server authentication', '1.3.6.1.5.5.7.3.2': 'TLS client authentication', '1.3.6.1.5.5.7.3.3': 'Code signing', '1.3.6.1.5.5.7.3.4': 'Email protection (S/MIME)',
  '1.3.6.1.5.5.7.3.8': 'Time stamping', '1.3.6.1.5.5.7.3.9': 'OCSP signing', '2.5.29.37.0': 'Any purpose', '1.3.6.1.4.1.311.10.3.12': 'Document signing', '1.2.840.113583.1.1.5': 'Adobe PDF signing' };
const KU = ['Digital Signature', 'Non Repudiation', 'Key Encipherment', 'Data Encipherment', 'Key Agreement', 'Certificate Sign', 'CRL Sign', 'Encipher Only', 'Decipher Only'];

const colon = (bytes) => hex(bytes).toUpperCase().match(/.{2}/g)?.join(':') || '';

function dn(name) {
  // RFC 4514 order (most specific first) is what openssl -nameopt RFC2253 prints; we show the natural order instead.
  return name.typesAndValues.map((tv) => `${DN[tv.type] || tv.type}=${String(tv.value.valueBlock.value).replace(/([,+"\\<>;])/g, '\\$1')}`).join(', ');
}
function dnParts(name) { return name.typesAndValues.map((tv) => [DN[tv.type] || tv.type, String(tv.value.valueBlock.value)]); }

function ip(bytes) {
  const b = new Uint8Array(bytes);
  if (b.length === 4) return b.join('.');
  if (b.length === 16) { const g = []; for (let i = 0; i < 16; i += 2) g.push(((b[i] << 8) | b[i + 1]).toString(16)); return g.join(':').replace(/(^|:)0(:0)+(:|$)/, '::'); }
  return hex(b);
}
function generalName(n) {
  switch (n.type) {
    case 1: return `email:${n.value}`;
    case 2: return `DNS:${n.value}`;
    case 6: return `URI:${n.value}`;
    case 7: return `IP:${ip(n.value.valueBlock.valueHexView)}`;
    case 4: return `DirName:${dn(n.value)}`;
    default: return `type${n.type}`;
  }
}

function publicKeyInfo(spki) {
  const oid = spki.algorithm.algorithmId;
  const alg = KEYALG[oid] || oid;
  const raw = new Uint8Array(spki.subjectPublicKey.valueBlock.valueHexView);
  const info = { algorithm: alg, oid };
  if (alg === 'RSA' || alg === 'RSA-PSS') {
    const seq = asn1js.fromBER(raw.slice().buffer).result;
    const mod = new Uint8Array(seq.valueBlock.value[0].valueBlock.valueHexView);
    const expB = new Uint8Array(seq.valueBlock.value[1].valueBlock.valueHexView);
    let m = mod; while (m.length > 1 && m[0] === 0) m = m.subarray(1);
    info.bits = m.length * 8 - (Math.clz32(m[0]) - 24);
    info.exponent = expB.reduce((a, b) => a * 256 + b, 0);
    info.modulus = colon(m);
    info.summary = `RSA ${info.bits} bits (e = ${info.exponent})`;
    if (info.bits < 2048) info.weak = `RSA ${info.bits}-bit keys are too short to be safe.`;
  } else if (alg === 'EC') {
    const curveOid = spki.algorithm.algorithmParams?.valueBlock?.toString?.() || '';
    const c = CURVE[curveOid];
    info.curve = c ? c[0] : curveOid; info.bits = c ? c[1] : raw.length * 4;
    info.point = colon(raw);
    info.summary = `ECDSA ${info.curve} (${info.bits} bits)`;
  } else {
    info.bits = raw.length * 8; info.point = colon(raw);
    info.summary = `${alg} (${info.bits} bits)`;
  }
  return info;
}

function extensions(list) {
  const out = { san: [], keyUsage: [], eku: [], all: [] };
  for (const e of list || []) {
    const name = EXT[e.extnID] || e.extnID;
    let value = '';
    const p = e.parsedValue;
    try {
      if (e.extnID === '2.5.29.17' || e.extnID === '2.5.29.18') { const names = p.altNames.map(generalName); if (e.extnID === '2.5.29.17') out.san = names; value = names.join(', '); }
      else if (e.extnID === '2.5.29.15') {
        const bits = new Uint8Array(p.valueBlock.valueHexView); const unused = p.valueBlock.unusedBits;
        const total = bits.length * 8 - unused;
        for (let i = 0; i < Math.min(total, 9); i++) if (bits[i >> 3] & (0x80 >> (i & 7))) out.keyUsage.push(KU[i]);
        value = out.keyUsage.join(', ');
      } else if (e.extnID === '2.5.29.37') { out.eku = p.keyPurposes.map((o) => EKU[o] || o); value = out.eku.join(', '); }
      else if (e.extnID === '2.5.29.19') { out.ca = !!p.cA; out.pathLen = p.pathLenConstraint; value = `CA: ${p.cA ? 'yes' : 'no'}${p.pathLenConstraint != null ? `, path length ${typeof p.pathLenConstraint === 'number' ? p.pathLenConstraint : p.pathLenConstraint.valueBlock.valueDec}` : ''}`; }
      else if (e.extnID === '2.5.29.14') { out.ski = colon(p.valueBlock.valueHexView); value = out.ski; }
      else if (e.extnID === '2.5.29.35') { out.aki = p.keyIdentifier ? colon(p.keyIdentifier.valueBlock.valueHexView) : ''; value = out.aki; }
      else if (e.extnID === '1.3.6.1.5.5.7.1.1') {
        value = p.accessDescriptions.map((d) => `${d.accessMethod === '1.3.6.1.5.5.7.48.1' ? 'OCSP' : d.accessMethod === '1.3.6.1.5.5.7.48.2' ? 'CA Issuers' : d.accessMethod}: ${d.accessLocation.value}`).join(', ');
      } else if (e.extnID === '2.5.29.31') {
        value = p.distributionPoints.map((d) => (d.distributionPoint || []).map?.((n) => n.value).join(', ') || '').filter(Boolean).join(', ');
      } else if (e.extnID === '2.5.29.32') value = p.certificatePolicies.map((c) => c.policyIdentifier).join(', ');
      else if (e.extnID === '1.3.6.1.4.1.11129.2.4.2') value = `${p?.timestamps?.length ?? ''} signed certificate timestamps`.trim();
    } catch { /* fall through to raw */ }
    if (!value) value = `${e.extnValue.valueBlock.valueHexView.byteLength} bytes`;
    out.all.push({ oid: e.extnID, name, critical: !!e.critical, value });
  }
  return out;
}

async function digest(alg, der) {
  if (globalThis.crypto?.subtle) return colon(new Uint8Array(await crypto.subtle.digest(alg, der)));
  const { sha256 } = await import('@noble/hashes/sha2.js'); const { sha1 } = await import('@noble/hashes/legacy.js');
  return colon((alg === 'SHA-1' ? sha1 : sha256)(der));
}

export async function decodeCertificate(der, now = new Date()) {
  const cert = pkijs.Certificate.fromBER(der.slice().buffer);
  const ext = extensions(cert.extensions);
  const notBefore = cert.notBefore.value; const notAfter = cert.notAfter.value;
  const daysLeft = Math.floor((notAfter - now) / 86400000);
  const subject = dn(cert.subject); const issuer = dn(cert.issuer);
  const selfIssued = cert.subject.isEqual ? cert.subject.isEqual(cert.issuer) : subject === issuer;
  let selfSigned = false;
  if (selfIssued) {
    try {
      if (cert.signatureAlgorithm.algorithmId === '1.3.101.112') {
        const { ed25519 } = await import('@noble/curves/ed25519.js');
        selfSigned = ed25519.verify(new Uint8Array(cert.signatureValue.valueBlock.valueHexView), new Uint8Array(cert.tbsView), new Uint8Array(cert.subjectPublicKeyInfo.subjectPublicKey.valueBlock.valueHexView));
      } else selfSigned = await cert.verify();
    } catch { selfSigned = false; }
  }
  const sigOid = cert.signatureAlgorithm.algorithmId;
  const key = publicKeyInfo(cert.subjectPublicKeyInfo);
  const warnings = [];
  const daysAgo = Math.floor((now - notAfter) / 86400000);
  if (now > notAfter) warnings.push(daysAgo < 1 ? 'Expired less than a day ago.' : `Expired ${daysAgo} day${daysAgo === 1 ? '' : 's'} ago.`);
  else if (now < notBefore) warnings.push('Not valid yet: the start date is in the future.');
  else if (daysLeft <= 30) warnings.push(`Expires soon: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left.`);
  if (WEAK_SIG.has(sigOid)) warnings.push(`Signed with ${SIG[sigOid]}, which is no longer considered secure.`);
  if (key.weak) warnings.push(key.weak);
  return {
    kind: 'certificate', version: cert.version + 1, serial: colon(cert.serialNumber.valueBlock.valueHexView),
    subject, issuer, subjectParts: dnParts(cert.subject), issuerParts: dnParts(cert.issuer), notBefore, notAfter, daysLeft,
    status: now > notAfter ? 'expired' : now < notBefore ? 'notyet' : daysLeft <= 30 ? 'soon' : 'valid',
    signatureAlgorithm: SIG[sigOid] || sigOid, key, ...ext, selfSigned, selfIssued, warnings,
    sha1: await digest('SHA-1', der), sha256: await digest('SHA-256', der), size: der.length,
  };
}

export async function decodeCsr(der) {
  const csr = pkijs.CertificationRequest.fromBER(der.slice().buffer);
  let extList = [];
  for (const a of csr.attributes || []) {
    if (a.type === '1.2.840.113549.1.9.14') extList = pkijs.Extensions.fromBER(a.values[0].toBER(false)).extensions;
  }
  const ext = extensions(extList);
  let signatureValid = null;
  try { signatureValid = await csr.verify(); } catch { signatureValid = null; }
  const sigOid = csr.signatureAlgorithm.algorithmId;
  const key = publicKeyInfo(csr.subjectPublicKeyInfo);
  const warnings = [];
  if (signatureValid === false) warnings.push('The request\'s own signature does not verify: it was changed or is corrupt.');
  if (key.weak) warnings.push(key.weak);
  return { kind: 'csr', subject: dn(csr.subject), subjectParts: dnParts(csr.subject), signatureAlgorithm: SIG[sigOid] || sigOid, key, ...ext, signatureValid, warnings,
    sha256: await digest('SHA-256', der), size: der.length };
}

/** Decode everything found in pasted text or a file: PEM blocks (certs, CSRs) or a single DER blob. */
export async function decodeAny(input) {
  let blocks = [];
  if (typeof input === 'string') {
    blocks = parsePem(input);
    if (!blocks.length) {
      const t = input.trim();
      if (/^[A-Za-z0-9+/=\s]+$/.test(t) && t.length > 100) blocks = [{ label: '', der: unb64(t) }];
      else throw new Error('No certificate found. Paste a PEM block that starts with -----BEGIN CERTIFICATE----- or -----BEGIN CERTIFICATE REQUEST-----.');
    }
  } else {
    const bytes = input;
    const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
    if (head.includes('-----BEGIN')) return decodeAny(new TextDecoder().decode(bytes));
    blocks = [{ label: '', der: bytes }];
  }
  const out = [];
  for (const b of blocks) {
    if (/PRIVATE KEY/.test(b.label)) { out.push({ kind: 'error', message: 'This block is a private key, not a certificate. It was not decoded; never share private keys.' }); continue; }
    if (/^(PUBLIC KEY|PKCS7|CMS|X509 CRL)$/.test(b.label)) { out.push({ kind: 'error', message: `"${b.label}" blocks are not certificates or CSRs.` }); continue; }
    try {
      if (/REQUEST/.test(b.label)) out.push(await decodeCsr(b.der));
      else if (b.label) out.push(await decodeCertificate(b.der));
      else { try { out.push(await decodeCertificate(b.der)); } catch { out.push(await decodeCsr(b.der)); } }
    } catch (e) { out.push({ kind: 'error', message: `Could not decode ${b.label ? `the ${b.label} block` : 'this data'}: it is not a valid X.509 structure.` }); }
  }
  return out;
}

/* ------------------------------ Creation ------------------------------ */

const DN_OID = { CN: '2.5.4.3', O: '2.5.4.10', OU: '2.5.4.11', L: '2.5.4.7', ST: '2.5.4.8', C: '2.5.4.6', emailAddress: '1.2.840.113549.1.9.1' };

function buildName(target, subject) {
  for (const k of ['C', 'ST', 'L', 'O', 'OU', 'CN', 'emailAddress']) {
    const v = (subject[k] || '').trim();
    if (!v) continue;
    const value = k === 'C' ? new asn1js.PrintableString({ value: v.toUpperCase() }) : k === 'emailAddress' ? new asn1js.IA5String({ value: v }) : new asn1js.Utf8String({ value: v });
    target.typesAndValues.push(new pkijs.AttributeTypeAndValue({ type: DN_OID[k], value }));
  }
  // pkijs would put every attribute into ONE multi-valued RDN ("C=IN + O=... + CN=..."). Encode the usual form instead:
  // one single-attribute RDN (SET) per attribute.
  if (target.typesAndValues.length) {
    target.valueBeforeDecode = new asn1js.Sequence({ value: target.typesAndValues.map((tv) => new asn1js.Set({ value: [tv.toSchema()] })) }).toBER(false);
  }
}

function ipBytes(s) {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) { const p = s.split('.').map(Number); if (p.every((n) => n >= 0 && n <= 255)) return new Uint8Array(p); return null; }
  if (s.includes(':')) {
    const [a, b] = s.split('::');
    const head = a ? a.split(':') : []; const tail = b != null ? (b ? b.split(':') : []) : null;
    const groups = tail == null ? head : [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
    if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
    const out = new Uint8Array(16); groups.forEach((g, i) => { const n = parseInt(g, 16); out[i * 2] = n >> 8; out[i * 2 + 1] = n & 255; }); return out;
  }
  return null;
}

/** "example.com, *.example.com, 10.0.0.1, me@x.org" → GeneralNames */
export function parseSans(text) {
  const names = [];
  for (const raw of text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const s = raw.replace(/^(DNS|IP|email|URI):/i, '');
    const ipb = ipBytes(s);
    if (ipb) names.push(new pkijs.GeneralName({ type: 7, value: new asn1js.OctetString({ valueHex: ipb.buffer }) }));
    else if (/^[^@\s]+@[^@\s]+$/.test(s)) names.push(new pkijs.GeneralName({ type: 1, value: s }));
    else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) names.push(new pkijs.GeneralName({ type: 6, value: s }));
    else if (/^(\*\.)?([a-z0-9_]([a-z0-9_-]*[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]*[a-z0-9])?\.?$/i.test(s)) names.push(new pkijs.GeneralName({ type: 2, value: s.toLowerCase() }));
    else throw new Error(`"${raw}" is not a valid host name, IP address, email or URL.`);
  }
  return names;
}

const hashFor = (pair) => (pair.type === 'ec-P-384' ? 'SHA-384' : 'SHA-256');

function sanExtension(names) {
  return new pkijs.Extension({ extnID: '2.5.29.17', critical: false, extnValue: new pkijs.GeneralNames({ names }).toSchema().toBER(false) });
}

/** PKCS#10 CSR (DER). pair from generateKeyPair (RSA or ECDSA). */
export async function createCsr(pair, subject, sanText = '') {
  const csr = new pkijs.CertificationRequest();
  csr.version = 0;
  buildName(csr.subject, subject);
  if (!csr.subject.typesAndValues.length) throw new Error('Fill in at least the common name.');
  await csr.subjectPublicKeyInfo.importKey(pair.publicKey);
  const names = parseSans(sanText);
  if (names.length) {
    csr.attributes = [new pkijs.Attribute({ type: '1.2.840.113549.1.9.14', values: [new pkijs.Extensions({ extensions: [sanExtension(names)] }).toSchema()] })];
  }
  await csr.sign(pair.privateKey, hashFor(pair));
  return new Uint8Array(csr.toSchema().toBER(false));
}

/** Self-signed X.509 v3 certificate (DER). */
export async function createSelfSigned(pair, subject, sanText = '', { days = 365, ca = false, notBefore = new Date() } = {}) {
  const cert = new pkijs.Certificate();
  cert.version = 2;
  const serial = crypto.getRandomValues(new Uint8Array(16)); serial[0] &= 0x7f; if (serial[0] === 0) serial[0] = 1;
  cert.serialNumber = new asn1js.Integer({ valueHex: serial.buffer });
  buildName(cert.subject, subject); buildName(cert.issuer, subject);
  if (!cert.subject.typesAndValues.length) throw new Error('Fill in at least the common name.');
  const start = new Date(notBefore); start.setUTCMilliseconds(0);
  const end = new Date(start.getTime() + days * 86400000);
  cert.notBefore.value = start; cert.notAfter.value = end;
  await cert.subjectPublicKeyInfo.importKey(pair.publicKey);
  const ski = new Uint8Array(await crypto.subtle.digest('SHA-1', cert.subjectPublicKeyInfo.subjectPublicKey.valueBlock.valueHexView));
  const ku = new Uint8Array([ca ? 0x86 : 0xa0]); // digitalSignature + keyCertSign + cRLSign (CA) | digitalSignature + keyEncipherment
  const exts = [
    new pkijs.Extension({ extnID: '2.5.29.19', critical: true, extnValue: new pkijs.BasicConstraints({ cA: ca }).toSchema().toBER(false) }),
    new pkijs.Extension({ extnID: '2.5.29.15', critical: true, extnValue: new asn1js.BitString({ valueHex: ku.buffer, unusedBits: ca ? 1 : 5 }).toBER(false) }),
    new pkijs.Extension({ extnID: '2.5.29.14', critical: false, extnValue: new asn1js.OctetString({ valueHex: ski.buffer }).toBER(false) }),
  ];
  if (!ca) exts.push(new pkijs.Extension({ extnID: '2.5.29.37', critical: false, extnValue: new pkijs.ExtKeyUsage({ keyPurposes: ['1.3.6.1.5.5.7.3.1', '1.3.6.1.5.5.7.3.2'] }).toSchema().toBER(false) }));
  const names = parseSans(sanText);
  if (names.length) exts.push(sanExtension(names));
  cert.extensions = exts;
  await cert.sign(pair.privateKey, hashFor(pair));
  return new Uint8Array(cert.toSchema().toBER(false));
}
