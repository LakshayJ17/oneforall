// LaTeX table generator: editable grid (paste from spreadsheets, CSV/Excel import), options, code + live preview.
import './_latex.css';
import { h, button, field, select, checkbox, input, createStatus, errorMessage, download, extOf } from '../../ui.js';
import { generateTable, parseTsv, POSITIONS, FONT_SIZES } from './_latex-table.js';
import { renderLatex, documentHtml } from './_latex-render.js';

const STORE = 'ofa-latex-table-v1';
const ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.xlsm,.xlsb,.ods';
const MAX_ROWS = 300, MAX_COLS = 40;

const SAMPLE = {
  data: [['Method', 'Accuracy (%)', 'Time (s)', 'Notes'], ['Baseline', '81.2', '3.4', 'No tuning'], ['Ours', '90.1', '2.9', 'Best on 3/4 sets'], ['Ours + aug.', '91.7', '4.8', 'Uses 50% more data']],
  cols: [{ align: 'l', width: '' }, { align: 'c', width: '' }, { align: 'r', width: '' }, { align: 'l', width: '' }],
  merges: [],
  opts: { borders: 'booktabs', header: true, boldHeader: true, caption: 'Results on the test set', label: 'tab:results', position: 'h', float: true, centering: true, fontSize: '', escape: true },
};

function loadState() {
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (j && Array.isArray(j.data) && j.data.length && Array.isArray(j.cols) && j.cols.length && j.opts) return { ...structuredClone(SAMPLE), ...j, opts: { ...SAMPLE.opts, ...j.opts } };
  } catch { /* ignore */ }
  return structuredClone(SAMPLE);
}

export async function mount(root) {
  const m = loadState();
  const status = createStatus();
  let focus = { r: 0, c: 0 };
  let sel = null; // { r, c1, c2 } horizontal range for merging
  let sheetBook = null;

  /* ---------------- helpers ---------------- */
  const nCols = () => m.cols.length;
  const normalize = () => {
    for (const row of m.data) { while (row.length < nCols()) row.push(''); row.length = nCols(); }
    m.merges = m.merges.filter((g) => g.r < m.data.length && g.c < nCols() && g.span > 1).map((g) => ({ ...g, span: Math.min(g.span, nCols() - g.c) })).filter((g) => g.span > 1);
  };
  const mergeCovering = (r, c) => m.merges.find((g) => g.r === r && c >= g.c && c < g.c + g.span);
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(m)); } catch { /* ignore */ } };

  /* ---------------- grid ---------------- */
  const fileInput = h('input', { type: 'file', accept: ACCEPT, hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); } });
  const sheetPick = h('span', {});
  const gridWrap = h('div', { class: 'lx-grid-wrap' });

  function renderGrid() {
    normalize();
    const head = h('tr', {}, h('th', { class: 'lx-rowh', scope: 'col' }, ''), m.cols.map((col, c) => {
      const width = input({ value: col.width, placeholder: '3cm', 'aria-label': `Column ${c + 1} width`, hidden: col.align !== 'p', oninput: (e) => { col.width = e.target.value; changed(false); } });
      const al = select([['l', 'Left'], ['c', 'Center'], ['r', 'Right'], ['p', 'Wrap p{}']], col.align, (v) => { col.align = v; width.hidden = v !== 'p'; if (v === 'p' && !col.width) { col.width = '3cm'; width.value = '3cm'; } changed(false); });
      al.setAttribute('aria-label', `Column ${c + 1} alignment`);
      return h('th', { scope: 'col' }, h('div', { class: 'lx-colh' }, al, width));
    }));
    const rows = m.data.map((row, r) => {
      const tr = h('tr', { class: r === 0 && m.opts.header ? 'lx-head-row' : '' }, h('th', { class: 'lx-rowh', scope: 'row' }, String(r + 1)));
      for (let c = 0; c < nCols(); c++) {
        const g = mergeCovering(r, c);
        if (g && g.c !== c) continue;
        const inp = h('input', { class: 'lx-cell', value: row[c], 'aria-label': `Row ${r + 1}, column ${c + 1}`, 'data-r': r, 'data-c': c,
          oninput: (e) => { row[c] = e.target.value; changed(false); },
          onfocus: () => { focus = { r, c }; },
          onpaste: (e) => onPaste(e, r, c),
          onkeydown: (e) => onKey(e, r, c) });
        const td = h('td', { colspan: g ? g.span : null, class: `${g ? 'lx-merged' : ''}${sel && sel.r === r && c >= sel.c1 && c <= sel.c2 ? ' lx-sel' : ''}`,
          onmousedown: (e) => {
            if (e.shiftKey) { e.preventDefault(); const a = sel && sel.r === r ? sel.anchor : (focus.r === r ? focus.c : c); sel = { r, c1: Math.min(a, c), c2: Math.max(a, c), anchor: a }; renderGrid(); focusCell(r, c); }
            else if (sel) { sel = null; markSel(); }
          } }, inp);
        tr.append(td);
      }
      return tr;
    });
    gridWrap.replaceChildren(h('table', { class: 'lx-grid' }, h('thead', {}, head), h('tbody', {}, rows)));
  }
  function markSel() {
    for (const td of gridWrap.querySelectorAll('td')) {
      const inp = td.querySelector('.lx-cell');
      const r = +inp.dataset.r, c = +inp.dataset.c;
      td.classList.toggle('lx-sel', !!sel && sel.r === r && c >= sel.c1 && c <= sel.c2);
    }
  }
  function focusCell(r, c) {
    const g = mergeCovering(r, c);
    const cc = g ? g.c : c;
    const el = gridWrap.querySelector(`.lx-cell[data-r="${r}"][data-c="${cc}"]`);
    if (el) el.focus();
  }
  function onKey(e, r, c) {
    if (e.key === 'Enter') { e.preventDefault(); if (r === m.data.length - 1) { addRow(); } focusCell(Math.min(r + 1, m.data.length - 1), c); }
    else if (e.key === 'ArrowDown' && !e.shiftKey) { e.preventDefault(); focusCell(Math.min(r + 1, m.data.length - 1), c); }
    else if (e.key === 'ArrowUp' && !e.shiftKey) { e.preventDefault(); focusCell(Math.max(0, r - 1), c); }
  }
  function onPaste(e, r, c) {
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) return;
    e.preventDefault();
    const rows = parseTsv(text);
    fillAt(rows, r, c);
    status.success(`Pasted ${rows.length} row${rows.length === 1 ? '' : 's'} × ${Math.max(...rows.map((x) => x.length))} column${rows.length === 1 ? '' : 's'}.`);
    setTimeout(() => status.clear(), 2500);
  }
  function fillAt(rows, r0, c0) {
    const needCols = Math.min(MAX_COLS, c0 + Math.max(...rows.map((x) => x.length)));
    while (m.cols.length < needCols) m.cols.push({ align: 'l', width: '' });
    const needRows = Math.min(MAX_ROWS, r0 + rows.length);
    while (m.data.length < needRows) m.data.push(Array(nCols()).fill(''));
    normalize();
    rows.forEach((row, i) => row.forEach((v, j) => { if (r0 + i < MAX_ROWS && c0 + j < MAX_COLS) m.data[r0 + i][c0 + j] = v; }));
    changed(true);
  }

  /* ---------------- structure edits ---------------- */
  function addRow(at = m.data.length) { if (m.data.length >= MAX_ROWS) return; m.data.splice(at, 0, Array(nCols()).fill('')); m.merges.forEach((g) => { if (g.r >= at) g.r++; }); changed(true); }
  function removeRow() {
    if (m.data.length <= 1) return;
    const r = Math.min(focus.r, m.data.length - 1);
    m.data.splice(r, 1);
    m.merges = m.merges.filter((g) => g.r !== r).map((g) => (g.r > r ? { ...g, r: g.r - 1 } : g));
    focus.r = Math.max(0, Math.min(r, m.data.length - 1));
    changed(true);
    focusCell(focus.r, focus.c);
  }
  function addCol() { if (nCols() >= MAX_COLS) return; const at = nCols(); m.cols.splice(at, 0, { align: 'l', width: '' }); m.data.forEach((row) => row.splice(at, 0, '')); changed(true); }
  function removeCol() {
    if (nCols() <= 1) return;
    const c = Math.min(focus.c, nCols() - 1);
    m.cols.splice(c, 1);
    m.data.forEach((row) => row.splice(c, 1));
    m.merges = m.merges.map((g) => {
      if (c < g.c) return { ...g, c: g.c - 1 };
      if (c < g.c + g.span) return { ...g, span: g.span - 1 };
      return g;
    });
    focus.c = Math.max(0, Math.min(c, nCols() - 1));
    changed(true);
  }
  function merge() {
    if (!sel || sel.c2 <= sel.c1) { status.info('Select cells in one row first: click a cell, then Shift+click another cell in the same row.'); return; }
    const { r, c1, c2 } = sel;
    // Merge text of the covered cells into the first one and drop overlapping merges.
    const parts = m.data[r].slice(c1, c2 + 1).filter((x) => x.trim());
    m.data[r][c1] = parts.join(' ');
    for (let c = c1 + 1; c <= c2; c++) m.data[r][c] = '';
    m.merges = m.merges.filter((g) => g.r !== r || g.c + g.span - 1 < c1 || g.c > c2);
    m.merges.push({ r, c: c1, span: c2 - c1 + 1 });
    sel = null;
    changed(true);
    status.clear();
  }
  function unmerge() {
    const g = mergeCovering(focus.r, focus.c);
    if (!g) { status.info('Click a merged cell first.'); return; }
    m.merges = m.merges.filter((x) => x !== g);
    changed(true);
  }

  /* ---------------- import ---------------- */
  async function importFile(f) {
    try {
      status.busy(`Reading ${f.name}...`);
      const XLSX = await import('xlsx');
      const ext = extOf(f.name);
      const wb = ['csv', 'tsv', 'txt'].includes(ext)
        ? XLSX.read(await f.text(), { type: 'string', FS: ext === 'tsv' ? '\t' : undefined, raw: true })
        : XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
      if (!wb.SheetNames.length) throw new Error('This file has no sheets.');
      sheetBook = wb;
      if (wb.SheetNames.length > 1) {
        const s = select(wb.SheetNames.map((n) => [n, n]), wb.SheetNames[0], (v) => loadSheet(XLSX, v));
        s.classList.add('lx-select');
        s.setAttribute('aria-label', 'Sheet');
        sheetPick.replaceChildren(s);
      } else sheetPick.replaceChildren();
      loadSheet(XLSX, wb.SheetNames[0], f.name);
    } catch (e) { console.error(e); status.error(`Could not read ${f.name}: ${errorMessage(e)}`); }
  }
  function loadSheet(XLSX, name, fileName) {
    const ws = sheetBook.Sheets[name];
    let rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false });
    rows = rows.map((r) => r.map((v) => String(v ?? '')));
    // Drop empty trailing columns.
    let width = 0;
    for (const r of rows) for (let i = r.length - 1; i >= 0; i--) if (r[i].trim()) { width = Math.max(width, i + 1); break; }
    if (!rows.length || !width) { status.error('That sheet is empty.'); return; }
    const truncated = rows.length > MAX_ROWS || width > MAX_COLS;
    rows = rows.slice(0, MAX_ROWS).map((r) => Array.from({ length: Math.min(width, MAX_COLS) }, (_, i) => r[i] ?? ''));
    m.data = rows;
    m.cols = Array.from({ length: rows[0].length }, (_, i) => ({ align: rows.slice(1).every((r) => !r[i].trim() || /^[-+]?[\d.,]+%?$/.test(r[i].trim())) && rows.length > 1 ? 'r' : 'l', width: '' }));
    // Horizontal merged cells become \multicolumn.
    const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : { s: { r: 0, c: 0 } };
    m.merges = (ws['!merges'] || []).filter((g) => g.s.r === g.e.r && g.e.c > g.s.c).map((g) => ({ r: g.s.r - range.s.r, c: g.s.c - range.s.c, span: g.e.c - g.s.c + 1 }));
    sel = null;
    focus = { r: 0, c: 0 };
    changed(true);
    status.success(`Loaded ${rows.length} rows × ${rows[0].length} columns${fileName ? ` from ${fileName}` : ''}${name && sheetBook.SheetNames.length > 1 ? ` (sheet "${name}")` : ''}.${truncated ? ` Only the first ${MAX_ROWS} rows and ${MAX_COLS} columns are used.` : ''}`);
  }

  /* ---------------- options ---------------- */
  const o = m.opts;
  const capInput = input({ value: o.caption, placeholder: 'Caption', oninput: (e) => { o.caption = e.target.value; changed(false); } });
  const labInput = input({ value: o.label, placeholder: 'tab:results', oninput: (e) => { o.label = e.target.value; changed(false); } });
  const posSelect = select(POSITIONS, o.position, (v) => { o.position = v; changed(false); });
  const floatDeps = [capInput, labInput, posSelect];
  const setFloatDeps = () => floatDeps.forEach((x) => { x.disabled = !o.float; });
  setFloatDeps();
  const optsEl = h('div', { class: 'lx-tg-opts' },
    field('Lines', select([['booktabs', 'Booktabs rules'], ['all', 'All borders'], ['horizontal', 'Horizontal lines'], ['none', 'No lines']], o.borders, (v) => { o.borders = v; changed(false); })),
    field('Font size', select(FONT_SIZES, o.fontSize, (v) => { o.fontSize = v; changed(false); })),
    field('Caption', capInput),
    field('Label', labInput, 'Use \\ref{label} to refer to the table.'),
    field('Position', posSelect, 'H needs the float package.'),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Options'),
      checkbox('First row is a header', o.header, (v) => { o.header = v; changed(true); }),
      checkbox('Bold header', o.boldHeader, (v) => { o.boldHeader = v; changed(false); }),
      checkbox('Wrap in table (float)', o.float, (v) => { o.float = v; setFloatDeps(); changed(false); }),
      checkbox('Center', o.centering, (v) => { o.centering = v; changed(false); }),
      checkbox('Escape special characters', o.escape, (v) => { o.escape = v; changed(false); })));

  /* ---------------- output ---------------- */
  const code = h('textarea', { class: 'textarea lx-code', readonly: true, spellcheck: 'false', 'aria-label': 'Generated LaTeX code' });
  const pkgs = h('div', { class: 'lx-pkgs' });
  const prevFrame = h('iframe', { title: 'Table preview', sandbox: 'allow-same-origin' });
  const prevMsg = h('div', { class: 'lx-note', style: { padding: '6px 10px', background: 'var(--bg-elev)' } });
  let result = null;
  let prevTimer = 0, prevSeq = 0;

  function changed(structure) {
    if (structure) renderGrid();
    result = generateTable(m);
    code.value = result.code;
    pkgs.replaceChildren(h('span', {}, 'Required packages:'),
      ...(result.packages.length ? result.packages.map((p) => h('code', {}, `\\usepackage{${p}}`)) : [h('span', {}, 'none')]));
    persist();
    clearTimeout(prevTimer);
    prevTimer = setTimeout(preview, 250);
  }
  async function preview() {
    const my = ++prevSeq;
    const doc = `\\documentclass{article}\n${result.packages.map((p) => `\\usepackage{${p}}`).join('\n')}\n\\begin{document}\n${result.code}\\end{document}\n`;
    const res = await renderLatex(doc);
    if (my !== prevSeq) return;
    if (!res.ok) { prevMsg.textContent = `Preview error: ${res.error.message}`; return; }
    prevMsg.textContent = 'Preview rendered in your browser with latex.js; spacing is close to, but not exactly, pdfLaTeX.';
    prevFrame.srcdoc = await documentHtml(res, { mode: 'snippet' });
  }

  const copyBtn = button('Copy', async () => {
    try { await navigator.clipboard.writeText(code.value); status.success('LaTeX copied.'); }
    catch { code.focus(); code.select(); status.info('Press Ctrl+C to copy the selected code.'); }
    setTimeout(() => status.clear(), 2200);
  }, { variant: 'secondary', iconName: 'Copy', class: 'btn btn-secondary btn-sm' });
  const dlBtn = button('Download .tex', () => {
    const pre = result.packages.map((p) => `% Requires \\usepackage{${p}} in the preamble.\n`).join('');
    download(new Blob([pre + code.value], { type: 'text/x-tex;charset=utf-8' }), 'table.tex');
  }, { iconName: 'Download', class: 'btn btn-primary btn-sm' });

  const tools = h('div', { class: 'lx-tg-tools' },
    button('Import CSV / Excel', () => fileInput.click(), { variant: 'secondary', iconName: 'FileSpreadsheet', class: 'btn btn-secondary btn-sm' }),
    sheetPick,
    button('Row', () => { addRow(); focusCell(m.data.length - 1, 0); }, { variant: 'ghost', iconName: 'Plus', class: 'btn btn-ghost btn-sm', title: 'Add a row at the bottom' }),
    button('Row', removeRow, { variant: 'ghost', iconName: 'Minus', class: 'btn btn-ghost btn-sm', title: 'Remove the row with the cursor' }),
    button('Column', addCol, { variant: 'ghost', iconName: 'Plus', class: 'btn btn-ghost btn-sm', title: 'Add a column at the right' }),
    button('Column', removeCol, { variant: 'ghost', iconName: 'Minus', class: 'btn btn-ghost btn-sm', title: 'Remove the column with the cursor' }),
    button('Merge', merge, { variant: 'ghost', iconName: 'Combine', class: 'btn btn-ghost btn-sm', title: 'Merge the selected cells (\\multicolumn). Click a cell, then Shift+click another in the same row.' }),
    button('Unmerge', unmerge, { variant: 'ghost', iconName: 'Split', class: 'btn btn-ghost btn-sm', title: 'Split the merged cell with the cursor' }),
    button('Clear', () => { m.data = m.data.map((r) => r.map(() => '')); m.merges = []; changed(true); }, { variant: 'ghost', iconName: 'Eraser', class: 'btn btn-ghost btn-sm' }),
    button('Sample', () => { Object.assign(m, structuredClone({ data: SAMPLE.data, cols: SAMPLE.cols, merges: [] })); changed(true); }, { variant: 'ghost', iconName: 'RotateCcw', class: 'btn btn-ghost btn-sm' }),
    fileInput);

  root.append(h('div', { class: 'lx-tg' },
    h('div', {}, tools, h('p', { class: 'lx-note', style: { margin: '6px 0 8px' } }, 'Type in the cells or paste a range copied from Excel or Google Sheets. Shift+click cells in a row to select them for merging.'), gridWrap),
    status.el,
    h('div', { class: 'card' }, optsEl),
    h('div', { class: 'lx-tg-out' },
      h('div', {},
        h('div', { class: 'lx-panel-head' }, h('h3', {}, 'LaTeX code'), h('div', { class: 'lx-row' }, copyBtn, dlBtn)),
        code, h('div', { style: { marginTop: '8px' } }, pkgs)),
      h('div', {},
        h('div', { class: 'lx-panel-head' }, h('h3', {}, 'Preview')),
        h('div', { class: 'lx-tg-prev' }, prevFrame, prevMsg)))));
  changed(true);

  return () => { clearTimeout(prevTimer); persist(); };
}
