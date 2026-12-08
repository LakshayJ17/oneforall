import './_docs.css';
import './_docs2.css';
import { h, button, select, createStatus, errorMessage, download, field, segmented, input, dropzone, checkbox } from '../../ui.js';
import { docCss } from './_docs-htmlpdf.js';
import { sanitizeKeepStyle } from './_docs2-docui.js';
import { textToHtml } from './_docs2-html2docx.js';
import { readTextFile, blobToDataURL, esc } from './_docs2-common.js';
import { buildEpub, splitChapters, generateCover, EPUB_LANGS } from './_docs2-epubw.js';

const SAMPLE = `# Chapter One: The Beginning

It was a bright cold day in April. This book was written in **Markdown** and turned into an *EPUB*.

## A small section

- Chapters are split at each top-level heading
- A table of contents is built automatically

# Chapter Two: The Middle

> "Every story has a middle."

| Item | Value |
| ---- | ----: |
| One  | 1     |
| Two  | 2     |

# Chapter Three: The End

Thanks for reading!
`;

export async function mount(root) {
  const { marked } = await import('marked');
  const status = createStatus();
  const o = { mode: 'md', split: 1, title: 'My Book', author: '', language: 'en', publisher: '', description: '', autoCover: true, cover: null };
  const images = new Map(); // placeholder name → data URL

  const editor = h('textarea', { class: 'textarea dx-editor', spellcheck: 'false', 'aria-label': 'Book text', value: SAMPLE });
  const chapterList = h('ol', { class: 'd2-toc' });
  const summary = h('p', { class: 'muted small' });
  const article = h('article', { class: 'ofa-doc' });
  const preview = h('div', { class: 'dx-paper' }, h('style', {}, docCss({ font: 'serif' })), article);
  const coverPrev = h('div', { class: 'd2-cover-prev' });

  const toHtml = () => {
    const v = editor.value;
    let html;
    if (o.mode === 'md') html = marked.parse(v, { gfm: true });
    else if (o.mode === 'html') html = v;
    else {
      // Plain text: lines like "Chapter 3", "Part II", "Prologue" become chapter headings.
      html = textToHtml(v).replace(/<p>((?:chapter|part|book|prologue|epilogue|introduction|preface|afterword|appendix)\b[^<]{0,80})<\/p>/gi, '<h1>$1</h1>');
    }
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    for (const img of tpl.content.querySelectorAll('img')) {
      const key = decodeURIComponent((img.getAttribute('src') || '').split('/').pop());
      if (images.has(key)) img.setAttribute('src', images.get(key));
    }
    return sanitizeKeepStyle(tpl.innerHTML);
  };
  let chapters = [];
  const render = () => {
    const html = toHtml();
    article.innerHTML = html;
    chapters = splitChapters(html, o.split);
    chapterList.replaceChildren(...chapters.map((c) => h('li', {}, `${c.title} `, h('span', { class: 'muted small' }, `· ${c.words.toLocaleString()} words`))));
    const words = chapters.reduce((a, c) => a + c.words, 0);
    summary.textContent = `${chapters.length} chapter${chapters.length === 1 ? '' : 's'} · ${words.toLocaleString()} words`;
  };
  let timer = null;
  editor.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 200); });

  const setMode = (mode) => {
    o.mode = mode;
    modeSeg.querySelectorAll('.seg').forEach((b, i) => { const on = ['md', 'html', 'text'][i] === mode; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)); });
  };
  const modeSeg = segmented([['md', 'Markdown'], ['html', 'HTML'], ['text', 'Plain text']], o.mode, (v) => { o.mode = v; render(); });
  const titleIn = input({ value: o.title, oninput: (e) => { o.title = e.target.value; refreshCover(); }, 'aria-label': 'Title' });
  const authorIn = input({ value: o.author, placeholder: 'Author name', oninput: (e) => { o.author = e.target.value; refreshCover(); }, 'aria-label': 'Author' });

  // Replace embedded images with short names so the editor stays readable.
  const stashImages = (html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    for (const img of tpl.content.querySelectorAll('img')) {
      const src = img.getAttribute('src') || '';
      if (!src.startsWith('data:')) continue;
      const ext = (/^data:image\/(\w+)/.exec(src) || [, 'png'])[1].replace('jpeg', 'jpg');
      const key = `image-${images.size + 1}.${ext}`;
      images.set(key, src);
      img.setAttribute('src', key);
    }
    return tpl.innerHTML.replace(/(<\/(p|h[1-6]|ul|ol|li|table|tr|blockquote|pre|div)>)/g, '$1\n');
  };

  const fileDrop = dropzone({
    accept: '.docx,.odt,.fodt,.rtf,.md,.markdown,.txt,.text,.html,.htm', compact: true,
    label: 'Open a Word, ODT, RTF, Markdown, HTML or text file',
    onFiles: async ([f]) => {
      status.busy(`Reading ${f.name}...`);
      try {
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (ext === 'docx') {
          const { docxToHtml } = await import('./_docs-word.js');
          editor.value = stashImages((await docxToHtml(f)).html); setMode('html');
        } else if (ext === 'odt' || ext === 'fodt') {
          const { parseOdt } = await import('./_docs2-odt.js');
          const d = await parseOdt(f); editor.value = stashImages(d.html); setMode('html');
          if (d.title) { o.title = d.title; titleIn.value = d.title; }
        } else if (ext === 'rtf') {
          const { parseRtf } = await import('./_docs2-rtf.js');
          const d = parseRtf(new TextDecoder('windows-1252').decode(await f.arrayBuffer())); editor.value = stashImages(d.html); setMode('html');
          if (d.title) { o.title = d.title; titleIn.value = d.title; }
        } else {
          editor.value = await readTextFile(f);
          setMode(/\.html?$/i.test(f.name) ? 'html' : /\.(txt|text)$/i.test(f.name) ? 'text' : 'md');
        }
        if (!o.title || o.title === 'My Book') { o.title = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); titleIn.value = o.title; }
        render(); refreshCover(); status.clear();
      } catch (e) { console.warn(e); status.error(errorMessage(e)); }
    },
  });
  const imgDrop = dropzone({
    accept: 'image/png,image/jpeg,image/gif,image/webp,.png,.jpg,.jpeg,.gif,.webp', multiple: true, compact: true, label: 'Insert images',
    onFiles: async (files) => {
      for (const f of files) {
        const key = f.name.replace(/[\s()[\]<>"']/g, '_');
        images.set(key, await blobToDataURL(f));
        const pos = editor.selectionEnd ?? editor.value.length;
        const snippet = o.mode === 'md' ? `\n\n![${f.name.replace(/\.[^.]+$/, '')}](${key})\n\n` : o.mode === 'html' ? `\n<p><img src="${esc(key)}" alt=""></p>\n` : '';
        if (snippet) editor.value = editor.value.slice(0, pos) + snippet + editor.value.slice(pos);
      }
      if (o.mode === 'text') status.info('Images can only be inserted in Markdown or HTML mode.');
      render();
    },
  });

  let coverUrl = null;
  const showCover = (blob) => {
    if (coverUrl) URL.revokeObjectURL(coverUrl);
    coverUrl = blob ? URL.createObjectURL(blob) : null;
    coverPrev.replaceChildren(...(coverUrl ? [h('img', { src: coverUrl, alt: 'Cover preview' })] : [h('span', { class: 'muted small' }, 'No cover')]));
  };
  let coverTimer = null;
  const refreshCover = () => {
    if (o.cover) return;
    clearTimeout(coverTimer);
    coverTimer = setTimeout(async () => { showCover(o.autoCover ? await generateCover(o.title, o.author) : null); }, 250);
  };
  const removeCoverBtn = button('Remove cover image', () => { o.cover = null; removeCoverBtn.hidden = true; refreshCover(); }, { variant: 'ghost', iconName: 'X' });
  removeCoverBtn.hidden = true;
  const coverDrop = dropzone({
    accept: 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif', compact: true, label: 'Cover image (optional)',
    onFiles: ([f]) => { o.cover = f; removeCoverBtn.hidden = false; showCover(f); },
  });

  const buildBtn = button('Create EPUB', async () => {
    buildBtn.disabled = true;
    try {
      clearTimeout(timer); render();
      if (!chapters.length) throw new Error('There is no text to put in the book yet.');
      if (!o.title.trim()) throw new Error('Please give the book a title.');
      status.busy('Building EPUB...');
      const cover = o.cover || (o.autoCover ? await generateCover(o.title, o.author) : null);
      const blob = await buildEpub(chapters, { title: o.title, author: o.author, language: o.language, publisher: o.publisher, description: o.description, cover }, { onProgress: (p) => status.progress(p, 'Building EPUB...') });
      const name = `${o.title.trim().replace(/[\\/:*?"<>|]+/g, '').slice(0, 80) || 'book'}.epub`;
      download(blob, name);
      status.success(`Saved ${name} (${chapters.length} chapter${chapters.length === 1 ? '' : 's'}).`);
    } catch (e) { console.warn(e); status.error(errorMessage(e)); } finally { buildBtn.disabled = false; }
  }, { iconName: 'BookPlus', class: 'btn btn-primary btn-lg' });

  root.append(h('div', { class: 'dx-wrap' },
    h('div', { class: 'dx-bar' }, h('div', { class: 'dx-bar-left' }, modeSeg), h('div', { class: 'dx-bar-right' }, summary)),
    h('div', { class: 'grid2' }, fileDrop, imgDrop),
    h('div', { class: 'dx-split' },
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, 'Book text'), editor),
      h('div', { class: 'dx-pane' }, h('div', { class: 'dx-pane-head' }, 'Preview'), preview)),
    h('div', { class: 'd2-grid' },
      h('div', { class: 'card stack' },
        h('h3', {}, 'Book details'),
        h('div', { class: 'grid2' }, field('Title', titleIn), field('Author', authorIn)),
        h('div', { class: 'grid2' },
          field('Language', select(EPUB_LANGS, o.language, (v) => { o.language = v; })),
          field('Publisher (optional)', input({ value: '', oninput: (e) => { o.publisher = e.target.value; }, 'aria-label': 'Publisher' }))),
        field('Description (optional)', h('textarea', { class: 'textarea', rows: 3, oninput: (e) => { o.description = e.target.value; }, 'aria-label': 'Description' })),
        field('Start a new chapter at', select([[1, 'Each Heading 1'], [2, 'Each Heading 1 and Heading 2'], [0, 'Never (one chapter)']], o.split, (v) => { o.split = +v; render(); })),
        h('div', { class: 'run-row' }, buildBtn),
        status.el),
      h('div', { class: 'd2-panel' },
        h('h3', {}, 'Cover'),
        coverPrev,
        coverDrop, removeCoverBtn,
        checkbox('Generate a cover from the title when no image is given', o.autoCover, (v) => { o.autoCover = v; refreshCover(); }),
        h('h3', {}, 'Chapters'),
        chapterList))));
  render();
  refreshCover();
  return () => { clearTimeout(timer); clearTimeout(coverTimer); if (coverUrl) URL.revokeObjectURL(coverUrl); };
}
