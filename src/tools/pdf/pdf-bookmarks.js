// Edit PDF bookmarks (outline): read existing ones, edit the tree, auto-generate from headings or pages, save.
import { h, icon, button, field, select, checkbox, results, baseName } from '../../ui.js';
import { openPdfjs, loadPdfLib, getPdfLib, pdfBlob } from '../../lib/pdf.js';
import { singleFileFlow } from './_pdf2-common.js';
import { card, pagePreview } from './_pdf5-ui.js';
import { readOutline, headingsOutline, perPageOutline, makeItem, subtreeEnd, hasChildren, normalizeLevels, writeOutline } from './_pdf5-outline.js';

export async function mount(root) {
  return singleFileFlow(root, {
    dropLabel: 'Choose a PDF',
    dropHint: 'Add, edit, reorder and nest bookmarks, or generate them from headings.',
    onFile: (file, area, { reset, status }) => editor(file, area, reset, status),
  });
}

const iconBtn = (name, label, onClick, disabled) => h('button', { type: 'button', class: 'p5-ibtn', title: label, 'aria-label': label, disabled, onclick: onClick }, icon(name, 16));

async function editor(file, area, reset, status) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await openPdfjs(bytes);
  const N = pdf.numPages;
  status.busy('Reading bookmarks...');
  let list = await readOutline(pdf);
  const hadOutline = list.length > 0;
  status.clear();
  let selected = list[0] ? list[0].id : null;
  const history = [];
  const snapshot = () => { history.push(JSON.stringify(list)); if (history.length > 50) history.shift(); undoBtn.disabled = false; };
  const opts = { zoom: 'keep', panel: true, levels: 3 };

  /* ---------------- Preview ---------------- */
  const preview = pagePreview(pdf, { maxWidth: 380 });
  const setPageBtn = button('Point selected bookmark here', () => {
    const it = list.find((x) => x.id === selected);
    if (!it) return;
    snapshot(); it.page = preview.index; it.top = null; it.url = null; render();
  }, { variant: 'secondary', iconName: 'Crosshair' });
  const addHereBtn = button('Add bookmark for this page', () => addItem(preview.index), { variant: 'ghost', iconName: 'BookmarkPlus' });
  const previewCard = h('div', { class: 'p5-stack p5-sticky' }, preview.el, setPageBtn, addHereBtn);

  /* ---------------- Tree ---------------- */
  const listEl = h('div', { class: 'p5-bm-list', role: 'tree', 'aria-label': 'Bookmarks' });
  const countEl = h('span', { class: 'p5-muted' });
  let dragId = null;

  function visibleRows() {
    const rows = [];
    let hideBelow = Infinity;
    list.forEach((it, i) => {
      if (it.level > hideBelow) return;
      hideBelow = Infinity;
      rows.push(i);
      if (!it.open && hasChildren(list, i)) hideBelow = it.level;
    });
    return rows;
  }

  function prevSibling(i) {
    for (let j = i - 1; j >= 0; j--) { if (list[j].level === list[i].level) return j; if (list[j].level < list[i].level) return -1; }
    return -1;
  }
  function nextSibling(i) {
    const j = subtreeEnd(list, i);
    return j < list.length && list[j].level === list[i].level ? j : -1;
  }

  function moveBlock(from, to, newLevel) {
    // from: index of block start, to: insertion index in the list *without* the block.
    const end = subtreeEnd(list, from);
    const block = list.splice(from, end - from);
    const shift = newLevel - block[0].level;
    block.forEach((b) => { b.level += shift; });
    list.splice(to, 0, ...block);
    normalizeLevels(list);
  }

  const act = {
    up(i) { const p = prevSibling(i); if (p < 0) return; snapshot(); moveBlock(i, p, list[i].level); render(); },
    down(i) { const n = nextSibling(i); if (n < 0) return; snapshot(); const nEnd = subtreeEnd(list, n); const len = subtreeEnd(list, i) - i; moveBlock(i, nEnd - len, list[i].level); render(); },
    indent(i) { if (i === 0 || list[i - 1].level < list[i].level) return; snapshot(); const p = prevSibling(i); if (p >= 0) list[p].open = true; const e = subtreeEnd(list, i); for (let k = i; k < e; k++) list[k].level++; render(); },
    outdent(i) { if (list[i].level === 0) return; snapshot(); const e = subtreeEnd(list, i); for (let k = i; k < e; k++) list[k].level--; normalizeLevels(list); render(); },
    remove(i) {
      snapshot();
      const e = subtreeEnd(list, i);
      for (let k = i + 1; k < e; k++) list[k].level--; // children move up a level instead of disappearing
      list.splice(i, 1);
      normalizeLevels(list);
      if (selected && !list.some((x) => x.id === selected)) selected = list[Math.min(i, list.length - 1)] ? list[Math.min(i, list.length - 1)].id : null;
      render();
    },
    toggle(i) { list[i].open = !list[i].open; render(); },
  };

  function row(i) {
    const it = list[i];
    const kids = hasChildren(list, i);
    const title = h('input', { class: 'input p5-bm-title', value: it.title, 'aria-label': 'Bookmark title', placeholder: 'Bookmark title',
      oninput: (e) => { it.title = e.target.value; },
      onfocus: () => select_(it.id),
      onkeydown: (e) => {
        if (e.key === 'Tab') { e.preventDefault(); (e.shiftKey ? act.outdent : act.indent)(list.indexOf(it)); focusTitle(it.id); }
        else if (e.key === 'Enter') { e.preventDefault(); addItem(it.page ?? preview.index, it); }
      } });
    const page = h('input', { class: 'input p5-bm-page', type: 'number', min: 1, max: N, value: it.page != null ? it.page + 1 : '', placeholder: it.url ? 'link' : '-', 'aria-label': 'Target page', title: it.url ? `Opens ${it.url}` : 'Target page',
      onfocus: () => select_(it.id),
      onchange: (e) => {
        const v = Math.round(e.target.valueAsNumber);
        snapshot();
        if (Number.isFinite(v) && v >= 1 && v <= N) { it.page = v - 1; it.top = null; it.url = null; preview.show(it.page); }
        else e.target.value = it.page != null ? it.page + 1 : '';
      } });
    const r = h('div', { class: 'p5-bm-row' + (it.id === selected ? ' sel' : ''), role: 'treeitem', 'aria-level': it.level + 1, 'aria-expanded': kids ? String(it.open) : null, draggable: 'true', 'data-id': it.id, style: { '--lvl': it.level },
      onclick: () => select_(it.id) },
      h('span', { class: 'p5-grip', title: 'Drag to move' }, icon('GripVertical', 16)),
      kids ? iconBtn(it.open ? 'ChevronDown' : 'ChevronRight', it.open ? 'Collapse' : 'Expand', (e) => { e.stopPropagation(); act.toggle(i); }) : h('span', { class: 'p5-ibtn-space' }),
      title, page,
      h('span', { class: 'p5-bm-acts' },
        iconBtn('ArrowUp', 'Move up', () => act.up(i), prevSibling(i) < 0),
        iconBtn('ArrowDown', 'Move down', () => act.down(i), nextSibling(i) < 0),
        iconBtn('IndentDecrease', 'Outdent (Shift+Tab)', () => act.outdent(i), it.level === 0),
        iconBtn('IndentIncrease', 'Indent (Tab)', () => act.indent(i), i === 0 || list[i - 1].level < it.level),
        iconBtn('Trash2', 'Delete', () => act.remove(i))));
    r.addEventListener('dragstart', (e) => {
      if (e.target instanceof HTMLInputElement) { e.preventDefault(); return; }
      dragId = it.id; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.id);
    });
    r.addEventListener('dragend', () => { dragId = null; r.classList.remove('dragging'); clearDrop(); });
    r.addEventListener('dragover', (e) => {
      if (!dragId || dragId === it.id) return;
      e.preventDefault();
      const zone = dropZone(e, r);
      clearDrop();
      r.classList.add('drop-' + zone);
    });
    r.addEventListener('dragleave', () => r.classList.remove('drop-before', 'drop-after', 'drop-inside'));
    r.addEventListener('drop', (e) => {
      e.preventDefault();
      const zone = dropZone(e, r);
      clearDrop();
      dropOn(dragId, it.id, zone);
    });
    return r;
  }
  const dropZone = (e, r) => { const b = r.getBoundingClientRect(); const f = (e.clientY - b.top) / b.height; return f < 0.3 ? 'before' : f > 0.7 ? 'after' : 'inside'; };
  const clearDrop = () => listEl.querySelectorAll('.drop-before,.drop-after,.drop-inside').forEach((x) => x.classList.remove('drop-before', 'drop-after', 'drop-inside'));

  function dropOn(srcId, dstId, zone) {
    const from = list.findIndex((x) => x.id === srcId);
    const tgt = list.findIndex((x) => x.id === dstId);
    if (from < 0 || tgt < 0) return;
    const end = subtreeEnd(list, from);
    if (tgt >= from && tgt < end) return; // can't drop into its own subtree
    snapshot();
    const t = list[tgt];
    const len = end - from;
    const adj = (idx) => (idx > from ? idx - len : idx); // index after removing the block
    if (zone === 'before') moveBlock(from, adj(tgt), t.level);
    else if (zone === 'inside') { t.open = true; moveBlock(from, adj(subtreeEnd(list, tgt)), t.level + 1); }
    else if (hasChildren(list, tgt) && t.open) moveBlock(from, adj(tgt + 1), t.level + 1);
    else moveBlock(from, adj(subtreeEnd(list, tgt)), t.level);
    render();
  }

  function select_(id) {
    if (selected !== id) {
      selected = id;
      listEl.querySelectorAll('.p5-bm-row').forEach((r) => r.classList.toggle('sel', r.dataset.id === id));
    }
    const it = list.find((x) => x.id === id);
    if (it && it.page != null && it.page !== preview.index) preview.show(it.page);
    setPageBtn.disabled = !it;
  }
  function focusTitle(id) { const el = listEl.querySelector(`[data-id="${id}"] .p5-bm-title`); if (el) el.focus(); }

  function addItem(page, after) {
    snapshot();
    const ref = after || list.find((x) => x.id === selected);
    const it = makeItem({ title: `Page ${page + 1}`, page, level: ref ? ref.level : 0 });
    if (ref) list.splice(subtreeEnd(list, list.indexOf(ref)), 0, it);
    else list.push(it);
    selected = it.id;
    render();
    const el = listEl.querySelector(`[data-id="${it.id}"] .p5-bm-title`);
    if (el) { el.focus(); el.select(); }
  }

  function render() {
    const rows = visibleRows();
    countEl.textContent = list.length ? `${list.length} bookmark${list.length > 1 ? 's' : ''}` : '';
    if (!list.length) {
      listEl.replaceChildren(h('div', { class: 'p5-empty' }, icon('BookmarkX', 32),
        h('p', {}, hadOutline ? 'All bookmarks removed. Save to strip the outline from the PDF, or generate new ones.' : 'This PDF has no bookmarks yet. Generate them from headings, one per page, or add them one by one.')));
    } else listEl.replaceChildren(...rows.map(row));
    setPageBtn.disabled = !list.some((x) => x.id === selected);
  }

  /* ---------------- Toolbar ---------------- */
  const undoBtn = button('Undo', () => { if (!history.length) return; list = JSON.parse(history.pop()); undoBtn.disabled = !history.length; render(); }, { variant: 'ghost', iconName: 'Undo2', disabled: true });
  const genHeadings = button('From headings', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const r = await headingsOutline(pdf, { levels: opts.levels, onProgress: (i, n) => status.progress(i / n, `Scanning text... page ${i} of ${n}`) });
      if (!r.items.length) { status.info(r.reason); return; }
      snapshot(); list = r.items; selected = list[0].id; render();
      status.success(`Found ${list.length} heading${list.length > 1 ? 's' : ''} (body text ≈ ${r.body}pt). Review them, then save.${history.length ? ' Use Undo to restore the previous bookmarks.' : ''}`);
    } catch (err) { status.error(err.message || String(err)); } finally { b.disabled = false; }
  }, { variant: 'secondary', iconName: 'Heading' });
  const genPages = button('One per page', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const items = await perPageOutline(pdf, { onProgress: (i, n) => status.progress(i / n, `Reading page ${i} of ${n}`) });
      snapshot(); list = items; selected = list[0].id; render();
      status.success(`Created ${items.length} bookmarks, one per page.`);
    } catch (err) { status.error(err.message || String(err)); } finally { b.disabled = false; }
  }, { variant: 'secondary', iconName: 'Files' });
  const tools = h('div', { class: 'p5-row p5-wrap' },
    button('Add', () => addItem(preview.index), { variant: 'secondary', iconName: 'Plus' }),
    genHeadings,
    field('Heading levels', select([['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], String(opts.levels), (v) => { opts.levels = +v; })),
    genPages,
    button('Expand all', () => { list.forEach((x) => { x.open = true; }); render(); }, { variant: 'ghost', iconName: 'ChevronsUpDown' }),
    button('Collapse all', () => { list.forEach((x) => { x.open = false; }); render(); }, { variant: 'ghost', iconName: 'ChevronsDownUp' }),
    button('Clear', () => { if (!list.length) return; snapshot(); list = []; selected = null; render(); }, { variant: 'ghost', iconName: 'Trash2' }),
    undoBtn);

  /* ---------------- Save ---------------- */
  const saveBtn = button('Save bookmarks', async () => {
    saveBtn.disabled = true;
    try {
      const blank = list.filter((x) => !x.title.trim());
      if (blank.length) { status.error(`${blank.length} bookmark${blank.length > 1 ? 's have' : ' has'} no title.`); return; }
      status.busy('Writing bookmarks...');
      const lib = await getPdfLib();
      const doc = await loadPdfLib(bytes.slice().buffer);
      const items = normalizeLevels(list.map((x) => ({ ...x, title: x.title.trim() })));
      writeOutline(doc, lib, items, { zoom: opts.zoom, showPanel: opts.panel });
      const out = await doc.save();
      // Read the result back to make sure every bookmark is there and points where intended.
      status.busy('Checking the result...');
      const check = await openPdfjs(out);
      const back = await readOutline(check);
      check.destroy();
      const mismatch = back.length !== items.length || back.some((b, i) => b.title !== items[i].title || b.level !== items[i].level || (items[i].page != null && b.page !== items[i].page));
      if (mismatch) throw new Error('The bookmarks could not be verified after saving. Please report this file.');
      status.success(items.length ? `Saved and verified ${items.length} bookmark${items.length > 1 ? 's' : ''}.` : 'All bookmarks removed.');
      area.replaceChildren(results([{ blob: pdfBlob(out), name: `${baseName(file.name)}-bookmarked.pdf`, note: `${items.length} bookmarks` }], { onReset: reset, title: 'Your PDF is ready' }));
    } catch (err) {
      console.error(err);
      status.error(err.message || String(err));
    } finally { saveBtn.disabled = false; }
  }, { iconName: 'Save' });

  const saveRow = h('div', { class: 'p5-row p5-wrap p5-saverow' },
    field('When clicked', select([['keep', 'Jump to the spot, keep zoom'], ['fit', 'Show the whole page']], opts.zoom, (v) => { opts.zoom = v; })),
    checkbox('Show the bookmarks panel when the PDF opens', opts.panel, (v) => { opts.panel = v; }),
    saveBtn);

  const edCard = card(null, h('div', { class: 'p5-row p5-between' }, h('h4', { class: 'p5-card-title' }, 'Bookmarks'), countEl), tools,
    h('p', { class: 'p5-note' }, 'Tip: drag rows to reorder or drop onto a bookmark to nest it. Tab / Shift+Tab indent and outdent; Enter adds a bookmark below.'),
    listEl, saveRow);
  area.replaceChildren(h('div', { class: 'p5-bm-layout' }, edCard, previewCard));
  render();
  await preview.show(list[0] && list[0].page != null ? list[0].page : 0);
  return () => pdf.destroy();
}
