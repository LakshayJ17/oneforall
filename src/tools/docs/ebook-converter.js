// E-book converter: Kindle MOBI / AZW3 (KF8) and FB2 (also EPUB) → EPUB 3, PDF, single-page HTML or plain text.
// Metadata, cover, table of contents, internal links and pictures are carried over. DRM-protected books are refused.
import { h, field, input, select, segmented, checkbox, button, dropzone, results, createStatus, errorMessage, presetStore, uniqueNamer, formatBytes } from '../../ui.js';
import { safeName, presetTo, put, yieldUI } from './_files-common.js';
import { openBook, readBook, bookMeta, authorLine, writeEpub, writeHtml, writeTxt, writePdf, wordCount, FORMAT_LABEL, normLang } from './_files-ebook.js';

const FORMATS = [['epub', 'EPUB'], ['pdf', 'PDF'], ['html', 'HTML'], ['txt', 'Text']];
const ACCEPT = '.mobi,.azw3,.azw,.prc,.pdb,.fb2,.fbz,.zip,.epub,.kfx,application/x-mobipocket-ebook,application/x-fictionbook+xml,application/epub+zip';

export async function mount(root) {
  const status = createStatus();
  const o = { to: presetTo(presetStore, FORMATS.map((f) => f[0]), 'epub'), page: 'a4', fontSize: 11, images: true, title: '', author: '', language: '' };
  let books = []; // { file, book, meta, coverUrl, error }
  let lastSingle = null;
  const listBox = h('div', { class: 'stack' }); const optsBox = h('div', {}); const out = h('div', {});

  const add = async (files) => {
    status.busy('Reading...'); put(out);
    for (const [i, file] of files.entries()) {
      if (files.length > 1) status.progress(i / files.length, `Reading ${i + 1} of ${files.length}...`);
      const entry = { file };
      try {
        entry.book = await openBook(file);
        entry.meta = bookMeta(entry.book);
        try { const c = await entry.book.getCover?.(); if (c && c.size) entry.coverUrl = URL.createObjectURL(c); } catch { /* no cover */ }
      } catch (e) { entry.error = errorMessage(e); }
      books.push(entry);
      await yieldUI();
    }
    const bad = books.filter((b) => b.error).length;
    if (bad && bad === books.length) status.error(books.length === 1 ? books[0].error : 'None of these files could be opened: the reason is shown under each one.');
    else status.clear();
    render();
  };

  const convert = async () => {
    const ok = books.filter((b) => b.book);
    if (!ok.length) return;
    put(out);
    const items = []; const uniq = uniqueNamer(); const notes = [];
    try {
      for (const [i, b] of ok.entries()) {
        const step = (f, label) => status.progress((i + Math.min(1, f)) / ok.length, ok.length > 1 ? `${label} (${i + 1} of ${ok.length})...` : `${label}...`);
        step(0, 'Reading the book');
        const model = await readBook(b.book, { onProgress: (f) => step(f * 0.4, 'Reading the book') });
        const base = safeName(b.meta.title || b.file.name.replace(/\.[^.]+$/, ''), 'book');
        const single = ok.length === 1;
        const words = wordCount(model);
        if (o.to === 'epub') {
          const ov = {};
          if (single) { if (o.title.trim() && o.title.trim() !== b.meta.title) ov.title = o.title.trim(); if (o.author.trim() !== b.meta.authors.map((a) => a.name).join('; ')) ov.author = o.author.trim(); if (o.language.trim() && o.language.trim() !== b.meta.language) ov.language = o.language.trim(); }
          const r = await writeEpub(model, ov, { onProgress: (f) => step(0.4 + f * 0.6, 'Writing EPUB') });
          items.push({ name: uniq(`${base}.epub`), blob: r.blob, note: `${r.tocEntries} contents entries · ${r.images} picture${r.images === 1 ? '' : 's'} · ${words.toLocaleString()} words` });
        } else if (o.to === 'html') {
          const blob = await writeHtml(model, { images: o.images, onProgress: (f) => step(0.4 + f * 0.6, 'Writing HTML') });
          items.push({ name: uniq(`${base}.html`), blob, note: `one page · ${words.toLocaleString()} words` });
        } else if (o.to === 'txt') {
          items.push({ name: uniq(`${base}.txt`), blob: writeTxt(model), note: `${words.toLocaleString()} words` });
        } else {
          const r = await writePdf(model, { page: o.page, fontSizePt: o.fontSize, images: o.images, onProgress: (f) => step(0.4 + f * 0.6, 'Laying out PDF pages') });
          items.push({ name: uniq(`${base}.pdf`), blob: r.blob, note: `${r.pages} pages${r.bookmarks ? ` · ${r.bookmarks} bookmarks` : ''}${r.raster ? ' · pages saved as images so every letter shows' : ''}` });
          if (r.raster) notes.push(`"${b.meta.title || b.file.name}" uses letters the standard PDF fonts do not have, so its pages were saved as images (text is not selectable). EPUB or HTML keep real text.`);
        }
        await yieldUI();
      }
      status.clear();
      put(out, results(items, { title: items.length === 1 ? 'Your book is ready' : `${items.length} books ready`, zipName: `books-${o.to}.zip` }), notes.map((n) => h('p', { class: 'note' }, n)));
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { status.error(errorMessage(e)); }
  };

  function card(b, i) {
    const m = b.meta;
    return h('div', { class: 'fx-book-card' },
      b.coverUrl ? h('img', { src: b.coverUrl, alt: '' }) : h('div', { class: 'fx-book-nocover', 'aria-hidden': 'true' }),
      h('div', { class: 'fx-grow' },
        h('strong', {}, (m && m.title) || b.file.name),
        m && authorLine(m) ? h('div', {}, authorLine(m)) : null,
        h('div', { class: 'small muted' }, [b.book ? FORMAT_LABEL[b.book.ofaFormat] : null, formatBytes(b.file.size), b.book ? `${b.book.sections.length} section${b.book.sections.length === 1 ? '' : 's'}` : null, b.book?.toc?.length ? `${b.book.toc.length} chapters in contents` : null, m?.language || null].filter(Boolean).join(' · ')),
        b.error ? h('p', { class: 'note warn' }, b.error) : null),
      button('', () => { if (b.coverUrl) URL.revokeObjectURL(b.coverUrl); books.splice(i, 1); put(out); render(); }, { variant: 'ghost', iconName: 'X', 'aria-label': `Remove ${b.file.name}` }));
  }

  function render() {
    const ok = books.filter((b) => b.book);
    startBox.hidden = books.length > 0;
    put(listBox, books.map(card), books.length ? dropzone({ accept: ACCEPT, multiple: true, compact: true, label: 'Add more books', onFiles: add }) : null);
    if (!ok.length) { put(optsBox); return; }
    const single = ok.length === 1 ? ok[0] : null;
    if (single && single !== lastSingle) { lastSingle = single; o.title = single.meta.title; o.author = single.meta.authors.map((a) => a.name).join('; '); o.language = single.meta.language; }
    const fmtOpts = [];
    if (o.to === 'pdf') {
      fmtOpts.push(h('div', { class: 'grid2' },
        field('Page size', select([['a4', 'A4'], ['letter', 'US Letter'], ['a5', 'A5 (book-sized)']], o.page, (v) => { o.page = v; })),
        field('Text size', select([[9, '9 pt'], [10, '10 pt'], [11, '11 pt'], [12, '12 pt'], [14, '14 pt (large print)']].map(([v, l]) => [String(v), l]), String(o.fontSize), (v) => { o.fontSize = +v; }))));
    }
    if (o.to === 'pdf' || o.to === 'html') fmtOpts.push(checkbox('Include the cover and pictures', o.images, (v) => { o.images = v; }));
    if (o.to === 'epub' && single) {
      fmtOpts.push(h('div', { class: 'grid2' },
        field('Title', input({ value: o.title, oninput: (e) => { o.title = e.target.value; } })),
        field('Author(s)', input({ value: o.author, placeholder: 'Separate several with ;', oninput: (e) => { o.author = e.target.value; } }))),
      field('Language code', input({ value: o.language, placeholder: 'e.g. en, ru, pt-BR', 'aria-label': 'Language code', oninput: (e) => { o.language = e.target.value; } }), normLang(o.language) === 'und' ? 'Not set in the book: add one (like "en") so readers pick the right hyphenation and voice.' : null));
    }
    const hint = { epub: 'EPUB 3 with an EPUB 2 contents file, so it works on Kobo, Apple Books, Google Play Books, PocketBook and in Send to Kindle.', pdf: 'Each chapter starts on a new page; the contents become PDF bookmarks.', html: 'One web page with the contents at the top and pictures built in. Opens in any browser.', txt: 'Plain UTF-8 text, paragraphs separated by blank lines. Pictures and formatting are left out.' }[o.to];
    put(optsBox, h('div', { class: 'fx-panel stack' },
      field('Convert to', segmented(FORMATS, o.to, (v) => { o.to = v; put(out); render(); })),
      h('p', { class: 'small muted' }, hint),
      fmtOpts,
      h('div', {}, button(ok.length > 1 ? `Convert ${ok.length} books` : `Convert to ${FORMATS.find((f) => f[0] === o.to)[1]}`, convert, { iconName: 'RefreshCw' }))));
  }

  const startBox = h('div', {});
  const dz = dropzone({ accept: ACCEPT, multiple: true, label: 'Drop Kindle (MOBI, AZW3) or FB2 books', hint: 'Also EPUB, for PDF, HTML or text. DRM-protected books cannot be converted. Everything happens in your browser.', onFiles: add });
  startBox.append(dz);
  put(root, h('div', { class: 'fx-wrap stack' }, startBox, listBox, optsBox, status.el, out));
}
