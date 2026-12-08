// CSR & Self-Signed Certificate Generator - new key (WebCrypto) + PKCS#10 request or X.509 certificate (pkijs).
import { h, button, select, segmented, field, numberInput, checkbox, createStatus, errorMessage, download, zipFiles } from '../../ui.js';
import { copyButton, toolbar } from '../utils/_utils-common.js';
import { passwordField, panel, pem } from './_security-common.js';
import { generateKeyPair, privatePem, encryptedPrivatePem } from './_security-keys.js';

const KEYS = [['rsa-2048', 'RSA 2048 (most compatible)'], ['rsa-3072', 'RSA 3072'], ['rsa-4096', 'RSA 4096'], ['ec-P-256', 'ECDSA P-256'], ['ec-P-384', 'ECDSA P-384']];
const FIELDS = [['CN', 'Common name', 'example.com', true], ['O', 'Organization', 'Example Ltd'], ['OU', 'Department', 'IT'], ['L', 'City', 'Mumbai'], ['ST', 'State / province', 'Maharashtra'], ['C', 'Country (2 letters)', 'IN'], ['emailAddress', 'Email', 'admin@example.com']];

export async function mount(root) {
  const st = { mode: 'csr', key: 'rsa-2048', days: 365, ca: false, subject: {}, sans: '' };
  const status = createStatus();
  const out = h('div', { class: 'stack' });
  const pass = passwordField({ placeholder: 'Optional passphrase for the private key', autocomplete: 'new-password', label: 'Passphrase' });
  const certOpts = h('div', { class: 'row' });
  const renderCertOpts = () => {
    certOpts.hidden = st.mode !== 'cert';
    certOpts.replaceChildren(
      field('Valid for (days)', numberInput(st.days, { min: 1, max: 9125, onChange: (v) => { st.days = v; } }), 'Browsers reject public TLS certificates longer than 398 days; for local use any length works.'),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Type'), checkbox('Certificate authority (can sign other certificates)', st.ca, (v) => { st.ca = v; })));
    go.lastChild.textContent = st.mode === 'csr' ? 'Generate key and CSR' : 'Generate key and certificate';
  };
  const block = (title, text, filename, id) => panel(title,
    h('textarea', { class: 'textarea sec-out', readOnly: true, rows: Math.min(10, text.split('\n').length + 1), 'aria-label': title, id, value: text }),
    toolbar(copyButton(text), button('Download', () => download(new Blob([text], { type: 'text/plain' }), filename), { variant: 'secondary', iconName: 'Download' })));

  const go = button('Generate key and CSR', async () => {
    try {
      const subject = Object.fromEntries(Object.entries(st.subject).map(([k, v]) => [k, v.trim()]));
      if (!subject.CN) throw new Error('Enter the common name (usually the domain name).');
      if (subject.C && !/^[A-Za-z]{2}$/.test(subject.C)) throw new Error('Country must be a two-letter code such as US, IN or DE.');
      if (st.mode === 'cert' && !(st.days >= 1 && st.days <= 9125)) throw new Error('Validity must be between 1 and 9125 days.');
      go.disabled = true;
      status.busy('Generating key...');
      await new Promise((r) => setTimeout(r, 30));
      const x = await import('./_security-x509.js');
      // Include the common name as a SAN when it looks like a host: modern clients ignore CN.
      let sans = st.sans.trim();
      if (!st.ca && /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(subject.CN) && !sans.split(/[\s,;]+/).some((s) => s.replace(/^DNS:/i, '').toLowerCase() === subject.CN.toLowerCase())) sans = sans ? `${subject.CN}, ${sans}` : subject.CN;
      x.parseSans(sans); // validate before the slow part
      const pair = await generateKeyPair(st.key);
      const der = st.mode === 'csr' ? await x.createCsr(pair, subject, sans) : await x.createSelfSigned(pair, subject, sans, { days: Math.round(st.days), ca: st.ca });
      const main = pem(st.mode === 'csr' ? 'CERTIFICATE REQUEST' : 'CERTIFICATE', der);
      const key = pass.value ? await encryptedPrivatePem(pair, pass.value) : privatePem(pair);
      const base = subject.CN.replace(/^\*\./, 'wildcard.').replace(/[^A-Za-z0-9.-]+/g, '_');
      const mainName = `${base}.${st.mode === 'csr' ? 'csr' : 'crt'}`;
      status.clear();
      const files = [{ name: mainName, blob: new Blob([main]) }, { name: `${base}.key`, blob: new Blob([key]) }];
      out.replaceChildren(
        panel('Done', h('p', { class: 'sec-muted' }, st.mode === 'csr'
          ? 'Send the CSR to your certificate authority. Keep the private key: you need it to install the certificate, and it cannot be recreated.'
          : 'Install the certificate and key on your server. Browsers will warn about a self-signed certificate unless you add it to the trusted store on each device.'),
          toolbar(button('Download both (.zip)', async () => download(await zipFiles(files), `${base}.zip`), { iconName: 'FileArchive' }))),
        block(st.mode === 'csr' ? 'Certificate signing request' : 'Certificate', main, mainName, 'csr-out'),
        block(pass.value ? 'Private key (encrypted)' : 'Private key (keep secret)', key, `${base}.key`, 'csr-key'));
    } catch (e) { status.error(errorMessage(e)); } finally { go.disabled = false; }
  }, { iconName: 'FilePlus2' });
  // button() puts the label in a text node; wrap it so the mode switch can rename it.
  const lbl = h('span', {}, go.lastChild.textContent); go.lastChild.replaceWith(lbl);
  renderCertOpts();

  root.append(h('div', { class: 'tool-work' },
    panel(null,
      field('Create', segmented([['csr', 'Signing request (CSR)'], ['cert', 'Self-signed certificate']], st.mode, (v) => { st.mode = v; renderCertOpts(); })),
      h('div', { class: 'grid2' }, FIELDS.map(([k, label, ph, req]) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label + (req ? ' *' : '')),
        h('input', { class: 'input', type: 'text', placeholder: ph, 'data-f': k, maxlength: k === 'C' ? 2 : 64, autocomplete: 'off', oninput: (e) => { st.subject[k] = e.target.value; } })))),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Alternative names (SAN)'),
        h('textarea', { class: 'textarea', rows: 2, style: { minHeight: '64px' }, placeholder: 'www.example.com, *.example.com, 192.168.1.10', 'data-f': 'sans', spellcheck: 'false', oninput: (e) => { st.sans = e.target.value; } }),
        h('span', { class: 'field-hint' }, 'Host names, IP addresses or emails, separated by commas or spaces. The common name is added automatically.')),
      h('div', { class: 'row' }, field('Key', select(KEYS, st.key, (v) => { st.key = v; }))),
      certOpts,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Private key passphrase (optional)'), pass.el),
      h('div', { class: 'run-row' }, go), status.el,
      h('p', { class: 'sec-muted' }, 'The key pair is generated in your browser and is never uploaded. SHA-256 signatures (SHA-384 for P-384).')),
    out));
}
