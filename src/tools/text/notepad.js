import { h, button, input, checkbox, select, download, icon } from '../../ui.js';
import { card, debounce, fmt, quickStats, note as noteBox, kids, downloadText } from './_text-common.js';

/* ------------------------------ storage: IndexedDB, falling back to localStorage ------------------------------ */
const DB = 'ofa-notepad', STORE = 'notes', LS = 'ofa-notepad-notes';
function openDb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) { rej(new Error('no idb')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
  });
}
async function makeStore() {
  try {
    const db = await openDb();
    const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction(STORE, mode); const rq = fn(t.objectStore(STORE)); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
    await tx('readonly', (s) => s.count());
    return { kind: 'IndexedDB', all: () => tx('readonly', (s) => s.getAll()), put: (n) => tx('readwrite', (s) => s.put(n)), del: (id) => tx('readwrite', (s) => s.delete(id)), close: () => db.close() };
  } catch {
    const read = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
    const write = (a) => localStorage.setItem(LS, JSON.stringify(a));
    return { kind: 'localStorage', all: async () => read(), put: async (n) => { const a = read().filter((x) => x.id !== n.id); a.push(n); write(a); }, del: async (id) => write(read().filter((x) => x.id !== id)), close() {} };
  }
}
const newId = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return Date.now().toString(36) + [...a].map((x) => x.toString(16).padStart(2, '0')).join(''); };
const titleOf = (n) => (n.title || n.text.split('\n').find((l) => l.trim()) || 'Untitled note').trim().slice(0, 80);
const safeName = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'note';
const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export async function mount(root) {
  const store = await makeStore();
  let notes = (await store.all()).sort((a, b) => b.updated - a.updated);
  let cur = null; let filter = ''; let mono = false; let dirty = false;
  const list = h('div', { class: 'tx-note-list' });
  const title = input({ placeholder: 'Title (optional)', class: 'input tx-note-title', 'aria-label': 'Note title' });
  const ta = h('textarea', { class: 'textarea prose tx-ta', style: { minHeight: '380px' }, placeholder: 'Start writing... your note saves itself as you type.', 'aria-label': 'Note text' });
  const status = h('div', { class: 'tx-stats', role: 'status' });
  const msg = h('div', { class: 'tx-msg', role: 'status' });

  const setStatus = (saved) => { const s = quickStats(ta.value); status.textContent = kids(`${fmt(s.words ?? 0)} words`, `${fmt(s.chars)} characters`, `${fmt(s.lines)} lines`, saved).join(' · '); };
  async function save() {
    if (!cur || !dirty) return;
    cur.title = title.value; cur.text = ta.value; cur.updated = Date.now(); dirty = false;
    try { await store.put({ ...cur }); setStatus(`Saved ${new Date().toLocaleTimeString(undefined, { timeStyle: 'short' })}`); }
    catch (e) { msg.textContent = `Could not save: ${e && e.name === 'QuotaExceededError' ? 'this browser\'s storage is full. Export the note to keep it.' : (e && e.message) || 'storage is unavailable'}`; msg.className = 'tx-msg err'; }
    notes.sort((a, b) => b.updated - a.updated); renderList();
  }
  const saveSoon = debounce(save, 500);
  const edited = () => { dirty = true; setStatus('Saving...'); saveSoon(); };
  title.addEventListener('input', edited); ta.addEventListener('input', edited);

  function renderList() {
    const f = filter.toLowerCase();
    const shown = notes.filter((n) => !f || titleOf(n).toLowerCase().includes(f) || n.text.toLowerCase().includes(f));
    list.replaceChildren(...(shown.length ? shown.map((n) => h('button', { type: 'button', class: `tx-note-btn${cur && n.id === cur.id ? ' active' : ''}`, 'aria-current': cur && n.id === cur.id ? 'true' : null, onclick: () => open(n) }, h('div', { class: 't' }, titleOf(n)), h('div', { class: 'd' }, when(n.updated)))) : [h('div', { class: 'dv-muted' }, f ? 'No note matches.' : 'No notes yet.')]));
  }
  // Switching is synchronous: save() copies the old note's fields before its first await, so typing right after a switch lands in the new note.
  function open(n) { save(); cur = n; title.value = n.title || ''; ta.value = n.text; dirty = false; setStatus(`Last saved ${when(n.updated)}`); renderList(); }
  function create(text = '', t = '') { const n = { id: newId(), title: t, text, updated: Date.now() }; notes.unshift(n); open(n); ta.focus(); return store.put({ ...n }).catch(() => {}); }
  async function remove() {
    if (!cur) return;
    if ((cur.text.trim() || cur.title) && !confirm(`Delete "${titleOf(cur)}"? This cannot be undone.`)) return;
    const id = cur.id; dirty = false; await store.del(id).catch(() => {}); notes = notes.filter((n) => n.id !== id); cur = null;
    if (notes.length) open(notes[0]); else await create();
  }

  // Find in note
  const findIn = input({ type: 'search', placeholder: 'Find in note...', 'aria-label': 'Find in note', style: { maxWidth: '200px' } });
  const findNext = () => {
    const q = findIn.value; if (!q) return;
    const hay = ta.value.toLowerCase(); const from = ta.selectionEnd || 0;
    let i = hay.indexOf(q.toLowerCase(), from); if (i < 0) i = hay.indexOf(q.toLowerCase());
    if (i < 0) { msg.textContent = `"${q}" not found.`; msg.className = 'tx-msg'; return; }
    const count = hay.split(q.toLowerCase()).length - 1; msg.textContent = `${fmt(count)} match${count === 1 ? '' : 'es'}.`; msg.className = 'tx-msg';
    ta.focus(); ta.setSelectionRange(i, i + q.length);
    // Scroll the match into view.
    const lineHeight = parseFloat(getComputedStyle(ta).lineHeight) || 22; ta.scrollTop = Math.max(0, ta.value.slice(0, i).split('\n').length * lineHeight - ta.clientHeight / 2);
  };
  findIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findNext(); } });

  // Import / export
  const fileIn = h('input', { type: 'file', accept: '.txt,.md,.markdown,.text,.log,text/plain,text/markdown', multiple: true, hidden: true, onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) { if (f.size > 20 * 1024 * 1024) continue; await create((await f.text()).replace(/^﻿/, ''), f.name.replace(/\.[^.]+$/, '')); } } });
  async function exportAs(kind) {
    if (!cur) return; await save();
    const name = safeName(titleOf(cur)); const text = ta.value; msg.className = 'tx-msg'; msg.textContent = '';
    try {
      if (kind === 'txt') downloadText(text, `${name}.txt`);
      else if (kind === 'md') downloadText((title.value ? `# ${title.value}\n\n` : '') + text, `${name}.md`, 'text/markdown');
      else {
        const { textToHtml, htmlToDocx } = await import('../docs/_docs2-html2docx.js');
        const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const html = (title.value ? `<h1>${esc(title.value)}</h1>` : '') + textToHtml(text);
        if (kind === 'docx') download(await htmlToDocx(html, { title: titleOf(cur) }), `${name}.docx`);
        else {
          const pdf = await import('../docs/_docs-htmlpdf.js');
          if (kind === 'print') { pdf.printHtml(html, { title: titleOf(cur) }); return; }
          msg.textContent = 'Creating PDF...';
          const r = await pdf.htmlToPdf(html, { title: titleOf(cur) });
          download(r.blob, `${name}.pdf`);
          msg.textContent = r.unsupported ? `${r.unsupported} character(s) such as "${[...r.samples].slice(0, 6).join(' ')}" are not in the standard PDF fonts and became "?". For other alphabets and emoji use Print → Save as PDF instead.` : `PDF created (${r.pages} page${r.pages === 1 ? '' : 's'}).`;
          if (r.unsupported) msg.className = 'tx-msg err';
        }
      }
    } catch (e) { msg.textContent = `Export failed: ${e.message}`; msg.className = 'tx-msg err'; }
  }
  const exportSel = select([['', 'Export...'], ['txt', 'Text file (.txt)'], ['md', 'Markdown (.md)'], ['pdf', 'PDF'], ['docx', 'Word (.docx)']], '', (v) => { exportSel.value = ''; if (v) exportAs(v); });
  exportSel.setAttribute('aria-label', 'Export note'); exportSel.style.maxWidth = '150px';

  root.append(h('div', { class: 'tx' },
    noteBox(`Notes are stored only in this browser on this device (${store.kind}). They are not uploaded or synced, and clearing your browser data deletes them. Export anything you want to keep.`),
    h('div', { class: 'tx-notes' },
      card(h('div', { class: 'tx-row' }, button('New note', () => create(), { iconName: 'Plus' }), h('span', {}, button('Import', () => fileIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), fileIn)),
        input({ type: 'search', placeholder: 'Search notes...', 'aria-label': 'Search notes', oninput: (e) => { filter = e.target.value.trim(); renderList(); } }), list),
      card(title,
        h('div', { class: 'tx-row' }, findIn, button('Find', findNext, { variant: 'ghost', iconName: 'Search' }), checkbox('Monospace', mono, (v) => { mono = v; ta.classList.toggle('prose', !v); }),
          h('span', { class: 'tx-grow' }), exportSel, button('Print', () => exportAs('print'), { variant: 'ghost', iconName: 'Printer' }),
          h('button', { type: 'button', class: 'icon-btn', title: 'Delete this note', 'aria-label': 'Delete this note', onclick: remove }, icon('Trash2', 18))),
        ta, status, msg))));
  if (notes.length) await open(notes[0]); else await create();
  const onHide = () => { save(); };
  window.addEventListener('pagehide', onHide); document.addEventListener('visibilitychange', onHide);
  return () => { save(); window.removeEventListener('pagehide', onHide); document.removeEventListener('visibilitychange', onHide); setTimeout(() => store.close(), 300); };
}
