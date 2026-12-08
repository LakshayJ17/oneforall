import './_pdf2.css';
import { simpleTool, h, field, input, checkbox, select, baseName } from '../../ui.js';
import { loadPdfLib, pdfBlob, pageCount } from '../../lib/pdf.js';

function randomPassword() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'The PDF is encrypted with AES-256 on your device.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    actionLabel: 'Protect PDF',
    defaults: { pw: '', pw2: '', owner: '', printing: true, copying: true, modifying: false, algorithm: 'AES-256' },
    options(state) {
      const o = state.opts;
      const show = h('input', { type: 'checkbox' });
      const pw = input({ type: 'password', value: o.pw, placeholder: 'Password', autocomplete: 'new-password', oninput: (e) => { o.pw = e.target.value; strength(); } });
      const pw2 = input({ type: 'password', value: o.pw2, placeholder: 'Repeat password', autocomplete: 'new-password', oninput: (e) => { o.pw2 = e.target.value; } });
      const owner = input({ type: 'password', value: o.owner, placeholder: 'Optional', autocomplete: 'new-password', oninput: (e) => { o.owner = e.target.value; } });
      show.addEventListener('change', () => { [pw, pw2, owner].forEach((i) => { i.type = show.checked ? 'text' : 'password'; }); });
      const meter = h('span', { class: 'field-hint' });
      function strength() {
        const p = o.pw;
        let s = 0;
        if (p.length >= 8) s++; if (p.length >= 12) s++;
        if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++;
        meter.textContent = p ? `Strength: ${['very weak', 'weak', 'fair', 'good', 'strong', 'very strong'][s]}` : '';
        meter.hidden = !p;
      }
      strength();
      return h('div', {},
        field('Password to open the PDF', pw),
        field('Confirm password', pw2),
        meter,
        h('label', { class: 'check' }, show, h('span', {}, 'Show passwords')),
        h('hr', { class: 'sep' }),
        h('div', { class: 'field-label' }, 'Permissions for people who open it with this password'),
        checkbox('Allow printing', o.printing, (v) => { o.printing = v; }),
        checkbox('Allow copying text and images', o.copying, (v) => { o.copying = v; }),
        checkbox('Allow editing', o.modifying, (v) => { o.modifying = v; }),
        field('Owner password (unlocks all permissions)', owner, 'Leave empty to use a random owner password, so the restrictions above cannot be lifted.'),
        field('Encryption', select([['AES-256', 'AES-256 (recommended)'], ['AES-128', 'AES-128 (older readers)']], o.algorithm, (v) => { o.algorithm = v; })),
        h('p', { class: 'note' }, 'Keep your password safe: there is no way to recover it.'));
    },
    async run(state, status) {
      const o = state.opts;
      if (!o.pw) throw new Error('Enter a password.');
      if (o.pw !== o.pw2) throw new Error('The passwords do not match.');
      if (o.owner && o.owner === o.pw) throw new Error('The owner password must be different from the open password, or left empty.');
      const f = state.files[0];
      status.busy('Encrypting...');
      const doc = await loadPdfLib(f);
      doc.encrypt({
        userPassword: o.pw,
        ownerPassword: o.owner || randomPassword(),
        algorithm: o.algorithm,
        permissions: {
          printing: o.printing ? 'highResolution' : false,
          copying: o.copying,
          contentAccessibility: true,
          modifying: o.modifying,
          annotating: o.modifying,
          fillingForms: o.modifying,
          documentAssembly: o.modifying,
        },
      });
      const bytes = await doc.save();
      return [{ name: `${baseName(f.name)}-protected.pdf`, blob: pdfBlob(bytes), note: `${o.algorithm} encrypted` }];
    },
  });
}
