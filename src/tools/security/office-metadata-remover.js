// Remove Document Metadata - DOCX / XLSX / PPTX (docProps, comments, authors, rsids, thumbnails, picture EXIF) and PDF (Info + XMP).
import { h, simpleTool, checkbox, formatBytes } from '../../ui.js';
import { getPdfLib } from '../../lib/pdf.js';
import './_security.css';

const MIME = { word: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ppt: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', pdf: 'application/pdf' };

export async function mount(root) {
  const report = h('div', { class: 'stack' });
  simpleTool(root, {
    accept: '.docx,.docm,.xlsx,.xlsm,.pptx,.pptm,.pdf',
    multiple: true,
    reorder: false,
    dropLabel: 'Choose Word, Excel, PowerPoint or PDF files',
    dropHint: 'DOCX, XLSX, PPTX, PDF · author, company, comments and hidden data are removed',
    actionLabel: 'Remove metadata',
    defaults: { comments: true, dates: true, images: true },
    describe: (f) => formatBytes(f.size),
    options(state) {
      const o = state.opts;
      return h('div', {},
        checkbox('Delete comments (Word); elsewhere author names are replaced', o.comments, (v) => { o.comments = v; }),
        checkbox('Remove created / modified dates', o.dates, (v) => { o.dates = v; }),
        checkbox('Clean camera data (EXIF, GPS) from pictures inside Office files', o.images, (v) => { o.images = v; }),
        h('p', { class: 'sec-muted' }, 'Always removed: author, last modified by, company, manager, title, subject, keywords, template, editing time, custom properties, the preview thumbnail, Word editing-session IDs, and in PDFs the document information and XMP metadata.'));
    },
    async run(state, status) {
      const m = await import('./_security-meta.js');
      const items = []; const blocks = [];
      for (const [i, f] of state.files.entries()) {
        status.busy(`Cleaning ${f.name}...`, i / state.files.length);
        const kind = m.kindOf(f.name);
        if (!kind) throw new Error(`${f.name}: only DOCX, XLSX, PPTX and PDF files are supported. Old .doc/.xls/.ppt files must be saved in the new format first.`);
        const data = new Uint8Array(await f.arrayBuffer());
        let r;
        try { r = kind === 'pdf' ? await m.cleanPdf(data, await getPdfLib()) : await m.cleanOoxml(data, kind, state.opts); } catch (e) { throw new Error(`${f.name}: ${e.message}`); }
        const removed = r.found.filter((x) => x.removed).length;
        items.push({ name: f.name.replace(/(\.[^.]+)$/, '-clean$1'), blob: new Blob([r.bytes], { type: MIME[kind] }), note: removed ? `${removed} item${removed > 1 ? 's' : ''} removed` : 'no metadata found' });
        blocks.push(h('section', { class: 'panel stack sec-report' }, h('h3', { class: 'sec-h' }, f.name),
          r.found.length ? h('div', { class: 'sec-scroll' }, h('table', { class: 'sec-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Found in the file'), h('th', {}, 'Value'), h('th', {}, 'After'))),
            h('tbody', {}, r.found.map((x) => h('tr', {}, h('th', { scope: 'row' }, x.label), h('td', { class: x.removed ? 'gone' : '' }, x.value), h('td', { class: x.removed ? 'sec-ok' : 'sec-warnc' }, x.removed ? 'Removed' : 'Kept'))))))
            : h('p', { class: 'sec-muted' }, 'No metadata was found in this file.'),
          r.notes.map((n) => h('p', { class: 'sec-muted' }, n))));
      }
      report.replaceChildren(...blocks);
      return { items, zipName: 'clean-documents.zip' };
    },
  });
  root.append(report);
}
