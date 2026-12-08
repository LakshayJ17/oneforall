import { h, field, input, checkbox, button, download, baseName, parseRanges, formatBytes } from '../../ui.js';
import { openPdfjs, extractText } from '../../lib/pdf.js';
import { singleFileFlow } from './_pdf2-common.js';

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF file',
    dropHint: 'Works on PDFs that contain real text. For scanned pages, use the OCR tool.',
    async onFile(file, area, { status }) {
      const doc = await openPdfjs(file);
      const total = doc.numPages;
      const opts = { range: `1-${total}`, separators: true, joinLines: false };
      let pages = null; // cached extracted text per page
      const out = h('textarea', { class: 'textarea p2-text', readonly: true, spellcheck: 'false', placeholder: 'Extracted text will appear here.' });
      const stats = h('span', { class: 'muted small' });
      const copyBtn = button('Copy', async () => {
        await navigator.clipboard.writeText(out.value);
        copyBtn.lastChild.textContent = 'Copied!';
        setTimeout(() => { copyBtn.lastChild.textContent = 'Copy'; }, 1500);
      }, { variant: 'secondary', iconName: 'Copy', disabled: true });
      const dlBtn = button('Download .txt', () => download(new Blob([out.value.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }), `${baseName(file.name)}.txt`),
        { variant: 'primary', iconName: 'Download', disabled: true });

      function compose() {
        let idx;
        try { idx = parseRanges(opts.range, total); } catch (e) { status.error(e.message); return; }
        status.clear();
        const parts = idx.map((i) => {
          let t = pages[i];
          if (opts.joinLines) t = t.split(/\n{2,}/).map((p) => p.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s*\n\s*/g, ' ')).join('\n\n');
          return opts.separators ? `--- Page ${i + 1} ---\n${t}` : t;
        });
        out.value = parts.join(opts.separators ? '\n\n' : '\n\n');
        const words = (out.value.match(/\S+/g) || []).length;
        stats.textContent = `${idx.length} page${idx.length > 1 ? 's' : ''} · ${words.toLocaleString()} words · ${out.value.length.toLocaleString()} characters · ${formatBytes(new Blob([out.value]).size)}`;
        copyBtn.disabled = dlBtn.disabled = !out.value;
        if (!out.value.trim()) status.info('No text found on these pages. They may be scanned images. Try the OCR tool.');
      }

      const rangeIn = input({ value: opts.range, oninput: (e) => { opts.range = e.target.value; if (pages) compose(); } });
      area.append(h('div', { class: 'p2-layout' },
        h('div', { class: 'card stack' }, h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, h('h3', {}, 'Text'), stats), out,
          h('div', { class: 'p2-actions' }, dlBtn, copyBtn)),
        h('div', { class: 'card stack' },
          field('Pages', rangeIn, `This PDF has ${total} page${total > 1 ? 's' : ''}. Example: 1-3, 5`),
          checkbox('Add page separators', opts.separators, (v) => { opts.separators = v; if (pages) compose(); }),
          checkbox('Join lines into paragraphs', opts.joinLines, (v) => { opts.joinLines = v; if (pages) compose(); }))));

      status.busy('Extracting text...', 0);
      pages = await extractText(doc, (f) => status.progress(f, `Extracting text... ${Math.round(f * 100)}%`));
      doc.destroy();
      status.clear();
      compose();
    },
  });
}
