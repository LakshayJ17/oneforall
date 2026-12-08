// Certificates and CMS (PKCS#7) signatures for PDF signing/verification.
// node-forge reads/writes PKCS#12 (.p12/.pfx) files; pkijs builds and verifies the CMS SignedData;
// WebCrypto does key generation, hashing and the actual RSA/ECDSA signing.
import * as asn1js from 'asn1js';
import * as pkijs from 'pkijs';

let forgeP = null;
const getForge = () => (forgeP ||= import('node-forge').then((m) => m.default || m));

const OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  signingCertV2: '1.2.840.113549.1.9.16.2.47',
  timeStampToken: '1.2.840.113549.1.9.16.2.14',
  sha256: '2.16.840.1.101.3.4.2.1',
  sha1: '1.3.14.3.2.26',
  email: '1.2.840.113549.1.9.1',
};
const NAME_OIDS = {
  '2.5.4.3': 'CN', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST',
  [OID.email]: 'E', '2.5.4.5': 'SERIALNUMBER', '2.5.4.4': 'SN', '2.5.4.42': 'GN', '2.5.4.12': 'T',
};
const HASH_BY_OID = {
  '1.3.14.3.2.26': 'SHA-1', '2.16.840.1.101.3.4.2.1': 'SHA-256', '2.16.840.1.101.3.4.2.2': 'SHA-384', '2.16.840.1.101.3.4.2.3': 'SHA-512',
};

const u8 = (buf) => (buf instanceof Uint8Array ? buf : new Uint8Array(buf));
const bin2u8 = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
const u82bin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return s; };
const ab = (b) => { const x = u8(b); return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength); };
export const toHex = (b) => [...u8(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/* ------------------------------------------------------------------ */
/* Certificate details                                                 */
/* ------------------------------------------------------------------ */

function nameToObj(name) {
  const o = {};
  for (const tv of name.typesAndValues) {
    const k = NAME_OIDS[tv.type] || tv.type;
    const v = tv.value.valueBlock.value;
    if (!(k in o)) o[k] = typeof v === 'string' ? v : String(v);
  }
  return o;
}
const nameToString = (o) => ['CN', 'E', 'OU', 'O', 'L', 'ST', 'C'].filter((k) => o[k]).map((k) => `${k}=${o[k]}`).join(', ');

/** Human-readable summary of a pkijs Certificate. */
export function certInfo(cert) {
  const subject = nameToObj(cert.subject);
  const issuer = nameToObj(cert.issuer);
  let email = subject.E || '';
  try {
    const san = (cert.extensions || []).find((e) => e.extnID === '2.5.29.17');
    const rfc822 = san && san.parsedValue && san.parsedValue.altNames && san.parsedValue.altNames.find((n) => n.type === 1);
    if (!email && rfc822) email = rfc822.value;
  } catch { /* optional */ }
  const selfSigned = toHex(cert.subject.toSchema().toBER(false)) === toHex(cert.issuer.toSchema().toBER(false));
  const alg = cert.subjectPublicKeyInfo.algorithm.algorithmId;
  const keyType = alg === '1.2.840.113549.1.1.1' ? 'RSA' : alg === '1.2.840.10045.2.1' ? 'ECDSA' : alg;
  let keyBits = 0;
  try {
    if (keyType === 'RSA') {
      const pk = cert.subjectPublicKeyInfo.parsedKey;
      keyBits = pk ? pk.modulus.valueBlock.valueHexView.length * 8 - (pk.modulus.valueBlock.valueHexView[0] === 0 ? 8 : 0) : 0;
    }
  } catch { /* optional */ }
  return {
    name: subject.CN || subject.O || nameToString(subject) || 'Unknown signer',
    email,
    org: subject.O || '',
    subject: nameToString(subject),
    issuer: nameToString(issuer),
    issuerName: issuer.CN || issuer.O || nameToString(issuer),
    notBefore: cert.notBefore.value,
    notAfter: cert.notAfter.value,
    serial: toHex(cert.serialNumber.valueBlock.valueHexView),
    selfSigned,
    keyType,
    keyBits,
  };
}

/* ------------------------------------------------------------------ */
/* PKCS#12                                                             */
/* ------------------------------------------------------------------ */

/**
 * Open a .p12/.pfx file. Returns { key: CryptoKey, keyAlg, cert: pkijs.Certificate, chain: pkijs.Certificate[], info }.
 */
export async function loadP12(bytes, password) {
  const forge = await getForge();
  let p12;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(u82bin(u8(bytes))));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password || '');
  } catch (e) {
    const m = String((e && e.message) || e);
    if (/password|mac|integrity|invalid/i.test(m)) throw new Error('Wrong password, or this is not a valid .p12/.pfx certificate file.');
    if (/unsupported|unknown|oid/i.test(m)) throw new Error('This certificate file uses an encryption format that is not supported. Re-export it as .p12 with "TripleDES-SHA1" or AES-256 encryption.');
    throw new Error(`Could not read the certificate file: ${m}`);
  }
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || []),
  ];
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  if (!certBags.length) throw new Error('No certificate was found in this file.');
  const keyBag = keyBags.find((b) => b.key);
  if (!keyBag) {
    if (keyBags.length) throw new Error('Only RSA certificates are supported for signing. This file contains a different key type (e.g. ECDSA).');
    throw new Error('This file has no private key, so it cannot be used to sign. Export the certificate together with its private key.');
  }
  const fkey = keyBag.key;
  // Pick the certificate whose public key matches the private key.
  const certs = certBags.filter((b) => b.cert).map((b) => b.cert);
  const match = certs.find((c) => c.publicKey && c.publicKey.n && c.publicKey.n.equals(fkey.n)) || certs[0];
  if (!match) throw new Error('The certificate in this file could not be read.');
  const certDer = (c) => bin2u8(forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes());
  const cert = pkijs.Certificate.fromBER(ab(certDer(match)));
  const chain = certs.filter((c) => c !== match).map((c) => pkijs.Certificate.fromBER(ab(certDer(c))));
  const pkcs8 = bin2u8(forge.asn1.toDer(forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(fkey))).getBytes());
  const key = await crypto.subtle.importKey('pkcs8', ab(pkcs8), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  return { key, cert, chain, info: certInfo(cert) };
}

/**
 * Create a self-signed RSA-2048 certificate for document signing.
 * Returns { p12: Uint8Array, identity: {key, cert, chain, info} }.
 */
export async function createSelfSigned({ name, email = '', org = '', unit = '', country = '', years = 3, password = '' }) {
  const forge = await getForge();
  if (!name || !name.trim()) throw new Error('Enter your name for the certificate.');
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const pkcs8 = u8(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const fkey = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(forge.util.createBuffer(u82bin(pkcs8))));
  const fpub = forge.pki.setRsaPublicKey(fkey.n, fkey.e);
  const cert = forge.pki.createCertificate();
  cert.publicKey = fpub;
  cert.serialNumber = `01${toHex(crypto.getRandomValues(new Uint8Array(15)))}`;
  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 5 * 60 * 1000);
  const end = new Date(now);
  end.setFullYear(end.getFullYear() + Math.max(1, Math.min(30, Number(years) || 3)));
  cert.validity.notAfter = end;
  // UTF8String so non-ASCII names (e.g. "Müller", "王") survive in every reader.
  const utf8 = (shortName, v) => ({ shortName, value: v, valueTagClass: forge.asn1.Type.UTF8 });
  const attrs = [utf8('CN', name.trim())];
  if (org.trim()) attrs.push(utf8('O', org.trim()));
  if (unit.trim()) attrs.push(utf8('OU', unit.trim()));
  if (/^[A-Za-z]{2}$/.test(country.trim())) attrs.push({ shortName: 'C', value: country.trim().toUpperCase() });
  if (email.trim()) attrs.push({ name: 'emailAddress', value: email.trim() });
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  const ext = [
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true },
    { name: 'extKeyUsage', emailProtection: true },
    { name: 'subjectKeyIdentifier' },
  ];
  if (email.trim()) ext.push({ name: 'subjectAltName', altNames: [{ type: 1, value: email.trim() }] });
  cert.setExtensions(ext);
  cert.sign(fkey, forge.md.sha256.create());
  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(fkey, [cert], password, { algorithm: '3des', friendlyName: name.trim(), generateLocalKeyId: true });
  const p12 = bin2u8(forge.asn1.toDer(p12Asn1).getBytes());
  const certDer = bin2u8(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
  const pcert = pkijs.Certificate.fromBER(ab(certDer));
  const key = await crypto.subtle.importKey('pkcs8', ab(pkcs8), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  return { p12, identity: { key, cert: pcert, chain: [], info: certInfo(pcert) } };
}

/* ------------------------------------------------------------------ */
/* CMS SignedData                                                      */
/* ------------------------------------------------------------------ */

/**
 * Build a detached CMS SignedData over `data` (Uint8Array).
 * cades=true → PAdES/CAdES profile: ESS signing-certificate-v2, no signing-time attribute (the PDF /M is used).
 */
export async function buildCms(data, { key, cert, chain = [] }, { cades = true, signingTime = new Date() } = {}) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', ab(data)));
  const attrs = [
    new pkijs.Attribute({ type: OID.contentType, values: [new asn1js.ObjectIdentifier({ value: OID.data })] }),
  ];
  if (!cades) attrs.push(new pkijs.Attribute({ type: OID.signingTime, values: [new asn1js.UTCTime({ valueDate: signingTime })] }));
  attrs.push(new pkijs.Attribute({ type: OID.messageDigest, values: [new asn1js.OctetString({ valueHex: ab(digest) })] }));
  if (cades) {
    const certHash = new Uint8Array(await crypto.subtle.digest('SHA-256', cert.toSchema(true).toBER(false)));
    // SigningCertificateV2 ::= SEQUENCE { certs SEQUENCE OF ESSCertIDv2 }
    // ESSCertIDv2 ::= SEQUENCE { certHash OCTET STRING (hashAlgorithm omitted = sha256), issuerSerial IssuerSerial }
    const issuerSerial = new asn1js.Sequence({
      value: [
        new asn1js.Sequence({ value: [new asn1js.Constructed({ idBlock: { tagClass: 3, tagNumber: 4 }, value: [cert.issuer.toSchema()] })] }),
        new asn1js.Integer({ valueHex: cert.serialNumber.valueBlock.valueHexView.slice().buffer }),
      ],
    });
    const sigCert = new asn1js.Sequence({
      value: [new asn1js.Sequence({ value: [new asn1js.Sequence({ value: [new asn1js.OctetString({ valueHex: ab(certHash) }), issuerSerial] })] })],
    });
    attrs.push(new pkijs.Attribute({ type: OID.signingCertV2, values: [sigCert] }));
  }
  const signedData = new pkijs.SignedData({
    version: 1,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: OID.data }),
    signerInfos: [new pkijs.SignerInfo({
      version: 1,
      sid: new pkijs.IssuerAndSerialNumber({ issuer: cert.issuer, serialNumber: cert.serialNumber }),
      signedAttrs: new pkijs.SignedAndUnsignedAttributes({ type: 0, attributes: attrs }),
    })],
    certificates: [cert, ...chain],
  });
  await signedData.sign(key, 0, 'SHA-256');
  const ci = new pkijs.ContentInfo({ contentType: OID.signedData, content: signedData.toSchema(true) });
  return new Uint8Array(ci.toSchema().toBER(false));
}

/* ------------------------------------------------------------------ */
/* Verification                                                        */
/* ------------------------------------------------------------------ */

function attrValue(signerInfo, oid) {
  const set = signerInfo.signedAttrs;
  if (!set) return null;
  const a = set.attributes.find((x) => x.type === oid);
  return a ? a.values[0] : null;
}

/**
 * Verify a detached CMS signature over `data`.
 * subFilter: adbe.pkcs7.detached | ETSI.CAdES.detached | adbe.pkcs7.sha1
 * Returns { valid, reason, signer (certInfo), signingTime, hasTimestamp, digestAlg, certs: certInfo[] }.
 */
export async function verifyCms(cmsBytes, data, subFilter) {
  const res = { valid: false, reason: '', signer: null, signingTime: null, hasTimestamp: false, digestAlg: '', certs: [] };
  let asn;
  try {
    asn = asn1js.fromBER(ab(cmsBytes));
    if (asn.offset === -1) throw new Error('bad');
  } catch {
    res.reason = 'The signature data is corrupt (could not be parsed).';
    return res;
  }
  let signedData;
  try {
    const ci = new pkijs.ContentInfo({ schema: asn.result });
    if (ci.contentType !== OID.signedData) { res.reason = 'Unsupported signature container.'; return res; }
    signedData = new pkijs.SignedData({ schema: ci.content });
  } catch {
    res.reason = 'The signature data is corrupt (not a CMS SignedData structure).';
    return res;
  }
  const si = signedData.signerInfos[0];
  if (!si) { res.reason = 'The signature contains no signer.'; return res; }
  res.digestAlg = HASH_BY_OID[si.digestAlgorithm.algorithmId] || si.digestAlgorithm.algorithmId;
  res.certs = (signedData.certificates || []).filter((c) => c instanceof pkijs.Certificate).map(certInfo);
  // Find the signer certificate.
  let signerCert = null;
  for (const c of signedData.certificates || []) {
    if (!(c instanceof pkijs.Certificate)) continue;
    if (si.sid instanceof pkijs.IssuerAndSerialNumber) {
      if (c.issuer.isEqual(si.sid.issuer) && toHex(c.serialNumber.valueBlock.valueHexView) === toHex(si.sid.serialNumber.valueBlock.valueHexView)) { signerCert = c; break; }
    } else signerCert = signerCert || c;
  }
  if (signerCert) res.signer = certInfo(signerCert);
  const st = attrValue(si, OID.signingTime);
  if (st) res.signingTime = st.toDate ? st.toDate() : null;
  res.hasTimestamp = !!(si.unsignedAttrs && si.unsignedAttrs.attributes.some((a) => a.type === OID.timeStampToken));

  try {
    if (subFilter === 'adbe.pkcs7.sha1') {
      // The signed content is the SHA-1 digest of the byte ranges.
      const r = await signedData.verify({ signer: 0, checkChain: false, extendedMode: true });
      if (!r.signatureVerified) { res.reason = 'The cryptographic signature does not match.'; return res; }
      const inner = signedData.encapContentInfo.eContent;
      const expect = new Uint8Array(await crypto.subtle.digest('SHA-1', ab(data)));
      const got = inner ? new Uint8Array(inner.getValue ? inner.getValue() : inner.valueBlock.valueHexView) : new Uint8Array();
      if (toHex(got) !== toHex(expect)) { res.reason = 'The document has been changed since it was signed.'; return res; }
      res.valid = true;
      return res;
    }
    // Check the message digest ourselves first so we can explain a mismatch clearly.
    const md = attrValue(si, OID.messageDigest);
    if (md) {
      const alg = res.digestAlg.startsWith('SHA') ? res.digestAlg : 'SHA-256';
      const actual = new Uint8Array(await crypto.subtle.digest(alg, ab(data)));
      if (toHex(actual) !== toHex(md.valueBlock.valueHexView)) { res.reason = 'The document has been changed since it was signed.'; return res; }
    }
    const r = await signedData.verify({ signer: 0, data: ab(data), checkChain: false, extendedMode: true });
    res.valid = !!r.signatureVerified;
    if (!res.valid) res.reason = 'The cryptographic signature does not match the signer\'s certificate.';
  } catch (e) {
    const sv = e && (e.signatureVerified === true);
    res.valid = sv;
    if (!sv) res.reason = `The signature could not be verified (${(e && (e.message || e.code)) || 'unknown error'}).`;
  }
  return res;
}
