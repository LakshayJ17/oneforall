import './_pdf2.css';
import { simpleTool, h, field, input, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, getPdfjs, openPdfjs, pdfBlob } from '../../lib/pdf.js';
import { copyMetadata } from './_pdf2-common.js';

/** Returns 'none' | 'owner-only' | 'password' for a PDF file. */
async function encryptionState(file) {
  const { PDFDocument } = await getPdfLib();
  const buf = await file.arrayBuffer();
  let doc;
  try { doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false }); } catch { return 'invalid'; }
  if (!doc.isEncrypted) return 'none';
  try { await PDFDocument.load(buf, { password: '', updateMetadata: false }); return 'owner-only'; } catch { return 'password'; }
}

async function fillMetadataFromPdfjs(file, password, out) {
  let doc;
  try {
    const { PDFDateString } = await getPdfjs();
    doc = await openPdfjs(file, password);
    const { info } = await doc.getMetadata();
    const str = (v) => (typeof v === 'string' && v.trim() ? v : null);
    const date = (v) => { try { return str(v) ? PDFDateString.toDateObject(v) : null; } catch { return null; } };
    if (!out.getTitle() && str(info.Title)) out.setTitle(info.Title);
    if (!out.getAuthor() && str(info.Author)) out.setAuthor(info.Author);
    if (!out.getSubject() && str(info.Subject)) out.setSubject(info.Subject);
    if (!out.getKeywords() && str(info.Keywords)) out.setKeywords([info.Keywords]);
    if (!out.getCreator() && str(info.Creator)) out.setCreator(info.Creator);
    if (!out.getProducer() && str(info.Producer)) out.setProducer(info.Producer);
    if (!out.getCreationDate() && date(info.CreationDate)) out.setCreationDate(date(info.CreationDate));
    if (!out.getModificationDate() && date(info.ModDate)) out.setModificationDate(date(info.ModDate));
  } catch { /* metadata is best-effort */ } finally { if (doc) doc.destroy(); }
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a protected PDF',
    dropHint: 'You need to know the password. Nothing is uploaded.',
    actionLabel: 'Unlock PDF',
    defaults: { pw: '' },
    async onFiles(state) {
      state.enc = await encryptionState(state.files[0]);
    },
    describe: async (f) => {
      const s = await encryptionState(f);
      return { none: 'not encrypted', 'owner-only': 'restricted (no open password)', password: 'password-protected', invalid: 'not a valid PDF' }[s];
    },
    options(state) {
      const o = state.opts;
      if (state.enc === 'none') return h('div', {}, h('p', { class: 'note' }, 'This PDF is not encrypted. Unlocking will simply save an unrestricted copy.'));
      if (state.enc === 'owner-only') return h('div', {}, h('p', { class: 'note' }, 'This PDF opens without a password but has permission restrictions (printing, copying or editing). Unlocking removes them.'));
      if (state.enc === 'invalid') return h('div', {}, h('p', { class: 'note warn' }, 'This file does not look like a valid PDF.'));
      const show = h('input', { type: 'checkbox' });
      const pw = input({ type: 'password', value: o.pw, placeholder: 'Enter the PDF password', autocomplete: 'current-password',
        oninput: (e) => { o.pw = e.target.value; },
        onkeydown: (e) => { if (e.key === 'Enter') root.querySelector('.run-row .btn-primary')?.click(); } });
      show.addEventListener('change', () => { pw.type = show.checked ? 'text' : 'password'; });
      setTimeout(() => pw.focus(), 0);
      return h('div', {},
        field('Password', pw),
        h('label', { class: 'check' }, show, h('span', {}, 'Show password')),
        h('p', { class: 'note' }, 'Either the open password or the owner password works.'));
    },
    async run(state, status) {
      const f = state.files[0];
      const { PDFDocument } = await getPdfLib();
      status.busy('Decrypting...');
      let src;
      if (state.enc === 'none') src = await loadPdfLib(f);
      else if (state.enc === 'owner-only') src = await loadPdfLib(f, { password: '' });
      else {
        if (!state.opts.pw) throw new Error('Enter the password.');
        src = await loadPdfLib(f, { password: state.opts.pw });
      }
      // Copy pages into a fresh document so no /Encrypt dictionary survives.
      const out = await PDFDocument.create({ updateMetadata: false });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
      copyMetadata(src, out);
      // pdf-lib cannot read the Info dictionary of some encrypted files (when it sits in an object stream),
      // so fill any gaps from pdf.js, which decrypts it reliably.
      await fillMetadataFromPdfjs(f, state.enc === 'password' ? state.opts.pw : state.enc === 'owner-only' ? '' : undefined, out);
      status.busy('Saving...');
      const bytes = await out.save();
      return [{ name: `${baseName(f.name)}-unlocked.pdf`, blob: pdfBlob(bytes), note: `${out.getPageCount()} pages, no password` }];
    },
  });
}
