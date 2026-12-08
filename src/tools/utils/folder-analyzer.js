// Folder Size Analyzer: reads file names, sizes and dates only (never file contents) and shows what takes the space.
import { h, formatBytes, button, download } from '../../ui.js';
import { folderPicker, csvBlob, statGrid, table, tabs, yieldUI, put } from '../docs/_files-common.js';

const KINDS = [
  ['Images', /^(jpe?g|png|gif|webp|heic|heif|avif|bmp|tiff?|svg|raw|cr2|nef|arw|dng|psd|ico)$/],
  ['Video', /^(mp4|mov|mkv|avi|webm|m4v|wmv|flv|mpe?g|3gp|ts|mts)$/],
  ['Audio', /^(mp3|wav|m4a|aac|flac|ogg|opus|wma|aiff?)$/],
  ['Documents', /^(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|md|csv|epub|mobi|pages|numbers|key)$/],
  ['Archives', /^(zip|rar|7z|tar|gz|bz2|xz|tgz|iso|dmg|pkg|cab)$/],
  ['Code & data', /^(js|ts|jsx|tsx|py|java|c|cpp|h|cs|go|rs|rb|php|html?|css|json|xml|ya?ml|sql|sh|ipynb|db|sqlite)$/],
  ['Apps', /^(exe|msi|app|apk|deb|rpm|dll|so|dylib|bin)$/],
];
const kindOf = (ext) => (KINDS.find(([, re]) => re.test(ext)) || ['Other'])[0];

/** Build a folder tree from [{ path, size, lastModified }]. */
export function buildTree(files) {
  const rootNode = { name: '', path: '', size: 0, files: 0, dirs: new Map(), leaves: [] };
  for (const f of files) {
    const parts = f.path.split('/').filter(Boolean);
    let node = rootNode;
    node.size += f.size; node.files++;
    for (let i = 0; i < parts.length - 1; i++) {
      let next = node.dirs.get(parts[i]);
      if (!next) { next = { name: parts[i], path: parts.slice(0, i + 1).join('/'), size: 0, files: 0, dirs: new Map(), leaves: [] }; node.dirs.set(parts[i], next); }
      next.size += f.size; next.files++;
      node = next;
    }
    node.leaves.push({ name: parts[parts.length - 1] || f.path, size: f.size, lastModified: f.lastModified, path: f.path });
  }
  return rootNode;
}

/** Squarified treemap layout. items: [{ size }] sorted desc → rects { x, y, w, h } in a W×H box. */
export function treemap(items, W, H) {
  const total = items.reduce((s, x) => s + x.size, 0);
  const out = [];
  if (!total) return out;
  let x = 0; let y = 0; let w = W; let hgt = H;
  const scale = (W * H) / total;
  let row = []; let rowArea = 0;
  const worst = (r, area, side) => { const mx = Math.max(...r); const mn = Math.min(...r); return Math.max((side * side * mx) / (area * area), (area * area) / (side * side * mn)); };
  const flush = () => {
    const side = Math.min(w, hgt);
    const thick = rowArea / side;
    let off = 0;
    for (const it of row) {
      const len = it.area / thick;
      if (w >= hgt) out.push({ item: it.item, x, y: y + off, w: thick, h: len }); else out.push({ item: it.item, x: x + off, y, w: len, h: thick });
      off += len;
    }
    if (w >= hgt) { x += thick; w -= thick; } else { y += thick; hgt -= thick; }
    row = []; rowArea = 0;
  };
  for (const item of items) {
    const area = item.size * scale;
    if (area <= 0) continue;
    const side = Math.min(w, hgt);
    const areas = row.map((r) => r.area);
    if (row.length && worst([...areas, area], rowArea + area, side) > worst(areas, rowArea, side)) flush();
    row.push({ item, area }); rowArea += area;
  }
  if (row.length) flush();
  return out;
}

export async function mount(root) {
  const body = h('div', { class: 'fx-wrap' });
  root.append(body);
  const start = () => put(body, folderPicker({ label: 'Choose a folder to analyze', hint: 'Only file names, sizes and dates are read. File contents are never opened and nothing leaves your device.', onItems: analyze }));

  async function analyze(items) {
    put(body, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), `Reading ${items.length.toLocaleString()} files...`));
    await yieldUI();
    const files = items.map((x) => ({ path: x.path, size: x.file.size, lastModified: x.file.lastModified, name: x.file.name }));
    const tree = buildTree(files);
    // If everything sits under one top folder, start the view there.
    let top = tree; let wrappers = 0;
    while (top.dirs.size === 1 && !top.leaves.length) { top = [...top.dirs.values()][0]; wrappers++; }
    const total = tree.size;
    const byExt = new Map(); const byKind = new Map();
    for (const f of files) {
      const m = /\.([^./]+)$/.exec(f.name); const ext = m ? m[1].toLowerCase() : '(none)';
      const e = byExt.get(ext) || { size: 0, count: 0 }; e.size += f.size; e.count++; byExt.set(ext, e);
      const k = kindOf(ext); const kk = byKind.get(k) || { size: 0, count: 0 }; kk.size += f.size; kk.count++; byKind.set(k, kk);
    }
    const sorted = [...files].sort((a, b) => b.size - a.size);
    const dated = files.filter((f) => f.lastModified > 0).sort((a, b) => a.lastModified - b.lastModified);
    const allDirs = []; (function walk(n) { for (const d of n.dirs.values()) { allDirs.push(d); walk(d); } }(tree));
    const pct = (n) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%');
    const fmtD = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

    const bars = (rows) => h('div', { class: 'fx-bars' }, rows.map(([name, size, extra]) => h('div', { class: 'fx-bar' },
      h('span', { class: 'fx-bname', title: name }, name),
      h('span', { class: 'fx-btrack' }, h('span', { class: 'fx-bfill', style: { width: `${total ? Math.max(0.5, (size / (rows[0][1] || 1)) * 100) : 0}%`, display: 'block' } })),
      h('span', { class: 'fx-bval' }, `${formatBytes(size)} · ${pct(size)}${extra ? ` · ${extra}` : ''}`))));

    const treeNode = (n, open) => {
      const det = h('details', { open: open || null });
      const kidsBox = h('div', {});
      let filled = false;
      const fill = () => {
        if (filled) return; filled = true;
        const dirs = [...n.dirs.values()].sort((a, b) => b.size - a.size);
        const leaves = [...n.leaves].sort((a, b) => b.size - a.size);
        kidsBox.append(...dirs.map((d) => treeNode(d, false)), ...leaves.slice(0, 200).map((l) => h('div', { class: 'fx-leaf' }, h('span', { class: 'fx-tname', title: l.name }, l.name), h('span', { class: 'fx-tsize' }, formatBytes(l.size)))),
          ...(leaves.length > 200 ? [h('div', { class: 'fx-leaf' }, `... ${leaves.length - 200} more files`)] : []));
      };
      det.append(h('summary', {}, h('span', { class: 'fx-tname', title: n.path }, n.name || 'All files'), h('span', { class: 'fx-tsize' }, `${formatBytes(n.size)} · ${pct(n.size)} · ${n.files.toLocaleString()} files`)), kidsBox);
      det.addEventListener('toggle', () => { if (det.open) fill(); });
      if (open) fill();
      return det;
    };

    const mapView = () => {
      const W = 1000; const H = 520;
      const kidsOf = (n) => [...[...n.dirs.values()].map((d) => ({ name: d.name, size: d.size, node: d })), ...n.leaves.map((l) => ({ name: l.name, size: l.size }))].sort((a, b) => b.size - a.size).slice(0, 120);
      const box = h('div', { style: { position: 'relative', width: '100%', aspectRatio: `${W} / ${H}`, border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', background: 'var(--bg-sunk)' } });
      const crumb = h('div', { class: 'fx-row small' });
      const draw = (n, trail) => {
        put(crumb, ...trail.map((t, i) => h('button', { type: 'button', class: 'pill', onclick: () => draw(t, trail.slice(0, i + 1)) }, t.name || 'All files')), h('span', { class: 'muted' }, formatBytes(n.size)));
        const rects = treemap(kidsOf(n), W, H);
        put(box, ...rects.map((r, i) => h(r.item.node ? 'button' : 'div', { type: r.item.node ? 'button' : null, title: `${r.item.name}\n${formatBytes(r.item.size)} (${pct(r.item.size)})`,
          onclick: r.item.node ? () => draw(r.item.node, [...trail, r.item.node]) : null,
          style: { position: 'absolute', left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%`, boxSizing: 'border-box', border: '1px solid var(--bg)', padding: '2px 4px', overflow: 'hidden', font: 'inherit', fontSize: '11px', textAlign: 'left', color: 'var(--text)', cursor: r.item.node ? 'pointer' : 'default',
            background: r.item.node ? `color-mix(in srgb, var(--brand) ${Math.max(14, 46 - i * 3)}%, var(--bg-elev))` : 'var(--bg-elev)' } },
        r.w > 70 && r.h > 26 ? h('span', {}, h('strong', { style: { display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, r.item.name), formatBytes(r.item.size)) : null)));
      };
      draw(top, [top]);
      return h('div', { class: 'stack' }, crumb, box, h('p', { class: 'small muted' }, 'Shaded blocks are folders: click one to look inside.'));
    };

    const views = {
      tree: () => h('div', { class: 'fx-tree' }, treeNode(top, true)),
      map: mapView,
      folders: () => bars(allDirs.sort((a, b) => b.size - a.size).slice(0, 40).map((d) => [d.path, d.size, `${d.files.toLocaleString()} files`])),
      types: () => h('div', { class: 'stack' }, bars([...byKind.entries()].sort((a, b) => b[1].size - a[1].size).map(([k, v]) => [k, v.size, `${v.count.toLocaleString()} files`])),
        h('h3', {}, 'By extension'), bars([...byExt.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 40).map(([k, v]) => [k === '(none)' ? k : `.${k}`, v.size, `${v.count.toLocaleString()} files`]))),
      largest: () => table(['File', { label: 'Size', cls: 'num' }, { label: 'Share', cls: 'num' }, 'Modified'], sorted.slice(0, 100).map((f) => [f.path, formatBytes(f.size), pct(f.size), f.lastModified ? fmtD(f.lastModified) : ''])),
      dates: () => h('div', { class: 'stack' }, h('h3', {}, 'Oldest files'), table(['File', 'Modified', { label: 'Size', cls: 'num' }], dated.slice(0, 25).map((f) => [f.path, fmtD(f.lastModified), formatBytes(f.size)])),
        h('h3', {}, 'Newest files'), table(['File', 'Modified', { label: 'Size', cls: 'num' }], dated.slice(-25).reverse().map((f) => [f.path, fmtD(f.lastModified), formatBytes(f.size)]))),
    };
    const view = h('div', {});
    const showView = (id) => put(view, views[id]());
    put(body, 
      h('div', { class: 'fx-panel fx-row' }, h('div', { class: 'fx-grow' }, h('strong', {}, top.name || 'Selected files'), ` · ${formatBytes(total)}`),
        button('Export CSV', () => download(csvBlob([['Path', 'Size (bytes)', 'Modified', 'Extension'], ...sorted.map((f) => [f.path, f.size, f.lastModified ? new Date(f.lastModified).toISOString() : '', (/\.([^./]+)$/.exec(f.name) || [])[1] || ''])]), 'folder-contents.csv'), { variant: 'secondary', iconName: 'FileSpreadsheet' }),
        button('Analyze another folder', start, { variant: 'ghost', iconName: 'RotateCcw' })),
      statGrid([['Total size', formatBytes(total)], ['Files', files.length.toLocaleString()], ['Subfolders', Math.max(0, allDirs.length - wrappers).toLocaleString()], ['Largest file', sorted[0] ? formatBytes(sorted[0].size) : '-'], ['Average file', files.length ? formatBytes(Math.round(total / files.length)) : '-'], ['File types', byExt.size.toLocaleString()]]),
      tabs([['tree', 'Folder tree'], ['map', 'Map'], ['folders', 'Biggest folders'], ['types', 'File types'], ['largest', 'Largest files'], ['dates', 'Oldest & newest']], 'tree', showView),
      view,
      h('p', { class: 'small muted' }, 'Sizes are the sizes of the files themselves; the space used on disk can be slightly larger. Hidden system files that the browser cannot list are not counted.'));
    showView('tree');
  }
  start();
}
