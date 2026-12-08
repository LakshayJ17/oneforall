import '../docs/_docs.css';
import { h, icon, button, field, select, input, createStatus, errorMessage, results, formatBytes } from '../../ui.js';
import { safePath } from './_archive-unzip.js';
import { buildTar, gzipBlob } from '../docs/_docs2-archive.js';

/** Recursively read a dropped FileSystemEntry into [{ path, file }]. */
async function readEntry(entry, prefix, out) {
  if (entry.isFile) {
    const file = await new Promise((res, rej) => entry.file(res, rej));
    out.push({ path: prefix + file.name, file });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    const dirPath = `${prefix}${entry.name}/`;
    let batch;
    let any = false;
    do {
      batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      for (const child of batch) { any = true; await readEntry(child, dirPath, out); }
    } while (batch.length);
    if (!any) out.push({ path: dirPath, file: null }); // keep empty folders
  }
}

export async function mount(root) {
  const items = []; // { path, file|null }
  const o = { format: 'tgz', name: 'archive' };
  const status = createStatus();

  const fileInput = h('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => { add([...e.target.files].map((f) => ({ path: f.name, file: f }))); e.target.value = ''; } });
  const dirInput = h('input', { type: 'file', multiple: true, hidden: true, webkitdirectory: true, onchange: (e) => { add([...e.target.files].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }))); e.target.value = ''; } });

  const listEl = h('ul', { class: 'dx-tree' });
  const summary = h('span', { class: 'dx-fmeta' });
  const out = h('div', { style: { marginTop: '20px' } });

  function add(list) {
    const existing = new Set(items.map((i) => i.path));
    let dup = 0;
    for (const it of list) {
      const p = it.file ? safePath(it.path) : `${safePath(it.path)}/`;
      if (!p || p === '/') continue;
      if (existing.has(p)) { dup++; continue; }
      existing.add(p);
      items.push({ path: p, file: it.file });
    }
    if (dup) status.info(`${dup} item${dup === 1 ? ' was' : 's were'} already in the list and skipped.`);
    else status.clear();
    render();
  }

  function render() {
    const files = items.filter((i) => i.file);
    const total = files.reduce((s, i) => s + i.file.size, 0);
    summary.textContent = items.length ? `${files.length} file${files.length === 1 ? '' : 's'} · ${formatBytes(total)}` : '';
    work.hidden = !items.length;
    zone.classList.toggle('compact', items.length > 0);
    const shown = items.slice(0, 1000);
    listEl.replaceChildren(...shown.map((it) => h('li', {}, h('div', { class: 'dx-row' },
      h('span', { class: 'dx-ico' }, icon(it.file ? 'File' : 'Folder', 16)),
      h('span', { class: 'dx-name', title: it.path }, it.path),
      h('span', { class: 'dx-size' }, it.file ? formatBytes(it.file.size) : 'folder'),
      h('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', 'aria-label': `Remove ${it.path}`, onclick: () => { items.splice(items.indexOf(it), 1); render(); } }, icon('X', 16))))));
    if (items.length > shown.length) listEl.append(h('li', { class: 'dx-row muted small' }, `...and ${items.length - shown.length} more.`));
  }

  const zone = h('div', { class: 'dropzone', tabindex: 0, role: 'button', 'aria-label': 'Add files or folders',
    onclick: (e) => { if (!e.target.closest('button')) fileInput.click(); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } },
    ondragover: (e) => { e.preventDefault(); zone.classList.add('over'); },
    ondragleave: () => zone.classList.remove('over'),
    ondrop: async (e) => {
      e.preventDefault();
      zone.classList.remove('over');
      // Entries must be grabbed synchronously, before any await.
      const entries = [...(e.dataTransfer.items || [])].map((it) => (it.kind === 'file' && it.webkitGetAsEntry ? it.webkitGetAsEntry() : null));
      const plain = [...e.dataTransfer.files];
      const out = [];
      try {
        status.busy('Reading dropped items...');
        if (entries.some(Boolean)) { for (const en of entries) if (en) await readEntry(en, '', out); }
        else plain.forEach((f) => out.push({ path: f.name, file: f }));
        add(out);
      } catch (err) { status.error(`Could not read the dropped items: ${errorMessage(err)}`); }
    } },
  h('div', { class: 'dz-icon' }, icon('Upload', 32)),
  h('div', { class: 'dz-label' }, 'Add files or folders'),
  h('div', { class: 'dz-sub' }, 'Drop them here, or ',
    h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => fileInput.click() }, icon('FilePlus', 16), 'Choose files'), ' ',
    h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => dirInput.click() }, icon('FolderPlus', 16), 'Choose a folder')),
  fileInput, dirInput);

  const nameInput = input({ value: o.name, 'aria-label': 'Archive name', oninput: (e) => { o.name = e.target.value; } });
  const nameRow = field('Archive name', nameInput, 'The extension is added automatically');
  const runBtn = button('Create archive', run, { iconName: 'Zap', class: 'btn btn-primary btn-lg' });
  const work = h('div', { class: 'work-grid', hidden: true },
    h('div', { class: 'work-files' },
      h('div', { class: 'panel-head' }, h('h3', {}, 'Contents ', summary), button('Clear all', () => { items.length = 0; out.replaceChildren(); render(); }, { variant: 'ghost', iconName: 'Trash2' })),
      listEl),
    h('div', { class: 'work-side' },
      h('div', { class: 'opts' }, h('div', {},
        field('Format', select([['tgz', '.tar.gz (tarball, compressed)'], ['tgz2', '.tgz (same, short name)'], ['tar', '.tar (no compression)'], ['gz', '.gz (compress each file on its own)']], o.format, (v) => { o.format = v; nameRow.hidden = v === 'gz'; })),
        nameRow,
        h('p', { class: 'note' }, 'TAR keeps folder structure, long and non-English file names (POSIX/PAX format) and dates. Opens with tar, 7-Zip, WinRAR, macOS Archive Utility and Linux file managers. Note: .gz alone holds only one file, so each file becomes its own .gz.'))),
      h('div', { class: 'run-row' }, runBtn),
      status.el));

  root.append(h('div', { class: 'dx-wrap' }, zone, work), out);
  // Keep status visible even before files are added (e.g. drop errors).
  zone.after(status.el);
  render();

  async function run() {
    const files = items.filter((i) => i.file);
    if (!files.length) { status.error('Add at least one file.'); return; }
    work.querySelector('.work-side').append(status.el);
    runBtn.disabled = true;
    try {
      const original = files.reduce((s, i) => s + i.file.size, 0);
      let outItems;
      if (o.format === 'gz') {
        outItems = [];
        const seen = new Set();
        for (let i = 0; i < files.length; i++) {
          status.busy(`Compressing ${files[i].path}...`, i / files.length);
          let name = `${files[i].path.split('/').pop()}.gz`;
          for (let k = 2; seen.has(name); k++) name = `${files[i].path.split('/').pop().replace(/(\.[^.]*)?$/, ` (${k})$1`)}.gz`;
          seen.add(name);
          const blob = await gzipBlob(files[i].file);
          outItems.push({ name, blob, note: `${formatBytes(files[i].file.size)} → ${formatBytes(blob.size)}` });
        }
      } else {
        status.busy('Building TAR...');
        const tar = buildTar(items.map((it) => (it.file ? { path: it.path, file: it.file, mtime: it.file.lastModified } : { path: it.path, dir: true })));
        const base = (o.name.trim() || 'archive').replace(/\.(tar\.gz|tgz|tar|gz)$/i, '').replace(/[\\/:*?"<>|]+/g, '_');
        if (o.format === 'tar') outItems = [{ name: `${base}.tar`, blob: tar, note: `${files.length} file${files.length === 1 ? '' : 's'}` }];
        else {
          status.busy('Compressing (gzip)...');
          const gz = await gzipBlob(tar);
          outItems = [{ name: `${base}.${o.format === 'tgz2' ? 'tgz' : 'tar.gz'}`, blob: gz, note: `${files.length} file${files.length === 1 ? '' : 's'}` }];
        }
      }
      status.clear();
      out.replaceChildren(results(outItems, { originalSize: original, zipName: 'gz-files.zip' }));
      out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    } finally { runBtn.disabled = false; }
  }
}
