import './_docs.css';
import { h, icon, dropzone, segmented, button, createStatus, errorMessage, download, baseName, formatBytes, zipFiles } from '../../ui.js';
import { standaloneHtml, docCss } from './_docs-htmlpdf.js';
import { docxToHtml, docxToText } from './_docs-word.js';
import { htmlToMarkdown, dataUriToBlob } from './_docs-md.js';

export async function mount(root) {
  const wrap = h('div', { class: 'dx-wrap' });
  root.append(wrap);
  const status = createStatus();
  const drop = dropzone({
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Choose a Word document', hint: '.docx files', onFiles: (f) => load(f[0]),
  });
  wrap.append(drop, status.el);

  async function load(file) {
    status.busy(`Converting ${file.name}...`);
    try {
      const [{ html, messages }, text] = await Promise.all([docxToHtml(file), docxToText(file)]);
      status.clear();
      show(file, html, text, messages);
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    }
  }

  function show(file, html, text, messages) {
    const name = baseName(file.name);
    // Markdown with images as separate files (data URIs would make the .md unreadable).
    const images = [];
    const md = htmlToMarkdown(html, {
      image: (img, i) => {
        const d = dataUriToBlob(img.getAttribute('src') || '');
        if (!d) return img.getAttribute('src') || '';
        const fn = `images/image${i + 1}.${d.ext}`;
        images.push({ name: fn, blob: d.blob });
        return fn;
      },
    });
    const fullHtml = standaloneHtml(html, { title: name });
    const outputs = {
      preview: null,
      html: { label: 'HTML', text: fullHtml, file: `${name}.html`, type: 'text/html' },
      md: { label: 'Markdown', text: md, file: `${name}.md`, type: 'text/markdown' },
      txt: { label: 'Plain text', text: text.replace(/\n{3,}/g, '\n\n').trim() + '\n', file: `${name}.txt`, type: 'text/plain' },
    };
    let tab = 'preview';
    const view = h('div', { class: 'dx-view' });
    const copyBtn = button('Copy', async () => {
      const o = outputs[tab === 'preview' ? 'html' : tab];
      try { await navigator.clipboard.writeText(o.text); copyBtn.lastChild.textContent = 'Copied!'; }
      catch { copyBtn.lastChild.textContent = 'Copy failed'; }
      setTimeout(() => { copyBtn.lastChild.textContent = 'Copy'; }, 1500);
    }, { variant: 'secondary', iconName: 'Copy' });
    const dlBtn = button('Download', async () => {
      const key = tab === 'preview' ? 'html' : tab;
      const o = outputs[key];
      if (key === 'md' && images.length) {
        download(await zipFiles([{ name: o.file, blob: new Blob([o.text], { type: o.type }) }, ...images]), `${name}-markdown.zip`);
      } else download(new Blob([o.text], { type: `${o.type};charset=utf-8` }), o.file);
    }, { variant: 'primary', iconName: 'Download' });
    const dlNote = h('span', { class: 'small muted' });

    function render() {
      if (tab === 'preview') {
        const paper = h('div', { class: 'dx-paper' }, h('style', {}, docCss()), h('article', { class: 'ofa-doc', html }));
        view.replaceChildren(paper);
      } else {
        view.replaceChildren(h('textarea', { class: 'textarea dx-code', readonly: true, spellcheck: 'false', 'aria-label': outputs[tab].label, value: outputs[tab].text }));
      }
      const key = tab === 'preview' ? 'html' : tab;
      dlBtn.lastChild.textContent = key === 'md' && images.length ? 'Download .zip (with images)' : `Download .${outputs[key].file.split('.').pop()}`;
      dlNote.textContent = formatBytes(new Blob([outputs[key].text]).size);
    }

    const warn = messages.filter((m) => m.type === 'warning' || m.type === 'error');
    wrap.replaceChildren(
      h('div', { class: 'dx-bar' },
        h('div', { class: 'dx-file' }, icon('FileType', 20), h('span', { class: 'dx-fname', title: file.name }, file.name), h('span', { class: 'dx-fmeta' }, formatBytes(file.size))),
        button('Convert another file', () => { wrap.replaceChildren(drop, status.el); }, { variant: 'ghost', iconName: 'RefreshCw' })),
      h('div', { class: 'dx-bar' },
        segmented([['preview', 'Preview'], ['html', 'HTML'], ['md', 'Markdown'], ['txt', 'Plain text']], tab, (v) => { tab = v; render(); }),
        h('div', { class: 'dx-bar-right' }, dlNote, copyBtn, dlBtn)),
      view,
      warn.length ? h('details', { class: 'dx-msgs' }, h('summary', {}, `${warn.length} conversion note${warn.length > 1 ? 's' : ''}`),
        h('ul', {}, [...new Set(warn.map((m) => m.message))].slice(0, 20).map((m) => h('li', {}, m)))) : null,
      status.el);
    status.clear();
    render();
  }
}
