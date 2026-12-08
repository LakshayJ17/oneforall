import '../docs/_docs.css';
import { h, icon, dropzone, button, input, checkbox, createStatus, errorMessage, download, formatBytes, baseName } from '../../ui.js';
import { openArchive, extractEntry, extractAll, closeArchive, safeArchivePath, isJunkPath } from '../docs/_docs2-archive.js';

const ACCEPT = '.rar,.7z,.zip,.zipx,.tar,.tgz,.gz,.gzip,.tbz,.tbz2,.bz2,.txz,.xz,.tlz,.lzma,.lz,.lz4,.z,.iso,.cab,.cpio,.ar,.deb,.rpm,.xar,.pkg,.lha,.lzh,.cbr,.cb7,.cbz,.cbt,.jar,.apk,.epub,.zst,.tzst,application/zip,application/x-rar-compressed,application/vnd.rar,application/x-7z-compressed,application/x-tar,application/gzip,application/x-gzip,application/x-bzip2,application/x-xz';
const AUTO_COLLAPSE = 300;
const MAX_RENDER_CHILDREN = 2000;
const MIME = { txt: 'text/plain', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', html: 'text/html', json: 'application/json', mp3: 'audio/mpeg', mp4: 'video/mp4', zip: 'application/zip', csv: 'text/csv', xml: 'application/xml' };
const mimeFor = (n) => MIME[(n.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
const zipDate = (t) => new Date(t - new Date(t).getTimezoneOffset() * 60000);

function buildTree(list) {
  const root = { name: '', children: new Map(), files: [], size: 0, count: 0 };
  for (const e of list) {
    const parts = e.safe.split('/');
    const leaf = parts.pop();
    let node = root;
    for (const p of parts) {
      if (!node.children.has(p)) node.children.set(p, { name: p, children: new Map(), files: [], size: 0, count: 0 });
      node = node.children.get(p);
    }
    node.files.push({ name: leaf, entry: e });
  }
  const sum = (n) => { n.size = n.files.reduce((s, f) => s + (f.entry.size || 0), 0); n.count = n.files.length; for (const c of n.children.values()) { sum(c); n.size += c.size; n.count += c.count; } };
  sum(root);
  return root;
}
const filesUnder = (node) => [...node.files.map((f) => f.entry), ...[...node.children.values()].flatMap(filesUnder)];
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

export async function mount(root) {
  const status = createStatus();
  const wrap = h('div', { class: 'dx-wrap' });
  root.append(wrap);
  const drop = dropzone({ accept: ACCEPT, label: 'Choose an archive', hint: 'RAR (4 & 5), 7Z, ZIP, TAR, TAR.GZ/BZ2/XZ, GZ, BZ2, XZ, ISO, CAB, CPIO, DEB, RPM, XAR, LHA, CBR/CB7. Nothing is uploaded.', onFiles: ([f]) => open(f) });
  wrap.append(drop, status.el);
  let current = null; // { file, opened, cache: Map(path → File), password }
  let aborted = false;

  async function open(file, password = '') {
    await closeArchive(current && current.opened);
    current = null;
    status.busy(`Reading ${file.name}...`);
    try {
      const opened = await openArchive(file, { password, onProgress: (p) => status.progress(p, `Decompressing ${file.name}...`) });
      current = { file, opened, cache: new Map(), password };
      status.clear();
      show();
    } catch (e) {
      console.warn(e);
      if (e.needsPassword) { status.clear(); askPassword(file, e.message); return; }
      status.error(errorMessage(e));
    }
  }

  function askPassword(file, msg) {
    const pw = input({ type: 'password', placeholder: 'Password', 'aria-label': 'Archive password', autocomplete: 'off' });
    const go = () => open(file, pw.value);
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    wrap.replaceChildren(
      h('div', { class: 'dx-bar' }, h('div', { class: 'dx-file' }, icon('FileLock', 20), h('span', { class: 'dx-fname' }, file.name)), button('Open another', reset, { variant: 'ghost', iconName: 'RefreshCw' })),
      h('p', { class: 'note warn' }, msg),
      h('div', { class: 'dx-bar-left' }, pw, button('Open', go, { iconName: 'Unlock' })),
      status.el);
    pw.focus();
  }

  function reset() {
    aborted = true;
    closeArchive(current && current.opened);
    current = null;
    status.clear();
    wrap.replaceChildren(drop, status.el);
  }

  /** Get the File for one entry, from the cache or the archive. */
  async function getFile(e) {
    const c = current.cache.get(e.path);
    if (c) return c;
    try {
      const f = await extractEntry(e);
      current.cache.set(e.path, f);
      return f;
    } catch (err) {
      const m = errorMessage(err);
      if (current.opened.noDecrypt) throw new Error(`"${e.safe}" is encrypted. ${current.opened.note || ''}`);
      if (current.opened.encrypted) throw new Error(`Could not decrypt "${e.safe}"${current.password ? ': the password may be wrong' : ': it is password-protected. Enter the password above'} (${m}).`);
      throw new Error(`Could not extract "${e.safe}": ${m}`);
    }
  }

  /** Extract many entries; uses one full pass when most of the archive is needed. */
  async function getMany(list, label) {
    const missing = list.filter((e) => !current.cache.has(e.path));
    if (missing.length > 25 && current.opened.archive) {
      status.busy(`${label}: unpacking the archive...`);
      let all;
      try {
        all = await extractAll(current.opened);
      } catch (err) {
        throw new Error(current.opened.encrypted && !current.password ? 'This archive is password-protected. Enter the password above.' : `Could not unpack the archive: ${errorMessage(err)}`);
      }
      for (const { path, file } of all) current.cache.set(path, file);
      // libarchive closes its worker after a full extraction: reopen it for later single-file downloads.
      try {
        const re = await openArchive(current.file, { password: current.password });
        const byPath = new Map(re.entries.map((x) => [x.path, x]));
        for (const e of current.opened.entries) { const n = byPath.get(e.path); if (n) e.cf = n.cf; }
        current.opened.archive = re.archive;
      } catch { /* everything is cached anyway */ }
    }
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (aborted) throw new Error('Cancelled.');
      if (!current.cache.has(list[i].path)) status.busy(`${label}: ${i + 1} / ${list.length}`, i / list.length);
      out.push({ e: list[i], file: await getFile(list[i]) });
    }
    return out;
  }

  function show() {
    aborted = false;
    const { file, opened } = current;
    const used = new Set();
    for (const e of opened.entries) {
      let s = safeArchivePath(e.path) || e.name || 'file';
      if (used.has(s)) { let k = 2; while (used.has(`${s} (${k})`)) k++; s = `${s} (${k})`; }
      used.add(s);
      e.safe = s;
    }
    const junk = opened.entries.filter((e) => isJunkPath(e.safe));
    let skipJunk = junk.length > 0;
    const visible = () => (skipJunk ? opened.entries.filter((e) => !isJunkPath(e.safe)) : opened.entries);
    const renamed = opened.entries.filter((e) => e.safe !== e.path).length;

    async function saveOne(e) {
      try { const f = await getFile(e); download(new Blob([f], { type: mimeFor(e.name) }), e.safe.split('/').pop()); status.clear(); } catch (err) { status.error(errorMessage(err)); }
    }
    async function zipList(list, name) {
      if (!list.length) { status.error('There are no files to extract here.'); return; }
      try {
        const got = await getMany(list, 'Extracting');
        const { default: JSZip } = await import('jszip');
        const z = new JSZip();
        for (const { e, file: f } of got) z.file(e.safe, f, { date: zipDate(e.lastModified || f.lastModified || Date.now()) });
        status.busy('Zipping...', 0);
        const blob = await z.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }, (m) => status.progress(m.percent / 100, 'Zipping...'));
        download(new Blob([blob], { type: 'application/zip' }), `${name}.zip`);
        status.success(`Saved ${got.length} file${got.length === 1 ? '' : 's'} as ${name}.zip.`);
      } catch (err) { status.error(errorMessage(err)); }
    }
    async function toFolder() {
      let dir;
      try { dir = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch { return; }
      const list = visible();
      try {
        const got = await getMany(list, 'Extracting');
        let i = 0;
        for (const { e, file: f } of got) {
          if (aborted) break;
          status.busy(`Writing ${i + 1} / ${got.length}: ${e.safe}`, i / got.length);
          const parts = e.safe.split('/');
          const leaf = parts.pop();
          let d = dir;
          for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
          const fh = await d.getFileHandle(leaf, { create: true });
          const w = await fh.createWritable();
          await f.stream().pipeTo(w);
          i++;
        }
        status.success(`Extracted ${i} file${i === 1 ? '' : 's'} into "${dir.name}".`);
      } catch (err) { status.error(errorMessage(err)); }
    }

    const fileRow = (f) => h('li', {}, h('div', { class: 'dx-row' },
      h('span', { class: 'dx-ico' }, icon('File', 16)),
      h('span', { class: 'dx-name', title: f.entry.safe }, f.name),
      h('span', { class: 'dx-size' }, formatBytes(f.entry.size || 0)),
      h('button', { type: 'button', class: 'icon-btn', title: `Download ${f.name}`, 'aria-label': `Download ${f.name}`, onclick: () => saveOne(f.entry) }, icon('Download', 16))));

    function dirNode(node, depth, collapse) {
      const closed = collapse && depth > 0;
      const li = h('li', { class: closed ? 'dx-collapsed' : '' });
      const sub = h('ul', { class: 'dx-sub' });
      let built = false;
      const build = () => {
        if (built) return;
        built = true;
        const items = [...[...node.children.values()].sort(byName).map((d) => dirNode(d, depth + 1, collapse)), ...[...node.files].sort(byName).map(fileRow)];
        sub.append(...items.slice(0, MAX_RENDER_CHILDREN));
        if (items.length > MAX_RENDER_CHILDREN) sub.append(h('li', { class: 'dx-row muted small' }, `...and ${items.length - MAX_RENDER_CHILDREN} more items (use "Download all" to get them).`));
      };
      const row = h('div', { class: 'dx-row dx-dir', role: 'button', tabindex: 0, 'aria-expanded': String(!closed),
        onclick: (ev) => { if (ev.target.closest('button')) return; build(); li.classList.toggle('dx-collapsed'); row.setAttribute('aria-expanded', String(!li.classList.contains('dx-collapsed'))); },
        onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); row.click(); } } },
      h('span', { class: 'dx-chev' }, icon('ChevronDown', 16)),
      h('span', { class: 'dx-ico' }, icon('Folder', 16)),
      h('span', { class: 'dx-name' }, node.name),
      h('span', { class: 'dx-size' }, `${node.count} file${node.count === 1 ? '' : 's'} · ${formatBytes(node.size)}`),
      h('button', { type: 'button', class: 'icon-btn', title: `Download folder "${node.name}" as ZIP`, 'aria-label': `Download folder ${node.name} as ZIP`, onclick: () => zipList(filesUnder(node), node.name) }, icon('FileArchive', 16)));
      li.append(row, sub);
      if (!closed) build();
      return li;
    }

    const treeBox = h('div', { class: 'card' });
    const meta = h('span', { class: 'dx-fmeta' });
    const renderTree = () => {
      const list = visible();
      const tree = buildTree(list);
      const total = list.reduce((s, e) => s + (e.size || 0), 0);
      meta.textContent = `${opened.kind} · ${list.length.toLocaleString()} file${list.length === 1 ? '' : 's'} · ${formatBytes(total)} unpacked · ${formatBytes(file.size)} packed`;
      const collapse = list.length > AUTO_COLLAPSE;
      const ul = h('ul', { class: 'dx-tree' },
        ...[...tree.children.values()].sort(byName).map((d) => dirNode(d, 1, collapse)),
        ...[...tree.files].sort(byName).slice(0, MAX_RENDER_CHILDREN).map(fileRow));
      treeBox.replaceChildren(list.length ? ul : h('p', { class: 'muted' }, 'This archive has no files.'));
    };
    renderTree();

    const notes = [];
    if (opened.note) notes.push(h('p', { class: 'note warn' }, opened.note));
    if (opened.encrypted && !opened.noDecrypt) {
      const pw = input({ type: 'password', placeholder: 'Password', value: current.password, 'aria-label': 'Archive password', autocomplete: 'off' });
      const apply = async () => {
        current.password = pw.value;
        current.cache.clear();
        try { await current.opened.archive.usePassword(pw.value); status.success('Password set. Download files to check it.'); } catch (err) { status.error(errorMessage(err)); }
      };
      pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
      notes.push(h('div', { class: 'note warn' }, h('p', {}, 'Some files in this archive are password-protected. Enter the password to extract them.'), h('div', { class: 'dx-bar-left' }, pw, button('Use password', apply, { variant: 'secondary', iconName: 'KeyRound' }))));
    }
    if (renamed) notes.push(h('p', { class: 'note' }, `${renamed} entr${renamed === 1 ? 'y has' : 'ies have'} unsafe or duplicate paths (like "../" or absolute paths) and ${renamed === 1 ? 'was' : 'were'} renamed so ${renamed === 1 ? 'it stays' : 'they stay'} inside the extraction folder.`));
    if (opened.single) notes.push(h('p', { class: 'note' }, `This is a single compressed file, not an archive of several files. It contains "${opened.entries[0].name}".`));

    const canFolder = typeof window.showDirectoryPicker === 'function';
    const archiveName = baseName(file.name).replace(/\.tar$/i, '');
    wrap.replaceChildren(
      h('div', { class: 'dx-bar' },
        h('div', { class: 'dx-file' }, icon('FileArchive', 20), h('span', { class: 'dx-fname', title: file.name }, file.name), meta),
        button('Open another', reset, { variant: 'ghost', iconName: 'RefreshCw' })),
      ...notes,
      h('div', { class: 'dx-bar' }, h('div', { class: 'dx-bar-left' },
        opened.single
          ? button(`Download ${opened.entries[0].name}`, () => saveOne(opened.entries[0]), { iconName: 'Download' })
          : [canFolder ? button('Extract all to a folder...', toFolder, { iconName: 'FolderDown' }) : null,
            button('Download all as ZIP', () => zipList(visible(), archiveName), { variant: canFolder ? 'secondary' : 'primary', iconName: 'FileArchive' })]),
      junk.length ? checkbox(`Skip ${junk.length} system file${junk.length === 1 ? '' : 's'} (__MACOSX, ._*, .DS_Store, Thumbs.db)`, skipJunk, (v) => { skipJunk = v; renderTree(); }) : null),
      status.el,
      treeBox);
  }

  return () => { aborted = true; closeArchive(current && current.opened); };
}
