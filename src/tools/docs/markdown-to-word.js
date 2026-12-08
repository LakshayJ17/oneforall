import './_docs.css';
import './_docs2.css';
import { h, button, select, createStatus, errorMessage, download, field, slider, segmented, input, dropzone } from '../../ui.js';
import { sanitize, docCss } from './_docs-htmlpdf.js';
import { htmlToDocx, textToHtml, DOCX_PAGES, DOCX_FONTS } from './_docs2-html2docx.js';
import { readTextFile, blobToDataURL } from './_docs2-common.js';

const SAMPLE = `# Project Report

This document was written in **Markdown** and exported to *Word*.

## Highlights

- Revenue grew by **24%**
- Two new markets
  - Europe
  - Asia-Pacific
- Customer satisfaction at an all-time high

1. Plan
2. Build
3. Ship

> "Simplicity is the ultimate sophistication."

| Quarter | Revenue | Growth |
| ------- | ------: | -----: |
| Q1      | $1.2M   | 8%     |
| Q2      | $1.5M   | 25%    |

\`\`\`
npm run build
\`\`\`

Visit [our website](https://example.com) for details.

---

Thank you!
`;

export async function mount(root) {
  const { marked } = await import('marked');
  marked.setOptions({ gfm: true, breaks: false });
  const status = createStatus();
  const o = { mode: 'md', page: 'a4', orient: 'portrait', margin: 25, font: 'Calibri', size: 11, name: 'document' };
  const images = new Map(); // name → data URL

  const editor = h('textarea', { class: 'textarea dx-editor', spellcheck: 'false', 'aria-label': 'Source text', value: SAMPLE });
  const article = h('article', { class: 'ofa-doc' });
  const preview = h('div', { class: 'dx-paper' }, h('style', {}, docCss({ font: 'sans' })), article);
  const counter = h('span', {});
  let html = '';

  const resolveImages = (src) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = src;
    for (const img of tpl.content.querySelectorAll('img')) {
      const s = img.getAttribute('src') || '';
      const key = decodeURIComponent(s.split('/').pop());
      if (images.has(key)) img.setAttribute('src', images.get(key));
    }
    return tpl.innerHTML;
  };

  const toHtml = () => {
    const v = editor.value;
    if (o.mode === 'md') return marked.parse(v);
    if (o.mode === 'html') return v;
    return textToHtml(v);
  };
  const render = () => {
    html = sanitize(resolveImages(toHtml()));
    article.innerHTML = html;
    const words = (editor.value.match(/\S+/g) || []).length;
    counter.textContent = `${words} word${words === 1 ? '' : 's'}`;
  };
  let timer = null;
  editor.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 150); });

  const nameInput = input({ value: o.name, oninput: (e) => { o.name = e.target.value.trim() || 'document'; }, 'aria-label': 'File name' });
  const modeSeg = segmented([['md', 'Markdown'], ['html', 'HTML'], ['text', 'Plain text']], o.mode, (v) => { o.mode = v; render(); });

  const fileDrop = dropzone({
    accept: '.md,.markdown,.mdown,.txt,.text,.html,.htm,text/markdown,text/plain,text/html', compact: true, label: 'Open a .md, .html or .txt file',
    onFiles: async ([f]) => {
      try {
        editor.value = await readTextFile(f);
        o.name = f.name.replace(/\.[^.]+$/, '') || 'document';
        nameInput.value = o.name;
        const mode = /\.html?$/i.test(f.name) ? 'html' : /\.(txt|text)$/i.test(f.name) ? 'text' : 'md';
        o.mode = mode;
        modeSeg.querySelectorAll('.seg').forEach((b, i) => { const on = ['md', 'html', 'text'][i] === mode; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); });
        render();
        status.clear();
      } catch (e) { status.error(errorMessage(e)); }
    },
  });
  const imgDrop = dropzone({
    accept: 'image/png,image/jpeg,image/gif,image/webp,image/bmp,.png,.jpg,.jpeg,.gif,.webp,.bmp', multiple: true, compact: true, label: 'Insert images',
    onFiles: async (files) => {
      for (const f of files) {
        const key = f.name.replace(/[\s()[\]]/g, '_');
        images.set(key, await blobToDataURL(f));
        const pos = editor.selectionEnd ?? editor.value.length;
        const snippet = o.mode === 'md' ? `\n![${f.name.replace(/\.[^.]+$/, '')}](${key})\n` : o.mode === 'html' ? `\n<p><img src="${key}" alt="${f.name.replace(/"/g, '')}"></p>\n` : '';
        if (snippet) editor.value = editor.value.slice(0, pos) + snippet + editor.value.slice(pos);
      }
      if (o.mode === 'text') status.info('Images can only be inserted in Markdown or HTML mode.');
      render();
    },
  });

  const exportBtn = button('Download .docx', async () => {
    exportBtn.disabled = true;
    status.busy('Building Word document...');
    try {
      clearTimeout(timer);
      render();
      if (!html.trim()) throw new Error('There is nothing to export yet.');
      const blob = await htmlToDocx(html, { page: o.page, landscape: o.orient === 'landscape', marginMm: o.margin, font: o.font, sizePt: o.size, title: o.name });
      download(blob, `${o.name}.docx`);
      status.success(`Saved ${o.name}.docx`);
    } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { exportBtn.disabled = false; }
  }, { iconName: 'Download', class: 'btn btn-primary btn-lg' });

  root.append(h('div', { class: 'dx-wrap' },
    h('div', { class: 'dx-bar' }, h('div', { class: 'dx-bar-left' }, modeSeg), h('div', { class: 'dx-bar-right' }, counter)),
    h('div', { class: 'grid2' }, fileDrop, imgDrop),
    h('div', { class: 'dx-split' },
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, 'Source'), editor),
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, 'Preview'), preview)),
    h('div', { class: 'card stack' },
      h('div', { class: 'grid3' },
        field('File name', nameInput),
        field('Page size', select(Object.entries(DOCX_PAGES).map(([k, v]) => [k, v.label]), o.page, (v) => { o.page = v; })),
        field('Orientation', segmented([['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }))),
      h('div', { class: 'grid3' },
        field('Font', select(DOCX_FONTS, o.font, (v) => { o.font = v; })),
        field('Font size', select([9, 10, 10.5, 11, 12, 13, 14, 16].map((n) => [n, `${n} pt`]), o.size, (v) => { o.size = +v; })),
        field('Margins', slider(o.margin, { min: 10, max: 40, step: 1, format: (v) => `${v} mm`, onChange: (v) => { o.margin = v; } }))),
      h('div', { class: 'run-row' }, exportBtn),
      status.el)));
  render();
  return () => clearTimeout(timer);
}
