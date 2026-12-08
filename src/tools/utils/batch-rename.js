// Batch Rename Files: pattern tokens, find/replace (plain or regex), case, numbering, collision detection, live preview.
// Output: ZIP with the new names, a CSV mapping, or (where the browser allows it) renaming the real files in place.
import { h, field, select, input, numberInput, checkbox, results, createStatus, errorMessage, formatBytes, button, download } from '../../ui.js';
import { folderPicker, natCompare, csvBlob, table, hasFsAccess, yieldUI, put } from '../docs/_files-common.js';

const pad = (n, w) => String(n).padStart(w, '0');
export function fmtDate(d, pattern = 'YYYY-MM-DD') {
  if (!(d instanceof Date) || Number.isNaN(+d)) return '';
  const map = { YYYY: d.getFullYear(), YY: pad(d.getFullYear() % 100, 2), MM: pad(d.getMonth() + 1, 2), DD: pad(d.getDate(), 2), HH: pad(d.getHours(), 2), mm: pad(d.getMinutes(), 2), ss: pad(d.getSeconds(), 2) };
  return pattern.replace(/YYYY|YY|MM|DD|HH|mm|ss/g, (k) => map[k]);
}
const CASES = {
  none: (s) => s,
  lower: (s) => s.toLowerCase(),
  upper: (s) => s.toUpperCase(),
  title: (s) => s.toLowerCase().replace(/(^|[\s_\-.([])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
  sentence: (s) => { const l = s.toLowerCase(); return l.replace(/\p{L}/u, (c) => c.toUpperCase()); },
  kebab: (s) => s.trim().replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').replace(/[\s_.]+/g, '-').replace(/-+/g, '-').toLowerCase(),
  snake: (s) => s.trim().replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1 $2').replace(/[\s\-.]+/g, '_').replace(/_+/g, '_').toLowerCase(),
};
const ILLEGAL = /[\\/:*?"<>|\u0000-\u001f]/g;

/**
 * Compute new names. files: [{ name, lastModified, size, exifDate?, parent? }] in the order to number them.
 * rules: { pattern, find, replace, regex, ignoreCase, caseMode, extCase, start, step, spaces }
 * Returns [{ name, error? }].
 */
export function computeNames(files, r) {
  let re = null;
  if (r.find) {
    try { re = new RegExp(r.regex ? r.find : r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), `g${r.ignoreCase ? 'i' : ''}u`); } catch (e) { throw new Error(`The search pattern is not a valid regular expression: ${e.message}`); }
  }
  const start = Number.isFinite(r.start) ? r.start : 1; const step = Number.isFinite(r.step) && r.step !== 0 ? r.step : 1;
  const out = files.map((f, i) => {
    const dot = f.name.lastIndexOf('.');
    let stem = dot > 0 ? f.name.slice(0, dot) : f.name;
    let ext = dot > 0 ? f.name.slice(dot + 1) : '';
    if (re) stem = stem.replace(re, r.regex ? (r.replace || '') : () => r.replace || '');
    const mod = new Date(f.lastModified || Date.now());
    const n = start + i * step;
    let name = (r.pattern || '{name}').replace(/\{(\w+)(?::([^}]*))?\}/g, (m, key, arg) => {
      switch (key) {
        case 'name': return stem;
        case 'ext': return ext;
        case 'n': { const w = !arg || !/^\d+$/.test(arg) ? 1 : /^0[2-9]$/.test(arg) ? +arg : arg.length; return (n < 0 ? '-' : '') + pad(Math.abs(n), w); } // {n:03} (printf style) and {n:001} both mean 3 digits
        case 'date': return fmtDate(mod, arg || 'YYYY-MM-DD');
        case 'time': return fmtDate(mod, arg || 'HH-mm-ss');
        case 'exif': return fmtDate(f.exifDate || mod, arg || 'YYYY-MM-DD_HH-mm-ss');
        case 'parent': return f.parent || '';
        case 'size': return String(f.size ?? '');
        case 'total': return String(files.length);
        default: return m;
      }
    });
    name = (CASES[r.caseMode] || CASES.none)(name);
    if (r.spaces === 'underscore') name = name.replace(/\s+/g, '_');
    else if (r.spaces === 'dash') name = name.replace(/\s+/g, '-');
    else if (r.spaces === 'remove') name = name.replace(/\s+/g, '');
    else if (r.spaces === 'collapse') name = name.replace(/\s+/g, ' ').trim();
    if (r.extCase === 'lower') ext = ext.toLowerCase(); else if (r.extCase === 'upper') ext = ext.toUpperCase();
    if (r.newExt) ext = r.newExt.replace(/^\./, '');
    name = name.replace(ILLEGAL, '').replace(/^\.+$/, '').trim();
    const full = ext && !/\{ext\}/.test(r.pattern || '') ? `${name}.${ext}` : name;
    let error = '';
    if (!name) error = 'empty name';
    else if (full.length > 255) error = 'name too long';
    return { name: full, error };
  });
  // collisions (case-insensitive, per folder)
  const seen = new Map();
  out.forEach((o, i) => { const k = `${files[i].dir || ''}/${o.name.toLowerCase()}`; if (!seen.has(k)) seen.set(k, []); seen.get(k).push(i); });
  for (const idx of seen.values()) if (idx.length > 1) idx.forEach((i) => { if (!out[i].error) out[i].error = 'duplicate name'; });
  return out;
}

async function exifDate(file) {
  if (!/\.(jpe?g|tiff?|heic)$/i.test(file.name) || file.size < 64) return null;
  try {
    const { inspect } = await import('../image/_image-exif.js');
    const info = inspect(new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer()));
    const t = (info.exif && info.exif.tags) || {};
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(t.DateTimeOriginal || t.DateTimeDigitized || t.DateTime || '');
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  } catch { /* no EXIF */ }
  return null;
}

/** Rename real files through File System Access handles. Returns the undo list [{ parent, from, to }]. */
export async function applyInPlace(items, names, onProgress) {
  const undo = [];
  // Two passes through temporary names so swaps (a→b, b→a) cannot collide.
  const jobs = items.map((it, i) => ({ it, to: names[i] })).filter((j) => j.it.handle && j.it.parent && j.to && j.to !== j.it.file.name);
  const renameOne = async (parent, handle, from, to) => {
    if (typeof handle.move === 'function') { try { await handle.move(to); return await parent.getFileHandle(to); } catch { /* fall back to copy */ } }
    const src = await handle.getFile();
    const dest = await parent.getFileHandle(to, { create: true });
    const w = await dest.createWritable();
    await w.write(src); await w.close();
    const check = await dest.getFile();
    if (check.size !== src.size) { await parent.removeEntry(to); throw new Error(`Could not copy ${from}`); }
    await parent.removeEntry(from);
    return dest;
  };
  let k = 0;
  const tmpTag = `.ofa-tmp-${Date.now().toString(36)}`;
  for (const j of jobs) { j.tmp = `${j.it.file.name}${tmpTag}`; j.h = await renameOne(j.it.parent, j.it.handle, j.it.file.name, j.tmp); if (onProgress) onProgress(++k / (jobs.length * 2)); }
  for (const j of jobs) {
    let exists = false;
    try { await j.it.parent.getFileHandle(j.to); exists = true; } catch { /* free */ }
    if (exists) { j.h = await renameOne(j.it.parent, j.h, j.tmp, j.it.file.name); j.skipped = true; } else { j.h = await renameOne(j.it.parent, j.h, j.tmp, j.to); undo.push({ parent: j.it.parent, handle: j.h, from: j.it.file.name, to: j.to }); }
    if (onProgress) onProgress(++k / (jobs.length * 2));
  }
  return { undo, skipped: jobs.filter((j) => j.skipped).map((j) => j.it.file.name), renameOne };
}

const TOKENS = [['{name}', 'original name'], ['{n:001}', 'counter, padded'], ['{date}', 'modified date'], ['{date:YYYYMMDD}', 'custom date'], ['{time}', 'modified time'], ['{exif}', 'photo taken date'], ['{parent}', 'folder name'], ['{ext}', 'extension'], ['{size}', 'bytes']];

export async function mount(root) {
  const status = createStatus();
  const r = { pattern: '{name}', find: '', replace: '', regex: false, ignoreCase: false, caseMode: 'none', extCase: 'keep', spaces: 'keep', start: 1, step: 1, order: 'name', newExt: '' };
  let items = []; let dirHandle = null; let names = []; let undoList = null;
  const body = h('div', { class: 'fx-wrap' });
  root.append(body);
  root._ofa = { applyInPlace, computeNames }; // used by automated tests

  const start = () => { items = []; dirHandle = null; undoList = null; put(body, folderPicker({ label: 'Choose the files or folder to rename', hint: 'Pick files, or a whole folder. You get a ZIP with the new names; in Chrome and Edge you can also rename the real files in place.', writable: true, onItems: load }), status.el); };

  async function load(its, ctx) {
    dirHandle = ctx.dirHandle || null;
    status.busy('Reading files...');
    items = [];
    let i = 0;
    for (const it of its) {
      if (/(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(it.path)) continue;
      const dir = it.path.includes('/') ? it.path.slice(0, it.path.lastIndexOf('/')) : '';
      items.push({ ...it, dir, parentName: dir.split('/').pop() || '', exif: null });
      if (++i % 200 === 0) await yieldUI();
    }
    status.clear();
    render();
  }

  function ordered() {
    const arr = [...items];
    const cmp = { name: (a, b) => natCompare(a.path, b.path), date: (a, b) => a.file.lastModified - b.file.lastModified || natCompare(a.path, b.path), 'date-desc': (a, b) => b.file.lastModified - a.file.lastModified, size: (a, b) => a.file.size - b.file.size, original: () => 0, exif: (a, b) => (+(a.exif || a.file.lastModified)) - (+(b.exif || b.file.lastModified)) }[r.order];
    return arr.sort(cmp);
  }

  function render() {
    const previewBox = h('div', {});
    const summary = h('p', { class: 'note' });
    const out = h('div', {});
    let list = ordered();
    const refresh = async () => {
      if (/\{exif/.test(r.pattern) || r.order === 'exif') {
        const need = items.filter((x) => x.exif === null);
        if (need.length) { status.busy('Reading photo dates...'); for (const x of need) x.exif = (await exifDate(x.file)) || false; status.clear(); }
      }
      list = ordered();
      let res;
      try {
        res = computeNames(list.map((x) => ({ name: x.file.name, lastModified: x.file.lastModified, size: x.file.size, exifDate: x.exif || null, parent: x.parentName, dir: x.dir })), r);
      } catch (e) { summary.className = 'note warn'; summary.textContent = e.message; names = []; zipBtn.disabled = true; if (inBtn) inBtn.disabled = true; return; }
      names = res.map((x) => x.name);
      const changed = res.filter((x, i) => x.name !== list[i].file.name).length;
      const bad = res.filter((x) => x.error).length;
      summary.className = bad ? 'note warn' : 'note';
      summary.textContent = bad ? `${bad} file${bad > 1 ? 's have' : ' has'} a problem (duplicate, empty or too long name). Change the pattern, e.g. add {n:001}.` : `${changed.toLocaleString()} of ${list.length.toLocaleString()} files will be renamed.`;
      zipBtn.disabled = !!bad; if (inBtn) inBtn.disabled = !!bad || !changed;
      const MAX = 500;
      put(previewBox, table(['#', 'Current name', 'New name', ''], list.slice(0, MAX).map((x, i) => [i + 1, x.dir ? `${x.dir}/${x.file.name}` : x.file.name, res[i].name, res[i].error ? h('span', { class: 'pill' }, res[i].error) : (res[i].name === x.file.name ? h('span', { class: 'muted small' }, 'same') : '')])),
        list.length > MAX ? h('p', { class: 'small muted' }, `Showing the first ${MAX} of ${list.length.toLocaleString()} files.`) : null);
      [...previewBox.querySelectorAll('tbody tr')].forEach((tr, i) => { if (res[i].error) tr.classList.add('bad'); });
    };
    let t;
    const later = () => { clearTimeout(t); t = setTimeout(refresh, 120); };
    const patIn = input({ value: r.pattern, 'aria-label': 'Name pattern', spellcheck: 'false', oninput: (e) => { r.pattern = e.target.value; later(); } });
    const tokenRow = h('div', { class: 'fx-row' }, TOKENS.map(([tk, title]) => h('button', { type: 'button', class: 'pill', title, onclick: () => { const p = patIn.selectionStart ?? patIn.value.length; patIn.value = patIn.value.slice(0, p) + tk + patIn.value.slice(patIn.selectionEnd ?? p); r.pattern = patIn.value; patIn.focus(); later(); } }, tk)));
    const zipBtn = button('Download renamed files (ZIP)', makeZip, { iconName: 'FileArchive' });
    const csvBtn = button('Name list (CSV)', () => download(csvBlob([['Folder', 'Old name', 'New name'], ...list.map((x, i) => [x.dir, x.file.name, names[i]])]), 'rename-list.csv'), { variant: 'secondary', iconName: 'FileSpreadsheet' });
    const canInPlace = hasFsAccess() && items.some((x) => x.handle && x.parent);
    const inBtn = canInPlace ? button('Rename the real files...', confirmInPlace, { variant: 'secondary', iconName: 'FolderPen' }) : null;
    const confirmBox = h('div', {});

    put(body, 
      h('div', { class: 'fx-panel fx-row' }, h('div', { class: 'fx-grow' }, h('strong', {}, `${items.length.toLocaleString()} files`), ` · ${formatBytes(items.reduce((s, x) => s + x.file.size, 0))}`),
        button('Start over', start, { variant: 'ghost', iconName: 'RotateCcw' })),
      h('div', { class: 'fx-panel stack' },
        field('Name pattern', patIn, 'Click a token to insert it. The extension is kept unless you use {ext} yourself.'), tokenRow,
        h('div', { class: 'grid2' },
          field('Find', input({ value: r.find, placeholder: 'text to find (optional)', oninput: (e) => { r.find = e.target.value; later(); } })),
          field('Replace with', input({ value: r.replace, placeholder: 'leave empty to remove', oninput: (e) => { r.replace = e.target.value; later(); } }))),
        h('div', { class: 'fx-row' }, checkbox('Regular expression', r.regex, (v) => { r.regex = v; later(); }), checkbox('Ignore case', r.ignoreCase, (v) => { r.ignoreCase = v; later(); })),
        h('div', { class: 'grid3' },
          field('Letter case', select([['none', 'Keep'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Title Case'], ['sentence', 'Sentence case'], ['kebab', 'kebab-case'], ['snake', 'snake_case']], r.caseMode, (v) => { r.caseMode = v; later(); })),
          field('Spaces', select([['keep', 'Keep'], ['collapse', 'Trim and collapse'], ['underscore', 'Replace with _'], ['dash', 'Replace with -'], ['remove', 'Remove']], r.spaces, (v) => { r.spaces = v; later(); })),
          field('Extension', select([['keep', 'Keep'], ['lower', 'lowercase'], ['upper', 'UPPERCASE']], r.extCase, (v) => { r.extCase = v; later(); }))),
        h('div', { class: 'grid3' },
          field('Number in order of', select([['name', 'Name (natural)'], ['date', 'Date, oldest first'], ['date-desc', 'Date, newest first'], ['exif', 'Photo taken date'], ['size', 'Size'], ['original', 'As selected']], r.order, (v) => { r.order = v; later(); })),
          field('Counter starts at', numberInput(r.start, { step: 1, onChange: (v) => { r.start = v; later(); } })),
          field('Counter step', numberInput(r.step, { step: 1, onChange: (v) => { r.step = v; later(); } })))),
      summary,
      h('div', { class: 'fx-row' }, zipBtn, csvBtn, inBtn),
      confirmBox, status.el, out, previewBox);
    refresh();

    async function makeZip() {
      zipBtn.disabled = true; status.busy('Building ZIP...');
      try {
        const total = list.reduce((s, x) => s + x.file.size, 0);
        if (total > 1.5 * 1024 ** 3) throw new Error('These files total more than 1.5 GB, too large to zip in the browser. Use "Rename the real files" (Chrome/Edge) or the CSV list instead.');
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        list.forEach((x, i) => zip.file((x.dir ? `${x.dir}/` : '') + names[i], x.file, { date: new Date(x.file.lastModified) }));
        const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (m) => status.progress(m.percent / 100, 'Building ZIP...'));
        status.clear();
        put(out, results([{ name: 'renamed-files.zip', blob, note: `${list.length} files` }], { title: 'Renamed files ready' }));
      } catch (e) { status.error(errorMessage(e)); } finally { zipBtn.disabled = false; }
    }

    function confirmInPlace() {
      const changes = list.map((x, i) => [x, names[i]]).filter(([x, n]) => x.handle && n !== x.file.name);
      let ok = false;
      const go = button(`Rename ${changes.length} files now`, async () => {
        go.disabled = true; status.busy('Renaming...', 0);
        try {
          const res = await applyInPlace(list, names, (p) => status.progress(p));
          undoList = res;
          status.success(`Renamed ${res.undo.length} file${res.undo.length === 1 ? '' : 's'}${res.skipped.length ? `; skipped ${res.skipped.length} because a file with the new name already exists` : ''}.`);
          put(confirmBox, h('div', { class: 'fx-panel fx-row' }, h('span', { class: 'fx-grow' }, 'Changed your mind? You can undo while this page stays open.'),
            button('Undo rename', async (e) => {
              e.currentTarget.disabled = true; status.busy('Undoing...');
              try { for (const u of [...undoList.undo].reverse()) await undoList.renameOne(u.parent, u.handle, u.to, u.from); status.success('The original names were restored.'); confirmBox.replaceChildren(); } catch (err) { status.error(errorMessage(err)); }
            }, { variant: 'secondary', iconName: 'Undo2' })));
          // refresh file objects so the preview shows the new state
          for (const u of res.undo) { const it = items.find((x) => x.parent === u.parent && x.file.name === u.from); if (it) { it.handle = u.handle; it.file = await u.handle.getFile(); it.path = (it.dir ? `${it.dir}/` : '') + it.file.name; } }
          refresh();
        } catch (e) { status.error(errorMessage(e)); go.disabled = false; }
      }, { iconName: 'FolderPen', disabled: true });
      put(confirmBox, h('div', { class: 'fx-panel stack' },
        h('p', { class: 'note warn' }, `This renames ${changes.length} real file${changes.length === 1 ? '' : 's'} in ${dirHandle ? `"${dirHandle.name}"` : 'the chosen folder'} on your device. File contents are not changed.`),
        checkbox('I have checked the preview and want to rename these files', ok, (v) => { ok = v; go.disabled = !v; }),
        h('div', { class: 'fx-row' }, go, button('Cancel', () => confirmBox.replaceChildren(), { variant: 'ghost' }))));
    }
  }
  start();
}
