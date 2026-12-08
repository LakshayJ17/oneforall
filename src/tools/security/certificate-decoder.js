// SSL Certificate & CSR Decoder - parses X.509 certificates, chains and PKCS#10 requests locally (pkijs).
import { h, button, dropzone, createStatus, errorMessage } from '../../ui.js';
import { textarea, copyButton, toolbar } from '../utils/_utils-common.js';
import { panel, kv } from './_security-common.js';

const fmtDate = (d) => `${d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} (${d.toISOString().replace('.000', '')})`;
const STATUS = { valid: ['sec-ok', 'Valid'], soon: ['sec-warnc', 'Expires soon'], expired: ['sec-bad', 'Expired'], notyet: ['sec-warnc', 'Not valid yet'] };

function card(d, i, total) {
  if (d.kind === 'error') return h('div', { class: 'note warn' }, d.message);
  const cn = d.subjectParts.find((p) => p[0] === 'CN')?.[1] || d.subject || '(no subject)';
  const title = d.kind === 'csr' ? `Certificate signing request: ${cn}` : `${total > 1 ? `Certificate ${i + 1} of ${total}: ` : ''}${cn}`;
  const extTable = d.all.length ? h('div', { class: 'sec-scroll' }, h('table', { class: 'sec-table sec-stack' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Extension'), h('th', {}, 'Critical'), h('th', {}, 'Value'))),
    h('tbody', {}, d.all.map((e) => h('tr', {}, h('td', { class: 'sec-ext-name' }, e.name), h('td', { 'data-label': 'Critical' }, e.critical ? 'yes' : 'no'), h('td', {}, e.value)))))) : null;
  const rows = [
    d.kind === 'certificate' ? ['Status', h('span', { class: STATUS[d.status][0] }, d.status === 'valid' ? `Valid · ${d.daysLeft} days left` : STATUS[d.status][1])] : ['Signature', d.signatureValid === true ? h('span', { class: 'sec-ok' }, 'Valid: signed by the key in the request') : d.signatureValid === false ? h('span', { class: 'sec-bad' }, 'Invalid') : 'Not checked (algorithm not supported by this browser)'],
    ['Subject', d.subject || '(empty)'],
    d.kind === 'certificate' ? ['Issuer', d.selfSigned ? `${d.issuer} (self-signed)` : d.issuer] : null,
    d.san.length ? ['Alternative names', d.san.join(', ')] : null,
    d.kind === 'certificate' ? ['Valid from', fmtDate(d.notBefore)] : null,
    d.kind === 'certificate' ? ['Valid until', fmtDate(d.notAfter)] : null,
    ['Public key', d.key.summary],
    ['Signature algorithm', d.signatureAlgorithm],
    d.kind === 'certificate' ? ['Serial number', h('code', {}, d.serial)] : null,
    d.kind === 'certificate' ? ['Version', `v${d.version}`] : null,
    d.keyUsage.length ? ['Key usage', d.keyUsage.join(', ')] : null,
    d.eku.length ? ['Extended key usage', d.eku.join(', ')] : null,
    d.ca != null ? ['Certificate authority', d.ca ? 'Yes' : 'No'] : null,
    d.sha256 ? ['SHA-256 fingerprint', h('code', {}, d.sha256)] : null,
    d.sha1 ? ['SHA-1 fingerprint', h('code', {}, d.sha1)] : null,
    d.key.modulus ? ['Modulus', h('details', {}, h('summary', {}, `${d.key.bits} bits`), h('code', {}, d.key.modulus))] : null,
    d.key.point ? ['Public key bytes', h('details', {}, h('summary', {}, 'Show'), h('code', {}, d.key.point))] : null,
  ];
  const text = rows.filter(Boolean).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : v.textContent}`).join('\n');
  return h('section', { class: 'panel stack sec-cert', 'data-kind': d.kind },
    h('h3', { class: 'sec-h' }, title),
    d.warnings.map((w) => h('div', { class: 'note warn' }, w)),
    kv(rows), extTable, toolbar(copyButton(text, { label: 'Copy details' })));
}

export async function mount(root) {
  const status = createStatus();
  const out = h('div', { class: 'stack' });
  const input = textarea({ placeholder: '-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----', 'aria-label': 'Certificate or CSR (PEM)', rows: 8 });
  async function decode(src) {
    status.clear();
    try {
      const { decodeAny } = await import('./_security-x509.js');
      const list = await decodeAny(src);
      const certs = list.filter((d) => d.kind === 'certificate').length;
      out.replaceChildren(...list.map((d, i) => card(d, i, certs)));
    } catch (e) { out.replaceChildren(); status.error(errorMessage(e)); }
  }
  root.append(h('div', { class: 'tool-work' },
    panel(null,
      dropzone({ accept: '.pem,.crt,.cer,.der,.csr,.p7b,.txt', compact: true, label: 'Open a certificate or CSR file', hint: 'PEM or DER · .crt .cer .pem .der .csr', onFiles: async (f) => { const bytes = new Uint8Array(await f[0].arrayBuffer()); if (bytes.length > 5e6) { status.error('That file is too large to be a certificate.'); return; } const head = new TextDecoder().decode(bytes.subarray(0, 2000)); input.value = head.includes('-----BEGIN') ? new TextDecoder().decode(bytes) : ''; decode(bytes); } }),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Or paste PEM text (one or more certificates, or a CSR)'), input),
      h('div', { class: 'run-row' }, button('Decode', () => { if (!input.value.trim()) { status.error('Paste a certificate or CSR first.'); return; } decode(input.value); }, { iconName: 'ScrollText' })),
      status.el),
    out,
    h('p', { class: 'sec-muted' }, 'Decoding happens on your device. This shows what the certificate says; it does not check revocation or whether a browser would trust the issuer.')));
}
