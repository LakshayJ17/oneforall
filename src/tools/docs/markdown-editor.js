import './_edit.css';
import { h, button, icon, createStatus, errorMessage, download, baseName, segmented } from '../../ui.js';
import { docCss, standaloneHtml, htmlToPdf, PAGE_SIZES } from './_docs-htmlpdf.js';
import { sanitizeMd, renderWithLines, highlightCode, insertText, wrapInline, toggleLines, cycleHeading, insertBlock, codeBlock, link, table, continueList, indent, stats } from './_edit-md.js';

const STORE = 'ofa-md-editor-v1';
const MD_ACCEPT = '.md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain';

const WELCOME = `# Welcome to the Markdown editor

Write on the left, see the result on the right. Everything is **saved in this browser** as you type, and you can keep several documents in the list.

## Formatting

- **Bold** (Ctrl+B), *italic* (Ctrl+I), ~~strikethrough~~ and \`inline code\`
- [Links](https://example.com) with Ctrl+K
- Lists continue when you press Enter

### Task list

- [x] Write the first draft
- [ ] Review it
- [ ] Export as PDF or Word

> Tip: drop a .md file anywhere on the editor to open it.

| Shortcut | Action |
| -------- | ------ |
| Ctrl+B   | Bold   |
| Ctrl+I   | Italic |
| Ctrl+K   | Link   |

\`\`\`js
// Code blocks get simple highlighting
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

---

Export with the buttons above: Markdown, HTML, PDF or Word (.docx).
`;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const safeFile = (s) => String(s || 'document').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 80) || 'document';

function loadStore() {
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (j && Array.isArray(j.docs) && j.docs.length && j.docs.every((d) => d && typeof d.id === 'string' && typeof d.text === 'string')) return j;
  } catch { /* corrupt or unavailable */ }
  return null;
}

function relTime(t) {
  const d = Date.now() - t;
  if (d < 60_000) return 'now';
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h`;
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export async function mount(root) {
  const { marked } = await import('marked');
  marked.setOptions({ gfm: true, breaks: false });

  const status = createStatus();
  let store = loadStore() || { docs: [{ id: uid(), name: 'Welcome', text: WELCOME, updated: Date.now() }], active: null };
  if (!store.docs.some((d) => d.id === store.active)) store.active = store.docs[0].id;
  let saveTimer = 0, renderTimer = 0, storageOk = true;
  let lastDeleted = null;
  let placeholderId = null; // empty doc created when the last one was deleted
  const doc = () => store.docs.find((d) => d.id === store.active);

  /* ---------------- DOM ---------------- */
  const src = h('textarea', { class: 'ed-src', spellcheck: 'true', 'aria-label': 'Markdown source', placeholder: 'Start writing Markdown...' });
  const article = h('article', { class: 'ofa-doc' });
  const prev = h('div', { class: 'ed-prev', 'aria-label': 'Preview' }, h('style', {}, docCss()), article);
  const count = h('span', {});
  const saved = h('span', { class: 'ed-saved' });
  const docList = h('div', { class: 'ed-doc-items' });
  const fileInput = h('input', { type: 'file', accept: MD_ACCEPT, multiple: true, hidden: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; openFiles(fs); } });

  const tb = (iconName, title, fn, label) => h('button', { type: 'button', class: 'ed-tbb', title, 'aria-label': title,
    onmousedown: (e) => e.preventDefault(), // keep the textarea selection
    onclick: () => { fn(); } }, label ? h('span', {}, label) : icon(iconName, 17));
  const toolbar = h('div', { class: 'ed-tb', role: 'toolbar', 'aria-label': 'Formatting' },
    tb('Bold', 'Bold (Ctrl+B)', () => wrapInline(src, '**', '**', 'bold text')),
    tb('Italic', 'Italic (Ctrl+I)', () => wrapInline(src, '*', '*', 'italic text')),
    tb('Strikethrough', 'Strikethrough', () => wrapInline(src, '~~', '~~', 'text')),
    tb('Heading', 'Heading (cycles H1 → H2 → H3 → text)', () => cycleHeading(src)),
    h('span', { class: 'ed-sep' }),
    tb('Link', 'Link (Ctrl+K)', () => link(src)),
    tb('Image', 'Image', () => link(src, true)),
    tb('Code', 'Inline code', () => wrapInline(src, '`', '`', 'code')),
    tb('SquareCode', 'Code block', () => codeBlock(src)),
    tb('TextQuote', 'Quote', () => toggleLines(src, 'quote')),
    h('span', { class: 'ed-sep' }),
    tb('List', 'Bulleted list', () => toggleLines(src, 'ul')),
    tb('ListOrdered', 'Numbered list', () => toggleLines(src, 'ol')),
    tb('ListTodo', 'Task list', () => toggleLines(src, 'task')),
    tb('Table', 'Insert table', () => table(src)),
    tb('Minus', 'Horizontal rule', () => insertBlock(src, '---')),
    h('span', { class: 'ed-sep' }),
    tb('FolderOpen', 'Open .md files', () => fileInput.click()),
    h('span', { class: 'ed-push' }),
    segmented([['src', 'Write'], ['split', 'Split'], ['prev', 'Preview']], 'split', (v) => {
      split.classList.toggle('only-src', v === 'src');
      split.classList.toggle('only-prev', v === 'prev');
    }),
    fileInput);

  const exportBar = h('div', { class: 'ed-bar' },
    h('div', { class: 'ed-title' }, icon('NotebookPen', 18), h('span', { class: 'ed-docname' }, '')),
    h('span', { class: 'ed-push' }),
    button('.md', () => exportMd(), { variant: 'secondary', iconName: 'FileText', title: 'Download Markdown' }),
    button('.html', () => exportHtml(), { variant: 'secondary', iconName: 'FileCode', title: 'Download a standalone HTML page' }),
    button('.pdf', (e) => exportPdf(e.currentTarget), { variant: 'secondary', iconName: 'FileDown', title: 'Download PDF' }),
    button('.docx', (e) => exportDocx(e.currentTarget), { iconName: 'FileType', title: 'Download Word document' }));
  const docName = exportBar.querySelector('.ed-docname');

  const split = h('div', { class: 'ed-split' },
    h('div', { class: 'ed-pane' }, h('div', { class: 'ed-pane-head' }, h('span', {}, 'Markdown'), count), src),
    h('div', { class: 'ed-pane' }, h('div', { class: 'ed-pane-head' }, h('span', {}, 'Preview')), prev));

  const sidebar = h('aside', { class: 'ed-docs', 'aria-label': 'Documents' },
    h('div', { class: 'ed-docs-head' }, h('span', {}, 'Documents'),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm ed-ibtn', title: 'New document', 'aria-label': 'New document', onclick: () => newDoc() }, icon('Plus', 16))),
    docList);
  const restoreBar = h('div', { class: 'status', hidden: true, 'data-kind': 'info' });

  const main = h('div', { class: 'ed-md-main' }, exportBar, toolbar, status.el, restoreBar, split,
    h('div', { class: 'ed-md-foot' }, h('span', {}, 'Saved in this browser only. Clearing site data removes these documents; export to keep a copy.'), saved));
  const wrap = h('div', { class: 'ed-md' }, sidebar, main);
  root.append(wrap);

  /* ---------------- storage ---------------- */
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(STORE, JSON.stringify(store));
      storageOk = true;
      saved.replaceChildren(icon('Check', 14), 'Saved');
    } catch (e) {
      storageOk = false;
      saved.replaceChildren(icon('TriangleAlert', 14), 'Not saved');
      status.error(/quota/i.test(String(e && (e.name || e.message))) ? 'Browser storage is full, so changes are not being saved. Export your document or delete old ones.' : 'This browser blocks local storage, so changes are not saved. Export your document to keep it.');
    }
  }
  function schedulePersist() {
    saved.textContent = 'Saving...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 400);
  }

  /* ---------------- documents ---------------- */
  function renderDocs() {
    const items = [...store.docs].sort((a, b) => b.updated - a.updated).map((d) => {
      const row = h('div', { class: `ed-doc${d.id === store.active ? ' on' : ''}`, role: 'button', tabindex: 0, title: d.name,
        onclick: () => switchDoc(d.id),
        onkeydown: (e) => { if (e.key === 'Enter' && e.target === row) switchDoc(d.id); } },
      icon('FileText', 15),
      h('span', { class: 'ed-doc-name' }, d.name),
      h('span', { class: 'ed-doc-date' }, relTime(d.updated)),
      h('span', { class: 'ed-doc-act' },
        h('button', { type: 'button', title: 'Rename', 'aria-label': `Rename ${d.name}`, onclick: (e) => { e.stopPropagation(); renameDoc(row, d); } }, icon('Pencil', 14)),
        h('button', { type: 'button', title: 'Delete', 'aria-label': `Delete ${d.name}`, onclick: (e) => { e.stopPropagation(); deleteDoc(d.id); } }, icon('Trash2', 14))));
      return row;
    });
    docList.replaceChildren(...items);
    docName.textContent = doc().name;
  }

  function switchDoc(id) {
    if (id === store.active) return;
    flush();
    store.active = id;
    src.value = doc().text;
    src.scrollTop = 0;
    prev.scrollTop = 0;
    persist();
    renderDocs();
    render();
  }

  function uniqueName(base) {
    const names = new Set(store.docs.map((d) => d.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    for (let i = 2; ; i++) if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
  }

  function newDoc(name = 'Untitled', text = '') {
    flush();
    const d = { id: uid(), name: uniqueName(name), text, updated: Date.now() };
    store.docs.push(d);
    store.active = d.id;
    src.value = text;
    persist();
    renderDocs();
    render();
    src.focus();
    return d;
  }

  function renameDoc(row, d) {
    const inp = h('input', { value: d.name, maxlength: 120, 'aria-label': 'Document name' });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (ok && v && v !== d.name) { d.name = v.slice(0, 120); d.updated = Date.now(); persist(); }
      renderDocs();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
    row.replaceChildren(icon('FileText', 15), inp);
    inp.focus();
    inp.select();
  }

  function deleteDoc(id) {
    flush();
    const i = store.docs.findIndex((d) => d.id === id);
    if (i < 0) return;
    const [d] = store.docs.splice(i, 1);
    lastDeleted = d;
    placeholderId = null;
    if (!store.docs.length) { placeholderId = uid(); store.docs.push({ id: placeholderId, name: 'Untitled', text: '', updated: Date.now() }); }
    if (store.active === id) { store.active = [...store.docs].sort((a, b) => b.updated - a.updated)[0].id; src.value = doc().text; render(); }
    persist();
    renderDocs();
    restoreBar.replaceChildren(h('div', { class: 'status-msg', style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
      `Deleted "${d.name}".`, button('Undo', () => restoreDeleted(), { variant: 'secondary', class: 'btn btn-secondary btn-sm' })));
    restoreBar.hidden = false;
  }

  function restoreDeleted() {
    if (!lastDeleted) return;
    flush();
    store.docs = store.docs.filter((d) => !(d.id === placeholderId && !d.text));
    placeholderId = null;
    store.docs.push(lastDeleted);
    store.active = lastDeleted.id;
    src.value = lastDeleted.text;
    lastDeleted = null;
    restoreBar.hidden = true;
    persist();
    renderDocs();
    render();
  }

  /** Copy the textarea into the active document (if changed). */
  function flush() {
    const d = doc();
    if (d && d.text !== src.value) { d.text = src.value; d.updated = Date.now(); }
    if (saveTimer) persist();
  }

  async function openFiles(files) {
    const ok = files.filter((f) => /\.(md|markdown|mdown|mkd|txt)$/i.test(f.name) || /^text\//.test(f.type));
    if (!ok.length) { status.error('Only Markdown or plain-text files (.md, .markdown, .txt) can be opened.'); return; }
    try {
      for (const f of ok) {
        if (f.size > 5 * 1024 * 1024) throw new Error(`"${f.name}" is larger than 5 MB.`);
        newDoc(baseName(f.name), (await f.text()).replace(/^﻿/, '').replace(/\r\n?/g, '\n'));
      }
      status.success(`Opened ${ok.length === 1 ? ok[0].name : `${ok.length} files`}.`);
      setTimeout(() => status.clear(), 2500);
    } catch (e) { status.error(errorMessage(e)); }
  }

  /* ---------------- preview ---------------- */
  let anchors = null;
  function render() {
    clearTimeout(renderTimer);
    renderTimer = 0;
    try {
      article.innerHTML = sanitizeMd(renderWithLines(marked, src.value));
      highlightCode(article);
    } catch (e) {
      console.error(e);
      article.textContent = `Preview error: ${errorMessage(e)}`;
    }
    anchors = null;
    const s = stats(src.value);
    count.textContent = `${s.words.toLocaleString()} word${s.words === 1 ? '' : 's'} · ${s.chars.toLocaleString()} chars · ${s.minutes} min read`;
  }

  src.addEventListener('input', () => {
    const d = doc();
    d.text = src.value;
    d.updated = Date.now();
    schedulePersist();
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => { render(); syncFrom(src); }, src.value.length > 200000 ? 500 : 120);
  });

  /* ---------------- keyboard ---------------- */
  src.addEventListener('keydown', (e) => {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const k = e.key.toLowerCase();
    if (mod && !e.shiftKey && k === 'b') { e.preventDefault(); wrapInline(src, '**', '**', 'bold text'); }
    else if (mod && !e.shiftKey && k === 'i') { e.preventDefault(); wrapInline(src, '*', '*', 'italic text'); }
    else if (mod && !e.shiftKey && k === 'k') { e.preventDefault(); link(src); }
    else if (mod && k === 's') { e.preventDefault(); flush(); persist(); }
    else if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey && !e.isComposing) { if (continueList(src)) e.preventDefault(); }
    else if (e.key === 'Tab' && !mod && !e.altKey) { e.preventDefault(); indent(src, e.shiftKey); }
  });

  /* ---------------- synced scrolling ---------------- */
  const mirror = h('div', { 'aria-hidden': 'true', style: { position: 'absolute', visibility: 'hidden', left: '-99999px', top: '0', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordWrap: 'break-word' } });
  document.body.append(mirror);

  function buildAnchors() {
    const blocks = [...article.querySelectorAll(':scope > .md-b')];
    const cs = getComputedStyle(src);
    Object.assign(mirror.style, { width: `${src.clientWidth}px`, font: cs.font, lineHeight: cs.lineHeight, padding: cs.padding, boxSizing: 'border-box', tabSize: cs.tabSize, letterSpacing: cs.letterSpacing });
    const lines = src.value.split('\n');
    const want = new Set(blocks.map((b) => +b.dataset.line));
    const marks = new Map();
    const frag = document.createDocumentFragment();
    let buf = '';
    lines.forEach((l, i) => {
      if (want.has(i)) {
        if (buf) { frag.append(buf); buf = ''; }
        const m = document.createElement('span');
        marks.set(i, m);
        frag.append(m);
      }
      buf += l + (i < lines.length - 1 ? '\n' : '');
    });
    if (buf) frag.append(buf);
    mirror.replaceChildren(frag);
    const pr = prev.getBoundingClientRect();
    const list = [{ s: 0, p: 0 }];
    for (const b of blocks) {
      const m = marks.get(+b.dataset.line);
      if (!m) continue;
      list.push({ s: m.offsetTop, p: b.getBoundingClientRect().top - pr.top + prev.scrollTop - 16 });
    }
    const sMax = Math.max(0, src.scrollHeight - src.clientHeight), pMax = Math.max(0, prev.scrollHeight - prev.clientHeight);
    const out = [];
    for (const a of list) {
      const last = out[out.length - 1];
      if (a.s >= sMax || a.p >= pMax) break;
      if (last && (a.s <= last.s || a.p < last.p)) continue;
      out.push({ s: Math.max(0, a.s), p: Math.max(0, a.p) });
    }
    out.push({ s: sMax, p: pMax });
    anchors = out;
    mirror.replaceChildren();
  }

  function mapScroll(y, from, to) {
    if (!anchors) buildAnchors();
    const a = anchors;
    if (a.length < 2) return 0;
    let i = 0;
    while (i < a.length - 2 && a[i + 1][from] <= y) i++;
    const x0 = a[i][from], x1 = a[i + 1][from];
    const t = x1 > x0 ? Math.min(1, Math.max(0, (y - x0) / (x1 - x0))) : 0;
    return a[i][to] + t * (a[i + 1][to] - a[i][to]);
  }

  let driver = null, driverTimer = 0;
  function syncFrom(el) {
    if (split.classList.contains('only-src') || split.classList.contains('only-prev')) return;
    const other = el === src ? prev : src;
    const target = el === src ? mapScroll(src.scrollTop, 's', 'p') : mapScroll(prev.scrollTop, 'p', 's');
    if (Math.abs(other.scrollTop - target) > 1) other.scrollTop = target;
  }
  const onScroll = (el) => () => {
    if (driver && driver !== el) return; // programmatic scroll echo
    driver = el;
    clearTimeout(driverTimer);
    driverTimer = setTimeout(() => { driver = null; }, 120);
    syncFrom(el);
  };
  src.addEventListener('scroll', onScroll(src), { passive: true });
  prev.addEventListener('scroll', onScroll(prev), { passive: true });
  const ro = new ResizeObserver(() => { anchors = null; });
  ro.observe(src);
  ro.observe(prev);
  // Images change the preview height when they load.
  article.addEventListener('load', () => { anchors = null; }, true);

  /* ---------------- drag & drop ---------------- */
  let dragDepth = 0;
  wrap.addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; split.classList.add('ed-drop'); } });
  wrap.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; split.classList.remove('ed-drop'); } });
  wrap.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  wrap.addEventListener('drop', (e) => {
    dragDepth = 0;
    split.classList.remove('ed-drop');
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    e.preventDefault();
    openFiles(files);
  });

  /* ---------------- export ---------------- */
  const title = () => doc().name || 'document';
  /** Clean export HTML (no line wrappers); checkboxes become text markers for PDF/Word. */
  function exportHtmlBody(taskMarkers) {
    const tpl = document.createElement('template');
    tpl.innerHTML = sanitizeMd(marked.parse(src.value));
    for (const a of tpl.content.querySelectorAll('a[target]')) { a.removeAttribute('target'); a.removeAttribute('rel'); }
    if (taskMarkers) {
      for (const cb of tpl.content.querySelectorAll('input[type="checkbox"]')) cb.replaceWith(document.createTextNode(cb.hasAttribute('checked') ? taskMarkers[1] : taskMarkers[0]));
    }
    return tpl.innerHTML;
  }
  function ensure() { if (!src.value.trim()) throw new Error('This document is empty. Write something first.'); }

  function exportMd() {
    try { ensure(); download(new Blob([src.value], { type: 'text/markdown;charset=utf-8' }), `${safeFile(title())}.md`); }
    catch (e) { status.error(errorMessage(e)); }
  }
  function exportHtml() {
    try {
      ensure();
      const body = exportHtmlBody(null).replace(/<input /g, '<input style="margin:0 .4em 0 -1.3em" ').replace(/<li><input/g, '<li style="list-style:none"><input');
      download(new Blob([standaloneHtml(body, { title: title() })], { type: 'text/html;charset=utf-8' }), `${safeFile(title())}.html`);
    } catch (e) { status.error(errorMessage(e)); }
  }
  async function exportPdf(btn) {
    try {
      ensure();
      btn.disabled = true;
      status.busy('Creating PDF...', 0);
      const out = await htmlToPdf(exportHtmlBody(['[ ] ', '[x] ']), { page: PAGE_SIZES.a4, marginMm: 18, font: 'sans', title: title(), onProgress: (p) => status.progress(p) });
      download(out.blob, `${safeFile(title())}.pdf`);
      if (out.unsupported) status.info(`PDF saved (${out.pages} page${out.pages > 1 ? 's' : ''}). ${out.unsupported} character(s) such as "${[...out.samples].join(' ')}" can't be shown with the standard PDF fonts.`);
      else status.success(`PDF saved (${out.pages} page${out.pages > 1 ? 's' : ''}).`);
    } catch (e) { console.error(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }
  async function exportDocx(btn) {
    try {
      ensure();
      btn.disabled = true;
      status.busy('Creating Word document...');
      const { htmlToDocx } = await import('./_docs2-html2docx.js');
      const blob = await htmlToDocx(exportHtmlBody(['☐ ', '☑ ']), { title: title() });
      download(blob, `${safeFile(title())}.docx`);
      status.success('Word document saved.');
    } catch (e) { console.error(e); status.error(errorMessage(e)); } finally { btn.disabled = false; }
  }

  /* ---------------- start ---------------- */
  src.value = doc().text;
  renderDocs();
  render();
  persist();
  const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);

  return () => {
    flush();
    clearTimeout(renderTimer);
    clearTimeout(driverTimer);
    ro.disconnect();
    mirror.remove();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
  };
}
