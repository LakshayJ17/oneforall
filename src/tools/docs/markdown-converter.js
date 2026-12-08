import './_docs.css';
import { h, button, select, createStatus, errorMessage, download, baseName, dropzone, field, slider, segmented } from '../../ui.js';
import { sanitize, docCss, standaloneHtml, htmlToPdf, printHtml, PAGE_SIZES } from './_docs-htmlpdf.js';

const SAMPLE = `# Welcome to the Markdown converter

Type on the left and see the **formatted result** on the right. Export it as a *standalone HTML page* or a **PDF**.

## Features

- Headings, **bold**, *italic*, ~~strikethrough~~ and \`inline code\`
- [Links](https://example.com) and images
- Ordered and nested lists
  1. First
  2. Second
- Tables and code blocks

> Blockquotes look like this.

| Format | Supported |
| ------ | :-------: |
| HTML   | Yes       |
| PDF    | Yes       |

\`\`\`js
function hello(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

---

Your text is saved in this browser automatically.
`;

const STORE_KEY = 'ofa-md-draft';

export async function mount(root) {
  const { marked } = await import('marked');
  marked.setOptions({ gfm: true, breaks: false });

  const status = createStatus();
  const o = { page: 'a4', margin: 18, font: 'sans', name: 'document' };
  let saved = '';
  try { saved = localStorage.getItem(STORE_KEY) || ''; } catch { /* storage unavailable */ }

  const editor = h('textarea', { class: 'textarea dx-editor', spellcheck: 'false', 'aria-label': 'Markdown source', placeholder: 'Write Markdown here...', value: saved || SAMPLE });
  const article = h('article', { class: 'ofa-doc' });
  const preview = h('div', { class: 'dx-paper' }, h('style', {}, docCss()), article);
  const counter = h('span', {});

  let html = '';
  let timer = null;
  const render = () => {
    html = sanitize(marked.parse(editor.value));
    article.innerHTML = html;
    const words = (editor.value.match(/\S+/g) || []).length;
    counter.textContent = `${words} word${words === 1 ? '' : 's'}`;
    try { localStorage.setItem(STORE_KEY, editor.value); } catch { /* ignore */ }
  };
  editor.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 120); });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); editor.setRangeText('  ', editor.selectionStart, editor.selectionEnd, 'end'); editor.dispatchEvent(new Event('input')); }
  });
  render();

  const picker = dropzone({
    accept: '.md,.markdown,.mdown,.txt,text/markdown,text/plain', compact: true, label: 'Open a .md file',
    onFiles: async ([f]) => { editor.value = await f.text(); o.name = baseName(f.name); render(); status.success(`Loaded ${f.name}`); setTimeout(status.clear, 2000); },
  });

  const title = () => (article.querySelector('h1')?.textContent.trim() || o.name || 'document').slice(0, 120);
  const fileBase = () => (o.name !== 'document' ? o.name : title().replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'document');
  const ensure = () => { if (!editor.value.trim()) throw new Error('There is nothing to export yet. Write or open some Markdown first.'); };

  const pdfBtn = button('Download PDF', async () => {
    try {
      ensure();
      pdfBtn.disabled = true;
      status.busy('Creating PDF...', 0);
      const out = await htmlToPdf(html, { page: PAGE_SIZES[o.page], marginMm: o.margin, font: o.font, title: title(), onProgress: (p) => status.progress(p) });
      download(out.blob, `${fileBase()}.pdf`);
      if (out.unsupported) status.info(`PDF saved (${out.pages} pages). ${out.unsupported} character(s) like "${out.samples.join(' ')}" can't be shown with standard PDF fonts; use Print / Save as PDF to keep them.`);
      else status.success(`PDF saved (${out.pages} page${out.pages > 1 ? 's' : ''}).`);
    } catch (e) { console.error(e); status.error(errorMessage(e)); } finally { pdfBtn.disabled = false; }
  }, { iconName: 'FileDown' });
  const htmlBtn = button('Download HTML', () => {
    try { ensure(); download(new Blob([standaloneHtml(html, { title: title(), font: o.font })], { type: 'text/html;charset=utf-8' }), `${fileBase()}.html`); status.clear(); }
    catch (e) { status.error(errorMessage(e)); }
  }, { variant: 'secondary', iconName: 'FileCode' });
  const printBtn = button('Print / Save as PDF', () => {
    try { ensure(); printHtml(html, { title: title(), page: PAGE_SIZES[o.page], marginMm: o.margin, font: o.font }); } catch (e) { status.error(errorMessage(e)); }
  }, { variant: 'ghost', iconName: 'Printer' });
  const mdBtn = button('Save .md', () => download(new Blob([editor.value], { type: 'text/markdown;charset=utf-8' }), `${fileBase()}.md`), { variant: 'ghost', iconName: 'Save' });

  const settings = h('details', { class: 'card' },
    h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, 'PDF settings'),
    h('div', { class: 'grid3', style: { marginTop: '12px' } },
      field('Page size', select(Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]), o.page, (v) => { o.page = v; })),
      field('Font', segmented([['sans', 'Sans'], ['serif', 'Serif']], o.font, (v) => { o.font = v; })),
      field('Margins', slider(o.margin, { min: 5, max: 40, format: (v) => `${v} mm`, onChange: (v) => { o.margin = v; } }))));

  root.append(h('div', { class: 'dx-wrap' },
    h('div', { class: 'dx-bar' },
      h('div', { class: 'dx-bar-left' }, picker, button('Clear', () => { editor.value = ''; render(); editor.focus(); }, { variant: 'ghost', iconName: 'Eraser' }),
        button('Sample', () => { editor.value = SAMPLE; render(); }, { variant: 'ghost', iconName: 'Sparkles' })),
      h('div', { class: 'dx-bar-right' }, mdBtn, printBtn, htmlBtn, pdfBtn)),
    status.el,
    h('div', { class: 'dx-split' },
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, h('span', {}, 'Markdown'), counter), editor),
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, h('span', {}, 'Preview')), preview)),
    settings));
  // The compact picker is a block-level box; keep it inline in the toolbar.
  picker.style.marginTop = '0';

  return () => clearTimeout(timer);
}
