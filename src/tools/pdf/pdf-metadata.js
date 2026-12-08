import './_pdf2.css';
import { simpleTool, h, field, input, checkbox, baseName } from '../../ui.js';
import { loadPdfLib, getPdfLib, pdfBlob } from '../../lib/pdf.js';

const FIELDS = [
  ['title', 'Title'], ['author', 'Author'], ['subject', 'Subject'], ['keywords', 'Keywords', 'Separate with commas'],
  ['creator', 'Creator (application)'], ['producer', 'Producer'],
];

/** Date → value for <input type="datetime-local"> in local time. */
function toLocalInput(d) {
  if (!(d instanceof Date) || isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    actionLabel: 'Save metadata',
    async onFiles(state) {
      const doc = await loadPdfLib(state.files[0]);
      const safe = (fn) => { try { return fn() ?? ''; } catch { return ''; } };
      state.opts = {
        title: safe(() => doc.getTitle()),
        author: safe(() => doc.getAuthor()),
        subject: safe(() => doc.getSubject()),
        keywords: safe(() => doc.getKeywords()),
        creator: safe(() => doc.getCreator()),
        producer: safe(() => doc.getProducer()),
        created: toLocalInput(safe(() => doc.getCreationDate())),
        modified: toLocalInput(safe(() => doc.getModificationDate())),
        touchModified: true,
        pages: doc.getPageCount(),
      };
      state.original = { ...state.opts };
    },
    options(state) {
      const o = state.opts;
      const inputs = {};
      const grid = h('div', { class: 'p2-meta-grid' },
        FIELDS.map(([k, label, hint]) => field(label, inputs[k] = input({ value: o[k], oninput: (e) => { o[k] = e.target.value; } }), hint)),
        field('Created', inputs.created = input({ type: 'datetime-local', value: o.created, oninput: (e) => { o.created = e.target.value; } })),
        field('Modified', inputs.modified = input({ type: 'datetime-local', value: o.modified, oninput: (e) => { o.modified = e.target.value; } })));
      const clearAll = () => {
        for (const k of [...FIELDS.map((f) => f[0]), 'created', 'modified']) { o[k] = ''; inputs[k].value = ''; }
        o.touchModified = false;
        touch.querySelector('input').checked = false;
      };
      const restore = () => {
        Object.assign(o, state.original);
        for (const k of [...FIELDS.map((f) => f[0]), 'created', 'modified']) inputs[k].value = o[k];
      };
      const touch = checkbox('Set "Modified" to now when saving', o.touchModified, (v) => { o.touchModified = v; });
      return h('div', {},
        h('p', { class: 'note' }, `${o.pages} page${o.pages === 1 ? '' : 's'}. Empty fields are removed from the file.`),
        grid,
        touch,
        h('div', { class: 'p2-actions' },
          h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: clearAll }, 'Clear all fields'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: restore }, 'Restore original')));
    },
    async run(state, status) {
      const f = state.files[0];
      const o = state.opts;
      const { PDFName } = await getPdfLib();
      status.busy('Updating metadata...');
      const doc = await loadPdfLib(f);
      const info = doc.getInfoDict();
      const set = (key, val, setter) => {
        if (val && String(val).trim()) setter(String(val).trim());
        else info.delete(PDFName.of(key));
      };
      set('Title', o.title, (v) => doc.setTitle(v));
      set('Author', o.author, (v) => doc.setAuthor(v));
      set('Subject', o.subject, (v) => doc.setSubject(v));
      set('Keywords', o.keywords, (v) => doc.setKeywords([v.split(',').map((s) => s.trim()).filter(Boolean).join(', ')]));
      set('Creator', o.creator, (v) => doc.setCreator(v));
      set('Producer', o.producer, (v) => doc.setProducer(v));
      const created = o.created ? new Date(o.created) : null;
      if (created && !isNaN(created)) doc.setCreationDate(created); else info.delete(PDFName.of('CreationDate'));
      const modified = o.touchModified ? new Date() : o.modified ? new Date(o.modified) : null;
      if (modified && !isNaN(modified)) doc.setModificationDate(modified); else info.delete(PDFName.of('ModDate'));
      // Drop the XMP metadata stream so readers use the values above instead of stale copies.
      doc.catalog.delete(PDFName.of('Metadata'));
      const bytes = await doc.save();
      return [{ name: `${baseName(f.name)}.pdf`, blob: pdfBlob(bytes), note: 'metadata updated' }];
    },
  });
}
