// Visual page-grid scaffold for page-level PDF tools (organize, remove, extract, rotate).
import './_pdf1.css';
import { h, icon, button, dropzone, createStatus, errorMessage, results, input, field, parseRanges, baseName } from '../../ui.js';
import { openPdfjs, renderThumb, loadPdfLib, getPdfLib, pdfBlob } from '../../lib/pdf.js';

/** Compress sorted 0-based indices into "1-3, 5" (1-based). */
export function toRangeString(indices) {
  const s = [...indices].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(i === j ? `${s[i] + 1}` : `${s[i] + 1}-${s[j] + 1}`);
    i = j;
  }
  return out.join(', ');
}

/** Normalize degrees to 0/90/180/270. */
export const normRot = (d) => ((Math.round(d / 90) * 90) % 360 + 360) % 360;

/**
 * Thumbnail renderer: renders pages lazily (when visible), one at a time.
 * get(srcIdx, pageIdx) → Promise<canvas> (a fresh copy per call so duplicates work).
 */
function thumbCache(sources) {
  const cache = new Map();
  let chain = Promise.resolve();
  function base(src, page) {
    const key = `${src}:${page}`;
    if (!cache.has(key)) {
      const p = chain.then(async () => {
        const pg = await sources[src].doc.getPage(page + 1);
        const c = await renderThumb(pg, 150);
        pg.cleanup();
        return c;
      });
      chain = p.catch(() => {});
      cache.set(key, p);
    }
    return cache.get(key);
  }
  return {
    async get(src, page) {
      const c = await base(src, page);
      const copy = document.createElement('canvas');
      copy.width = c.width; copy.height = c.height;
      copy.getContext('2d').drawImage(c, 0, 0);
      return copy;
    },
  };
}

/**
 * pageTool(root, cfg)
 * cfg = {
 *   mode: 'select' | 'rotate' | 'organize',
 *   removeStyle: bool            // selected pages look "deleted" (red)
 *   multiSource: bool            // organize: allow adding more PDFs
 *   rangeLabel, rangeHint,       // select mode text input
 *   options(ctx) → Node|null     // extra side-panel controls
 *   actionLabel,
 *   validate(ctx) → string|null  // message if run not allowed
 *   run(ctx, status) → items[]
 * }
 * ctx = { sources:[{file, doc, name}], items:[{id, src, page, rot, sel, origRot}], file, total, selected() }
 */
export function pageTool(root, cfg) {
  const status = createStatus();
  const wrap = h('div', { class: 'tool-work' });
  root.append(wrap);
  const ctx = { sources: [], items: [], opts: {} };
  let thumbs = null;
  let nextId = 1;
  let observer = null;

  const startDrop = dropzone({
    accept: '.pdf,application/pdf', multiple: !!cfg.multiSource, label: cfg.multiSource ? 'Choose PDF files' : 'Choose a PDF file',
    hint: cfg.dropHint, onFiles: (files) => addSources(files, true),
  });
  const startStatus = createStatus();
  function renderStart() {
    destroyAll();
    ctx.sources = []; ctx.items = [];
    wrap.replaceChildren(startDrop, startStatus.el);
  }

  async function addSources(files, fresh) {
    const st = fresh ? startStatus : status;
    st.busy('Reading PDF...');
    const added = [];
    for (const file of files) {
      try {
        const doc = await openPdfjs(file);
        const rots = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const pg = await doc.getPage(i);
          rots.push(pg.rotate || 0);
        }
        added.push({ file, doc, name: file.name, rots });
      } catch (e) {
        st.error(`${file.name}: ${errorMessage(e)}`);
        added.forEach((s) => s.doc.destroy());
        return;
      }
    }
    st.clear();
    if (fresh) { destroyAll(); ctx.sources = []; ctx.items = []; }
    for (const s of added) {
      const srcIdx = ctx.sources.length;
      ctx.sources.push(s);
      for (let p = 0; p < s.doc.numPages; p++) ctx.items.push({ id: nextId++, src: srcIdx, page: p, rot: 0, sel: false, origRot: s.rots[p] });
    }
    ctx.file = ctx.sources[0].file;
    ctx.total = ctx.items.length;
    thumbs = thumbCache(ctx.sources);
    renderWork();
  }

  function destroyAll() {
    if (observer) observer.disconnect();
    for (const s of ctx.sources) { try { s.doc.destroy(); } catch { /* ignore */ } }
  }

  // ------------------------------------------------------------------ work UI
  let gridEl, countEl, rangeInput, runBtn, sideOpts, resultsHolder;

  function renderWork() {
    const isSelect = cfg.mode === 'select';
    const isRotate = cfg.mode === 'rotate';
    const isOrg = cfg.mode === 'organize';
    gridEl = h('div', { class: 'p1-grid' });
    countEl = h('span', { class: 'p1-count' });
    const toolbar = h('div', { class: 'p1-toolbar' },
      isSelect ? [
        button('Select all', () => setAll(true), { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
        button('Select none', () => setAll(false), { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
        button('Invert', () => { ctx.items.forEach((it) => { it.sel = !it.sel; }); syncSel(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
        button('Odd', () => { ctx.items.forEach((it, i) => { it.sel = i % 2 === 0; }); syncSel(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
        button('Even', () => { ctx.items.forEach((it, i) => { it.sel = i % 2 === 1; }); syncSel(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm' }),
      ] : null,
      isRotate ? [
        button('Rotate all left', () => rotateItems(ctx.items, -90), { variant: 'secondary', iconName: 'RotateCcw', class: 'btn btn-secondary btn-sm' }),
        button('Rotate all right', () => rotateItems(ctx.items, 90), { variant: 'secondary', iconName: 'RotateCw', class: 'btn btn-secondary btn-sm' }),
        button('Reset', () => { ctx.items.forEach((it) => { it.rot = 0; }); refreshThumbs(); }, { variant: 'ghost', iconName: 'Undo2', class: 'btn btn-ghost btn-sm' }),
      ] : null,
      isOrg ? [
        button('Rotate all', () => rotateItems(ctx.items, 90), { variant: 'secondary', iconName: 'RotateCw', class: 'btn btn-secondary btn-sm' }),
        button('Reverse order', () => { ctx.items.reverse(); drawGrid(); }, { variant: 'secondary', iconName: 'ArrowDownUp', class: 'btn btn-secondary btn-sm' }),
        button('Insert blank page', () => { ctx.items.push({ id: nextId++, blank: true, rot: 0, sel: false, origRot: 0 }); drawGrid(); }, { variant: 'secondary', iconName: 'FilePlus', class: 'btn btn-secondary btn-sm' }),
        button('Reset', () => { resetOrganize(); }, { variant: 'ghost', iconName: 'Undo2', class: 'btn btn-ghost btn-sm' }),
      ] : null,
      h('span', { class: 'grow' }), countEl);

    sideOpts = h('div', { class: 'stack' });
    const sidePanel = h('div', { class: 'panel' });
    if (isSelect || isRotate) {
      rangeInput = input({ placeholder: 'e.g. 1-3, 5, 8-', 'aria-label': cfg.rangeLabel || 'Pages',
        oninput: () => applyRangeText() });
      sidePanel.append(field(cfg.rangeLabel || 'Pages', rangeInput, cfg.rangeHint || 'Click pages or type page numbers and ranges.'));
    }
    sidePanel.append(sideOpts);
    runBtn = button(cfg.actionLabel, run, { variant: 'primary', iconName: 'Zap', class: 'btn btn-primary btn-lg' });
    sidePanel.append(h('div', { class: 'run-row' }, runBtn), status.el);
    resultsHolder = h('div');

    const addMore = cfg.multiSource ? dropzone({ accept: '.pdf,application/pdf', multiple: true, compact: true, label: 'Add another PDF', onFiles: (f) => addSources(f, false) }) : null;

    wrap.replaceChildren(
      h('div', { class: 'p1-wrap' },
        h('div', { class: 'p1-main' },
          h('div', { class: 'panel-head' },
            h('div', { class: 'p1-file' }, icon('FileText', 18), h('strong', { title: ctx.sources.map((s) => s.name).join(', ') }, ctx.sources.length > 1 ? `${ctx.sources.length} PDFs` : ctx.sources[0].name)),
            button('Change file', () => renderStart(), { variant: 'ghost', iconName: 'RefreshCw' })),
          toolbar, gridEl, addMore),
        h('div', { class: 'p1-side' }, sidePanel)),
      resultsHolder);
    refreshOptions();
    drawGrid();
  }

  function refreshOptions() {
    const node = cfg.options ? cfg.options(ctx, {
      refresh: refreshOptions, update: updateRun, refreshThumbs: () => refreshThumbs(),
      rangeText: () => (rangeInput ? rangeInput.value : ''),
      markRange: (bad) => { if (rangeInput) rangeInput.style.borderColor = bad ? 'var(--err)' : ''; },
    }) : null;
    sideOpts.replaceChildren(...(node ? [node] : []));
    sideOpts.hidden = !node;
    updateRun();
  }

  function resetOrganize() {
    ctx.items = [];
    ctx.sources.forEach((s, si) => { for (let p = 0; p < s.doc.numPages; p++) ctx.items.push({ id: nextId++, src: si, page: p, rot: 0, sel: false, origRot: s.rots[p] }); });
    drawGrid();
  }

  function setAll(v) { ctx.items.forEach((it) => { it.sel = v; }); syncSel(); }

  function rotateItems(items, d) { items.forEach((it) => { it.rot = normRot(it.rot + d); }); refreshThumbs(); }

  function applyRangeText() {
    const txt = rangeInput.value.trim();
    rangeInput.classList.remove('bad');
    if (!txt) { ctx.items.forEach((it) => { it.sel = false; }); syncSel(false); return; }
    try {
      const set = new Set(parseRanges(txt, ctx.items.length));
      ctx.items.forEach((it, i) => { it.sel = set.has(i); });
      rangeInput.style.borderColor = '';
      syncSel(false);
    } catch {
      rangeInput.style.borderColor = 'var(--err)';
    }
  }

  function syncSel(updateText = true) {
    gridEl.querySelectorAll('.p1-thumb').forEach((el) => {
      const it = ctx.items.find((x) => x.id === +el.dataset.id);
      el.classList.toggle('sel', !!it?.sel);
      el.setAttribute('aria-pressed', String(!!it?.sel));
    });
    if (updateText && rangeInput) { rangeInput.value = toRangeString(ctx.items.map((it, i) => (it.sel ? i : -1)).filter((i) => i >= 0)); rangeInput.style.borderColor = ''; }
    updateRun();
  }

  function updateRun() {
    const n = ctx.items.filter((it) => it.sel).length;
    if (cfg.mode === 'select') countEl.textContent = `${n} of ${ctx.items.length} selected`;
    else if (cfg.mode === 'rotate') countEl.textContent = `${ctx.items.filter((it) => it.rot).length} of ${ctx.items.length} rotated`;
    else countEl.textContent = `${ctx.items.length} page${ctx.items.length === 1 ? '' : 's'}`;
    const msg = cfg.validate ? cfg.validate(ctx) : null;
    runBtn.disabled = !!msg;
    runBtn.title = msg || '';
    if (msg && !status.el.hidden && status.el.dataset.kind === 'error') return;
  }

  function refreshThumbs() {
    gridEl.querySelectorAll('.p1-thumb').forEach((el) => {
      const it = ctx.items.find((x) => x.id === +el.dataset.id);
      const c = el.querySelector('canvas');
      if (c && it) c.style.transform = `rotate(${it.rot}deg)`;
      const tag = el.querySelector('.p1-rot');
      if (tag && it) { tag.textContent = it.rot ? `${it.rot}°` : ''; tag.hidden = !it.rot; }
    });
    updateRun();
  }

  // ------------------------------------------------------------------ grid
  let dragId = null;
  function drawGrid() {
    if (observer) observer.disconnect();
    observer = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        observer.unobserve(e.target);
        loadThumb(e.target);
      }
    }, { root: gridEl, rootMargin: '300px' });

    const multi = ctx.sources.length > 1;
    gridEl.replaceChildren(...ctx.items.map((it, idx) => {
      const canvasBox = h('div', { class: 'p1-canvas' }, h('span', { class: 'spinner' }));
      const rotTag = h('span', { class: 'p1-tag p1-rot', hidden: !it.rot }, it.rot ? `${it.rot}°` : '');
      const label = h('div', { class: 'p1-label' },
        cfg.mode === 'organize' ? `${idx + 1}` : `Page ${it.page + 1}`,
        multi && !it.blank ? h('span', { class: 'p1-tag', title: ctx.sources[it.src].name }, `PDF ${it.src + 1}`) : null,
        it.blank ? h('span', { class: 'p1-tag' }, 'blank') : null,
        rotTag);
      const actions = [];
      if (cfg.mode === 'rotate' || cfg.mode === 'organize') {
        actions.push(h('button', { type: 'button', class: 'icon-btn', title: 'Rotate left', onclick: (e) => { e.stopPropagation(); rotateItems([it], -90); } }, icon('RotateCcw', 16)));
        actions.push(h('button', { type: 'button', class: 'icon-btn', title: 'Rotate right', onclick: (e) => { e.stopPropagation(); rotateItems([it], 90); } }, icon('RotateCw', 16)));
      }
      if (cfg.mode === 'organize') {
        actions.push(h('button', { type: 'button', class: 'icon-btn', title: 'Duplicate', onclick: (e) => { e.stopPropagation(); const i = ctx.items.indexOf(it); ctx.items.splice(i + 1, 0, { ...it, id: nextId++ }); drawGrid(); } }, icon('Copy', 16)));
        actions.push(h('button', { type: 'button', class: 'icon-btn danger', title: 'Delete page', onclick: (e) => { e.stopPropagation(); ctx.items.splice(ctx.items.indexOf(it), 1); drawGrid(); } }, icon('Trash2', 16)));
      }
      const el = h('div', {
        class: 'p1-thumb' + (cfg.removeStyle ? ' p1-remove' : '') + (it.sel ? ' sel' : ''),
        'data-id': it.id, tabindex: cfg.mode === 'select' ? 0 : null, role: cfg.mode === 'select' ? 'button' : null,
        'aria-pressed': cfg.mode === 'select' ? String(it.sel) : null,
        title: cfg.mode === 'organize' ? 'Drag to reorder' : null,
        onclick: cfg.mode === 'select' ? () => { it.sel = !it.sel; syncSel(); } : null,
        onkeydown: cfg.mode === 'select' ? (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); it.sel = !it.sel; syncSel(); } } : null,
      },
      cfg.mode === 'select' ? h('span', { class: 'p1-check' }, icon(cfg.removeStyle ? 'X' : 'Check', 14)) : null,
      canvasBox, label, actions.length ? h('div', { class: 'p1-actions' }, actions) : null);
      el._item = it;
      if (cfg.mode === 'organize') enableDrag(el, it);
      observer.observe(el);
      return el;
    }));
    updateRun();
  }

  async function loadThumb(el) {
    const it = el._item;
    const box = el.querySelector('.p1-canvas');
    let c;
    if (it.blank) {
      // Blank page uses the size of the first page.
      const first = ctx.items.find((x) => !x.blank);
      c = document.createElement('canvas');
      if (first) { const ref = await thumbs.get(first.src, first.page); c.width = ref.width; c.height = ref.height; } else { c.width = 106; c.height = 150; }
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    } else {
      try { c = await thumbs.get(it.src, it.page); } catch { box.replaceChildren(icon('FileWarning', 24)); return; }
    }
    c.style.transform = `rotate(${it.rot}deg)`;
    box.replaceChildren(c);
  }

  function enableDrag(el, it) {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => { dragId = it.id; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(it.id)); });
    el.addEventListener('dragend', () => { dragId = null; el.classList.remove('dragging'); gridEl.querySelectorAll('.drop-before,.drop-after').forEach((x) => x.classList.remove('drop-before', 'drop-after')); });
    el.addEventListener('dragover', (e) => {
      if (dragId == null || dragId === it.id) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const after = e.clientX > r.left + r.width / 2;
      el.classList.toggle('drop-after', after);
      el.classList.toggle('drop-before', !after);
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-after'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      const after = el.classList.contains('drop-after');
      el.classList.remove('drop-before', 'drop-after');
      if (dragId == null || dragId === it.id) return;
      const from = ctx.items.findIndex((x) => x.id === dragId);
      const [moved] = ctx.items.splice(from, 1);
      let to = ctx.items.findIndex((x) => x.id === it.id);
      if (after) to += 1;
      ctx.items.splice(to, 0, moved);
      drawGrid();
    });
  }

  // ------------------------------------------------------------------ run
  async function run() {
    const msg = cfg.validate ? cfg.validate(ctx) : null;
    if (msg) { status.error(msg); return; }
    runBtn.disabled = true;
    status.busy('Working...');
    const t0 = performance.now();
    try {
      const items = await cfg.run(ctx, status);
      status.clear();
      const resEl = results(items, { zipName: `${baseName(ctx.file.name)}.zip`, onReset: renderStart });
      resEl.append(h('p', { class: 'res-time' }, `Done in ${((performance.now() - t0) / 1000).toFixed(1)}s, processed entirely on your device.`));
      resultsHolder.replaceChildren(resEl);
      resEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    } finally {
      updateRun();
    }
  }

  renderStart();
  return () => destroyAll();
}

/**
 * Build a new PDF from ctx items (in order). Each item: {src, page, rot, blank}.
 * Returns Uint8Array.
 */
export async function buildFromItems(ctx, items, status) {
  const { PDFDocument, degrees } = await getPdfLib();
  const libDocs = [];
  for (let i = 0; i < ctx.sources.length; i++) {
    status && status.busy(`Loading ${ctx.sources[i].name}...`);
    libDocs.push(await loadPdfLib(ctx.sources[i].file));
  }
  const out = await PDFDocument.create();
  // Copy in batches per source to share resources.
  const firstReal = items.find((x) => !x.blank);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    status && status.progress(i / items.length, `Building page ${i + 1} of ${items.length}...`);
    if (it.blank) {
      let size = [595.28, 841.89];
      if (firstReal) { const ref = libDocs[firstReal.src].getPage(firstReal.page); const s = ref.getSize(); size = [s.width, s.height]; }
      const p = out.addPage(size);
      if (it.rot) p.setRotation(degrees(normRot(it.rot)));
      continue;
    }
    const [p] = await out.copyPages(libDocs[it.src], [it.page]);
    const base = p.getRotation().angle || 0;
    if (it.rot) p.setRotation(degrees(normRot(base + it.rot)));
    out.addPage(p);
  }
  status && status.busy('Saving...', 1);
  copyInfo(libDocs[0], out);
  return out.save({ useObjectStreams: true });
}

/** Copy title/author etc. from one pdf-lib doc to another. */
export function copyInfo(from, to) {
  try {
    const t = from.getTitle(); if (t) to.setTitle(t);
    const a = from.getAuthor(); if (a) to.setAuthor(a);
    const s = from.getSubject(); if (s) to.setSubject(s);
    const k = from.getKeywords(); if (k) to.setKeywords(k.split(/\s*[,;]\s*|\s+/).filter(Boolean));
  } catch { /* metadata is optional */ }
}

export { pdfBlob };
