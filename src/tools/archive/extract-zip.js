import '../docs/_docs.css';
import { h, icon, dropzone, button, createStatus, errorMessage, download, formatBytes, baseName, hooks } from '../../ui.js';
import { readZip, extractEntry, unsupportedReason, mimeFor } from './_archive-unzip.js';

const ACCEPT = '.zip,.zipx,.cbz,.epub,.jar,.apk,.xpi,.docx,.xlsx,.pptx,.odt,.ods,.odp,.rar,.7z,.gz,.tgz,application/zip,application/x-zip-compressed';
const AUTO_COLLAPSE = 300; // collapse folders by default for big archives
const MAX_RENDER_CHILDREN = 2000; // per folder, to keep the page responsive

/** Build a folder tree from sanitized entry paths. */
function buildTree(entries) {
  const root = { name: '', children: new Map(), files: [], size: 0, count: 0 };
  for (const e of entries) {
    if (!e.path) continue;
    const parts = e.path.split('/');
    const leaf = e.dir ? null : parts.pop();
    let node = root;
    for (const p of parts) {
      if (!node.children.has(p)) node.children.set(p, { name: p, children: new Map(), files: [], size: 0, count: 0 });
      node = node.children.get(p);
    }
    if (leaf) node.files.push({ name: leaf, entry: e });
  }
  const sum = (n) => { n.size = n.files.reduce((s, f) => s + f.entry.usize, 0); n.count = n.files.length; for (const c of n.children.values()) { sum(c); n.size += c.size; n.count += c.count; } };
  sum(root);
  return root;
}

const filesUnder = (node, prefix = '') => [
  ...node.files.map((f) => ({ entry: f.entry, rel: prefix + f.name })),
  ...[...node.children.values()].flatMap((c) => filesUnder(c, `${prefix}${c.name}/`)),
];

export async function mount(root) {
  const status = createStatus();
  const wrap = h('div', { class: 'dx-wrap' });
  root.append(wrap);
  const drop = dropzone({ accept: ACCEPT, label: 'Choose a ZIP file', hint: 'ZIP and ZIP-based files (EPUB, CBZ, JAR, APK, DOCX...). Nothing is uploaded.', onFiles: ([f]) => open(f) });
  wrap.append(drop, status.el);
  let aborted = false;

  async function open(file) {
    status.busy(`Reading ${file.name}...`);
    try {
      const { entries, comment, truncated } = await readZip(file);
      status.clear();
      show(file, entries, comment, truncated);
    } catch (e) {
      console.warn(e);
      status.error(errorMessage(e));
      // RAR, 7Z and GZIP open in the other extractor: offer to send the file there.
      if (/RAR archive|7-Zip archive|GZIP/.test(errorMessage(e)) && hooks.openIn) status.el.append(openElsewhere(file));
    }
  }

  function openElsewhere(file) {
    return h('p', {}, h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => hooks.openIn('extract-archive', [file]) },
      icon('PackageOpen', 16), 'Open in Extract RAR / 7Z / TAR'));
  }

  function show(file, entries, comment, truncated) {
    const tree = buildTree(entries);
    const files = entries.filter((e) => !e.dir && e.path);
    const enc = files.filter((e) => e.encrypted).length;
    const unsupported = files.filter((e) => unsupportedReason(e)).length;
    const total = files.reduce((s, e) => s + e.usize, 0);
    const collapse = files.length > AUTO_COLLAPSE;
    const renamed = entries.filter((e) => e.path && e.path !== e.rawName.replace(/\\/g, '/').replace(/\/$/, '')).length;

    async function saveOne(entry, name) {
      try { download(await extractEntry(file, entry, mimeFor(name)), name.split('/').pop()); }
      catch (e) { status.error(errorMessage(e)); }
    }

    async function zipFolder(node, label) {
      const list = filesUnder(node).filter((x) => !unsupportedReason(x.entry));
      if (!list.length) { status.error('This folder has no files that can be extracted.'); return; }
      const { default: JSZip } = await import('jszip');
      const z = new JSZip();
      try {
        for (let i = 0; i < list.length; i++) {
          status.busy(`Extracting ${i + 1} / ${list.length}...`, i / list.length);
          z.file(list[i].rel, await extractEntry(file, list[i].entry), { date: (list[i].entry.date ? new Date(list[i].entry.date.getTime() - list[i].entry.date.getTimezoneOffset() * 60000) : new Date()) });
        }
        status.busy('Zipping...', 1);
        download(await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${label}.zip`);
        status.clear();
      } catch (e) { status.error(errorMessage(e)); }
    }

    function fileRow(f, path) {
      const e = f.entry;
      const why = unsupportedReason(e);
      return h('li', {}, h('div', { class: 'dx-row' },
        h('span', { class: 'dx-ico' }, icon(e.encrypted ? 'FileLock' : 'File', 16)),
        h('span', { class: 'dx-name', title: path }, f.name),
        e.encrypted ? h('span', { class: 'dx-lock', title: why }, icon('Lock', 14)) : null,
        h('span', { class: 'dx-size', title: `Compressed: ${formatBytes(e.csize)}` }, formatBytes(e.usize)),
        h('button', { type: 'button', class: 'icon-btn', title: why || `Download ${f.name}`, 'aria-label': `Download ${f.name}`, disabled: !!why, onclick: () => saveOne(e, path) }, icon('Download', 16))));
    }

    function dirNode(node, path, depth) {
      const li = h('li', { class: collapse && depth > 0 ? 'dx-collapsed' : '' });
      let built = false;
      const sub = h('ul', { class: 'dx-sub' });
      const build = () => {
        if (built) return;
        built = true;
        const dirs = [...node.children.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        const fl = [...node.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        const items = [...dirs.map((d) => dirNode(d, `${path}${d.name}/`, depth + 1)), ...fl.map((f) => fileRow(f, path + f.name))];
        sub.append(...items.slice(0, MAX_RENDER_CHILDREN));
        if (items.length > MAX_RENDER_CHILDREN) sub.append(h('li', { class: 'dx-row muted small' }, `...and ${items.length - MAX_RENDER_CHILDREN} more items (use "Download all" to get them).`));
      };
      const row = h('div', { class: 'dx-row dx-dir', role: 'button', tabindex: 0, 'aria-expanded': String(!(collapse && depth > 0)),
        onclick: (ev) => { if (ev.target.closest('button')) return; build(); li.classList.toggle('dx-collapsed'); row.setAttribute('aria-expanded', String(!li.classList.contains('dx-collapsed'))); },
        onkeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); row.click(); } } },
      h('span', { class: 'dx-chev' }, icon('ChevronDown', 16)),
      h('span', { class: 'dx-ico' }, icon('Folder', 16)),
      h('span', { class: 'dx-name' }, node.name),
      h('span', { class: 'dx-size' }, `${node.count} file${node.count === 1 ? '' : 's'} · ${formatBytes(node.size)}`),
      h('button', { type: 'button', class: 'icon-btn', title: `Download folder "${node.name}" as ZIP`, 'aria-label': `Download folder ${node.name} as ZIP`, onclick: () => zipFolder(node, node.name) }, icon('FileArchive', 16)));
      li.append(row, sub);
      if (!(collapse && depth > 0)) build();
      return li;
    }

    const rootList = h('ul', { class: 'dx-tree' });
    const topDirs = [...tree.children.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const topFiles = [...tree.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    rootList.append(...topDirs.map((d) => dirNode(d, `${d.name}/`, 1)), ...topFiles.slice(0, MAX_RENDER_CHILDREN).map((f) => fileRow(f, f.name)));
    if (topFiles.length > MAX_RENDER_CHILDREN) rootList.append(h('li', { class: 'dx-row muted small' }, `...and ${topFiles.length - MAX_RENDER_CHILDREN} more files.`));

    const canFolder = typeof window.showDirectoryPicker === 'function';
    const extractable = files.filter((e) => !unsupportedReason(e));

    const toFolderBtn = canFolder ? button('Extract all to a folder...', async () => {
      let dir;
      try { dir = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch { return; }
      aborted = false;
      let done = 0;
      try {
        for (const e of extractable) {
          if (aborted) break;
          status.busy(`Extracting ${done + 1} / ${extractable.length}: ${e.path}`, done / extractable.length);
          const parts = e.path.split('/');
          const name = parts.pop();
          let d = dir;
          for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
          const fh = await d.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          await (await extractEntry(file, e)).stream().pipeTo(w);
          done++;
        }
        status.success(`Extracted ${done} file${done === 1 ? '' : 's'}${extractable.length < files.length ? ` (${files.length - extractable.length} skipped)` : ''}.`);
      } catch (e) { status.error(errorMessage(e)); }
    }, { iconName: 'FolderDown' }) : null;

    const allBtn = button('Download all files', async () => {
      if (extractable.length > 20 && !confirm(`This will start ${extractable.length} separate downloads. Your browser may ask for permission to download multiple files. Continue?`)) return;
      aborted = false;
      try {
        for (let i = 0; i < extractable.length; i++) {
          if (aborted) break;
          status.busy(`Downloading ${i + 1} / ${extractable.length}...`, i / extractable.length);
          const e = extractable[i];
          download(await extractEntry(file, e, mimeFor(e.path)), e.path.split('/').pop());
          await new Promise((r) => setTimeout(r, 250));
        }
        status.success('All downloads started.');
      } catch (e) { status.error(errorMessage(e)); }
    }, { variant: canFolder ? 'secondary' : 'primary', iconName: 'Download' });

    const notes = [];
    if (truncated) notes.push(h('p', { class: 'note warn' }, `This archive has a very large number of entries; only the first ${entries.length.toLocaleString()} are shown.`));
    if (enc) notes.push(h('p', { class: 'note warn' }, `${enc} file${enc === 1 ? ' is' : 's are'} password-protected (marked with a lock). Extract RAR / 7Z / TAR can open them with the password.`), hooks.openIn ? openElsewhere(file) : null);
    else if (unsupported) notes.push(h('p', { class: 'note warn' }, `${unsupported} file${unsupported === 1 ? ' uses' : 's use'} a compression method the browser can't decompress.`));
    if (renamed) notes.push(h('p', { class: 'note' }, `${renamed} entr${renamed === 1 ? 'y has' : 'ies have'} unsafe paths (like "../" or absolute paths) and were renamed so they stay inside the extraction folder.`));
    if (comment && comment.trim()) notes.push(h('p', { class: 'note' }, h('strong', {}, 'Archive comment: '), comment.slice(0, 500)));

    wrap.replaceChildren(
      h('div', { class: 'dx-bar' },
        h('div', { class: 'dx-file' }, icon('FileArchive', 20), h('span', { class: 'dx-fname', title: file.name }, file.name),
          h('span', { class: 'dx-fmeta' }, `${files.length.toLocaleString()} file${files.length === 1 ? '' : 's'} · ${formatBytes(total)} unpacked · ${formatBytes(file.size)} packed`)),
        button('Open another', () => { aborted = true; status.clear(); wrap.replaceChildren(drop, status.el); }, { variant: 'ghost', iconName: 'RefreshCw' })),
      ...notes,
      h('div', { class: 'dx-bar' }, h('div', { class: 'dx-bar-left' }, toFolderBtn, extractable.length ? allBtn : null,
        tree.children.size || tree.files.length ? button('Re-zip without problem files', () => zipFolder(tree, `${baseName(file.name)}-extracted`), { variant: 'ghost', iconName: 'FileArchive', hidden: !(enc || unsupported || renamed) }) : null)),
      status.el,
      h('div', { class: 'card' }, files.length ? rootList : h('p', { class: 'muted' }, 'This archive is empty.')));
  }

  return () => { aborted = true; };
}
