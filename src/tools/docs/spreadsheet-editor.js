import './_edit.css';
import { h, button, icon, createStatus, errorMessage, download, baseName, dropzone } from '../../ui.js';
import { getXLSX, parseCsv } from './_docs-sheet.js';
import { cellKey, keyRow, keyCol, isErr, parseInput, sheetNameError, uniqueSheetName, MAX_ROWS, MAX_COLS } from './_edit-sheet-engine.js';
import { colName, addr, parseAddr, normalizeFormula, translateFormula } from './_edit-sheet-refs.js';
import { OPEN_ACCEPT, openBook, blankBook, saveBook, sheetCsv } from './_edit-sheet-io.js';

const ROW_H = 24;
const HEAD_H = 26;
const DEF_W = 100;
const MIN_W = 24;
const UNDO_LIMIT = 200;

export async function mount(root) {
  const XLSX = await getXLSX();
  const SSF = XLSX.SSF;
  const status = createStatus();

  let book = null;
  let sheet = null;
  let fileBase = 'spreadsheet';
  let dirty = false;
  let anchor = { r: 0, c: 0 };
  let focus = { r: 0, c: 0 };
  let frozen = false;
  let editing = null; // { r, c, mode: 'enter'|'edit' }
  let undoStack = [];
  let redoStack = [];
  let clip = null; // internal clipboard { text, data, r, c, cut }
  let dispRows = 200, dispCols = 26;
  let colX = new Float64Array(27);
  let rhW = 46;
  let raf = 0;
  const views = new Map(); // sheet id → { anchor, focus, top, left }
  const cleanups = [];

  /* ------------------------------------------------------------ */
  /* formatting                                                     */
  /* ------------------------------------------------------------ */

  const general = (v) => {
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-9 || a >= 1e15)) return v.toExponential(5).replace(/\.?0+e/, 'e');
    return String(+v.toPrecision(11));
  };
  function fmtValue(v, z) {
    if (v == null) return '';
    if (isErr(v)) return v.e;
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'number') {
      if (z) { try { return SSF.format(z, v); } catch { /* bad format: fall through */ } }
      return general(v);
    }
    return String(v);
  }
  const cellAt = (r, c, s = sheet) => s.cells.get(cellKey(r, c));
  function dispText(r, c, s = sheet) {
    const cell = cellAt(r, c, s);
    if (!cell) return '';
    return fmtValue(cell.f != null ? cell.val : cell.v, cell.z);
  }
  function rawText(cell) {
    if (!cell) return '';
    if (cell.f != null) return `=${cell.f}`;
    const v = cell.v;
    if (typeof v === 'number') {
      if (cell.z && SSF.is_date(cell.z)) return fmtValue(v, cell.z);
      if (cell.z && /%/.test(cell.z)) return `${+(v * 100).toPrecision(12)}%`;
      return String(v);
    }
    if (typeof v === 'string') {
      const p = parseInput(v);
      return p && (p.f != null || typeof p.v !== 'string') ? `'${v}` : v;
    }
    return fmtValue(v);
  }

  /* ------------------------------------------------------------ */
  /* DOM                                                            */
  /* ------------------------------------------------------------ */

  const fileInput = h('input', { type: 'file', accept: OPEN_ACCEPT, hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); } });
  const titleName = h('span', {}, 'spreadsheet');
  const dirtyDot = h('i', { class: 'ed-dirty', hidden: true, title: 'Unsaved changes' });
  const ib = (name, title, fn) => button('', fn, { variant: 'ghost', iconName: name, class: 'btn btn-ghost ed-ibtn', title, 'aria-label': title });
  const undoBtn = ib('Undo2', 'Undo (Ctrl+Z)', () => undo());
  const redoBtn = ib('Redo2', 'Redo (Ctrl+Y)', () => redo());
  const freezeBox = h('input', { type: 'checkbox', onchange: (e) => { frozen = e.target.checked; band.hidden = !frozen; render(); } });
  const findInput = h('input', { class: 'input', type: 'search', placeholder: 'Find...', 'aria-label': 'Find' });
  const findCount = h('span', { class: 'ed-count' });
  const saveBtns = [
    button('XLSX', () => save('xlsx'), { iconName: 'Download', title: 'Save as Excel workbook (Ctrl+S)' }),
    button('ODS', () => save('ods'), { variant: 'secondary', title: 'Save as OpenDocument spreadsheet' }),
    button('CSV', () => save('csv'), { variant: 'secondary', title: 'Save the current sheet as CSV' }),
  ];
  const bar = h('div', { class: 'ed-bar' },
    h('div', { class: 'ed-title' }, icon('Sheet', 18), titleName, dirtyDot),
    ib('FolderOpen', 'Open a file', () => { if (confirmDiscard()) fileInput.click(); }),
    ib('FilePlus', 'New blank workbook', () => { if (confirmDiscard()) start(blankBook(), 'spreadsheet', []); }),
    h('span', { class: 'ed-sep' }),
    undoBtn, redoBtn,
    h('span', { class: 'ed-sep' }),
    ib('BetweenHorizontalStart', 'Insert row above', () => insertDelete('row', 1)),
    ib('BetweenVerticalStart', 'Insert column left', () => insertDelete('col', 1)),
    button('Row', () => insertDelete('row', -1), { variant: 'ghost', iconName: 'Trash2', title: 'Delete selected rows' }),
    button('Col', () => insertDelete('col', -1), { variant: 'ghost', iconName: 'Trash2', title: 'Delete selected columns' }),
    h('span', { class: 'ed-sep' }),
    h('label', { class: 'ed-check' }, freezeBox, 'Freeze top row'),
    h('div', { class: 'ed-find ed-push' }, findInput, findCount),
    h('span', { class: 'ed-sep' }),
    ...saveBtns,
    fileInput);

  const addrInput = h('input', { class: 'ed-addr', 'aria-label': 'Cell address', spellcheck: 'false' });
  const fx = h('input', { class: 'ed-fx', 'aria-label': 'Cell contents', spellcheck: 'false', placeholder: 'Value or =formula' });
  const fbar = h('div', { class: 'ed-fbar' }, addrInput, h('span', { class: 'ed-fx-label' }, 'fx'), fx);

  const corner = h('div', { class: 'ed-corner', title: 'Select all' });
  const colHead = h('div', { class: 'ed-colhead' }, corner);
  const bandHead = h('div', { class: 'ed-rh' }, '1');
  const band = h('div', { class: 'ed-band', hidden: true }, bandHead);
  const rowHead = h('div', { class: 'ed-rowhead' });
  const selBox = h('div', { class: 'ed-selbox' });
  const actBox = h('div', { class: 'ed-active' });
  const editor = h('input', { class: 'ed-editor', hidden: true, spellcheck: 'false', 'aria-label': 'Edit cell' });
  const layer = h('div', { class: 'ed-layer' }, selBox, actBox);
  const content = h('div', { class: 'ed-content' }, colHead, band, rowHead, layer);
  const scroller = h('div', { class: 'ed-grid', tabindex: 0, role: 'grid', 'aria-label': 'Spreadsheet' }, content);
  const tabs = h('div', { class: 'ed-tabs', role: 'tablist' });
  const stats = h('div', { class: 'ed-stats' });
  const foot = h('div', { class: 'ed-foot' }, tabs, stats);
  const editorView = h('div', { class: 'ed-wrap', hidden: true }, bar, fbar, scroller, foot);

  const dz = dropzone({
    accept: OPEN_ACCEPT, label: 'Open a spreadsheet', hint: 'Excel (XLSX, XLS), OpenDocument (ODS) or CSV. Files stay on your device.',
    onFiles: ([f]) => openFile(f),
  });
  const startView = h('div', { class: 'ed-start' }, dz,
    h('div', { class: 'ed-start-actions' }, button('Start with a blank sheet', () => start(blankBook(), 'spreadsheet', []), { variant: 'secondary', iconName: 'FilePlus' }),
      h('span', {}, 'Formulas like =SUM(A1:A10), =VLOOKUP(...) and =Sheet2!B3 recalculate as you type.')));

  root.append(h('div', { class: 'ed-wrap' }, startView, status.el, editorView));

  /* ------------------------------------------------------------ */
  /* geometry                                                       */
  /* ------------------------------------------------------------ */

  const colW = (c) => sheet.colW.get(c) ?? DEF_W;
  function rebuildCols() {
    colX = new Float64Array(dispCols + 1);
    for (let c = 0; c < dispCols; c++) colX[c + 1] = colX[c] + colW(c);
    content.style.width = `${rhW + colX[dispCols]}px`;
    layer.style.width = `${colX[dispCols]}px`;
    colHead.style.width = band.style.width = `${rhW + colX[dispCols]}px`;
  }
  function colAt(x) {
    let lo = 0, hi = dispCols - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (colX[mid] <= x) lo = mid; else hi = mid - 1; }
    return lo;
  }
  function ensureExtents(force = false) {
    const wantR = Math.min(MAX_ROWS, Math.max(200, sheet.rows + 100, anchor.r + 50, Math.min(focus.r, MAX_ROWS - 1) + 50));
    const wantC = Math.min(MAX_COLS, Math.max(26, sheet.cols + 8, anchor.c + 8, Math.min(focus.c, MAX_COLS - 1) + 8));
    const nr = wantR > dispRows || force ? wantR : dispRows;
    const nc = wantC > dispCols || force ? wantC : dispCols;
    if (nr !== dispRows || force) {
      dispRows = nr;
      const h2 = dispRows * ROW_H;
      content.style.height = `${HEAD_H + h2}px`;
      layer.style.height = rowHead.style.height = `${h2}px`;
      rhW = Math.max(42, 14 + 8 * String(dispRows).length);
      scroller.style.setProperty('--ed-rh', `${rhW}px`);
    }
    if (nc !== dispCols || force) dispCols = nc;
    rebuildCols();
  }

  /* ------------------------------------------------------------ */
  /* rendering                                                      */
  /* ------------------------------------------------------------ */

  const cellPool = [], bandPool = [], rhPool = [], chPool = [];
  function pooled(pool, parent, i, make) {
    let el = pool[i];
    if (!el) { el = make(); pool[i] = el; parent.append(el); }
    el.hidden = false;
    return el;
  }
  const hideFrom = (pool, n) => { for (let i = n; i < pool.length; i++) if (!pool[i].hidden) pool[i].hidden = true; };
  const sel = () => ({ r1: Math.min(anchor.r, focus.r), r2: Math.max(anchor.r, focus.r), c1: Math.min(anchor.c, focus.c), c2: Math.max(anchor.c, focus.c) });

  function paintCell(el, r, c, x) {
    const cell = cellAt(r, c);
    let cls = 'ed-c';
    let text = '';
    if (cell) {
      const v = cell.f != null ? cell.val : cell.v;
      text = fmtValue(v, cell.z);
      if (isErr(v)) cls += ' e';
      else if (typeof v === 'number') cls += ' n';
      else if (typeof v === 'boolean') cls += ' b';
    }
    el.className = cls;
    el.style.left = `${x}px`;
    el.style.width = `${colW(c)}px`;
    if (el.textContent !== text) el.textContent = text;
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(render); }
  function render() {
    raf = 0;
    if (!sheet) return;
    const st = scroller.scrollTop, sl = scroller.scrollLeft;
    const vh = scroller.clientHeight - HEAD_H, vw = scroller.clientWidth - rhW;
    const r0 = Math.max(0, Math.floor(st / ROW_H));
    const r1 = Math.min(dispRows - 1, Math.floor((st + vh) / ROW_H));
    const c0 = colAt(sl);
    const c1 = colAt(sl + vw);
    const s = sel();
    let n = 0;
    for (let r = r0; r <= r1; r++) {
      const y = `${r * ROW_H}px`;
      for (let c = c0; c <= c1; c++) {
        const el = pooled(cellPool, layer, n++, () => h('div', { class: 'ed-c' }));
        el.style.top = y;
        paintCell(el, r, c, colX[c]);
      }
    }
    hideFrom(cellPool, n);
    // Row headers
    n = 0;
    for (let r = r0; r <= r1; r++) {
      const el = pooled(rhPool, rowHead, n++, () => h('div', { class: 'ed-rh' }));
      el.style.top = `${r * ROW_H}px`;
      el.textContent = r + 1;
      el.className = r >= s.r1 && r <= s.r2 ? 'ed-rh on' : 'ed-rh';
    }
    hideFrom(rhPool, n);
    // Column headers
    n = 0;
    for (let c = c0; c <= c1; c++) {
      const el = pooled(chPool, colHead, n++, () => { const d = h('div', { class: 'ed-ch' }, h('span', {}), h('div', { class: 'ed-resize' })); return d; });
      el.style.left = `${rhW + colX[c]}px`;
      el.style.width = `${colW(c)}px`;
      el.dataset.c = c;
      el.firstChild.textContent = colName(c);
      el.className = c >= s.c1 && c <= s.c2 ? 'ed-ch on' : 'ed-ch';
    }
    hideFrom(chPool, n);
    // Frozen first row
    n = 0;
    if (frozen) {
      bandHead.className = s.r1 === 0 ? 'ed-rh on' : 'ed-rh';
      for (let c = c0; c <= c1; c++) {
        const el = pooled(bandPool, band, n++, () => h('div', { class: 'ed-c' }));
        el.style.top = '0px';
        paintCell(el, 0, c, rhW + colX[c]);
        if (s.r1 === 0 && c >= s.c1 && c <= s.c2) el.classList.add('sel');
        if (anchor.r === 0 && anchor.c === c) el.classList.add('act');
      }
    }
    hideFrom(bandPool, n);
    // Selection
    const sr2 = Math.min(s.r2, dispRows - 1), sc2 = Math.min(s.c2, dispCols - 1);
    const multi = s.r1 !== s.r2 || s.c1 !== s.c2;
    selBox.hidden = !multi;
    if (multi) Object.assign(selBox.style, { left: `${colX[s.c1]}px`, top: `${s.r1 * ROW_H}px`, width: `${colX[sc2 + 1] - colX[s.c1] + 1}px`, height: `${(sr2 - s.r1 + 1) * ROW_H + 1}px` });
    Object.assign(actBox.style, { left: `${colX[anchor.c] - 1}px`, top: `${anchor.r * ROW_H - 1}px`, width: `${colW(anchor.c) + 2}px`, height: `${ROW_H + 2}px` });
  }

  function scrollToCell(r, c) {
    const st = scroller.scrollTop, sl = scroller.scrollLeft;
    const vh = scroller.clientHeight - HEAD_H - (frozen ? ROW_H : 0);
    const vw = scroller.clientWidth - rhW;
    const y = r * ROW_H - (frozen ? ROW_H : 0);
    if (!(frozen && r === 0)) {
      if (y < st) scroller.scrollTop = y;
      else if (y + ROW_H > st + vh) scroller.scrollTop = y + ROW_H - vh + 2;
    }
    const x = colX[c], w = colW(c);
    if (x < sl) scroller.scrollLeft = x;
    else if (x + w > sl + vw) scroller.scrollLeft = Math.min(x, x + w - vw + 2);
  }

  /* ------------------------------------------------------------ */
  /* selection + status                                             */
  /* ------------------------------------------------------------ */

  function updateFx() {
    const s = sel();
    const full = s.r1 === 0 && s.r2 >= MAX_ROWS - 1;
    const fullRow = s.c1 === 0 && s.c2 >= MAX_COLS - 1;
    addrInput.value = s.r1 === s.r2 && s.c1 === s.c2 ? addr(anchor.r, anchor.c)
      : full && fullRow ? 'All' : full ? `${colName(s.c1)}:${colName(s.c2)}` : fullRow ? `${s.r1 + 1}:${s.r2 + 1}` : `${addr(s.r1, s.c1)}:${addr(s.r2, s.c2)}`;
    if (document.activeElement !== fx) fx.value = rawText(cellAt(anchor.r, anchor.c));
    updateStats();
  }

  function forEachInSel(fn) {
    const s = sel();
    const area = (Math.min(s.r2, sheet.rows - 1) - s.r1 + 1) * (Math.min(s.c2, sheet.cols - 1) - s.c1 + 1);
    if (area <= 0) return;
    if (area > sheet.cells.size) {
      for (const [k, cell] of sheet.cells) { const r = keyRow(k), c = keyCol(k); if (r >= s.r1 && r <= s.r2 && c >= s.c1 && c <= s.c2) fn(r, c, cell); }
    } else {
      for (let r = s.r1; r <= Math.min(s.r2, sheet.rows - 1); r++) for (let c = s.c1; c <= Math.min(s.c2, sheet.cols - 1); c++) { const cell = cellAt(r, c); if (cell) fn(r, c, cell); }
    }
  }

  function updateStats() {
    const s = sel();
    if (s.r1 === s.r2 && s.c1 === s.c2) { stats.textContent = `${sheet.rows.toLocaleString()} rows × ${sheet.cols} columns used`; return; }
    let count = 0, nums = 0, sum = 0;
    forEachInSel((r, c, cell) => {
      const v = cell.f != null ? cell.val : cell.v;
      if (v == null || v === '') return;
      count++;
      if (typeof v === 'number') { nums++; sum += v; }
    });
    stats.textContent = nums ? `Count ${count.toLocaleString()} · Sum ${general(sum)} · Average ${general(sum / nums)}` : `Count ${count.toLocaleString()}`;
  }

  function setSel(a, f = a, scroll = true) {
    anchor = { r: clampR(a.r), c: clampC(a.c) };
    focus = { r: clampR(f.r), c: clampC(f.c) };
    ensureExtents();
    if (scroll) scrollToCell(Math.min(focus.r, dispRows - 1), Math.min(focus.c, dispCols - 1));
    render();
    updateFx();
  }
  const clampR = (r) => Math.max(0, Math.min(MAX_ROWS - 1, r));
  const clampC = (c) => Math.max(0, Math.min(MAX_COLS - 1, c));

  function move(dr, dc, extend) {
    if (extend) setSel(anchor, { r: Math.min(focus.r, dispRows - 1) + dr, c: Math.min(focus.c, dispCols - 1) + dc });
    else { const p = { r: anchor.r + dr, c: anchor.c + dc }; setSel(p, p); }
  }

  /** Ctrl+Arrow: jump to the edge of the current data block. */
  function jump(dr, dc, extend) {
    const from = extend ? focus : anchor;
    let r = Math.min(from.r, dispRows - 1), c = Math.min(from.c, dispCols - 1);
    const has = (rr, cc) => sheet.cells.has(cellKey(rr, cc));
    const inside = (rr, cc) => rr >= 0 && cc >= 0 && rr < Math.max(sheet.rows, r + 1) && cc < Math.max(sheet.cols, c + 1);
    if (!inside(r + dr, c + dc)) {
      r = dr > 0 ? Math.max(r, sheet.rows - 1) : dr < 0 ? 0 : r;
      c = dc > 0 ? Math.max(c, sheet.cols - 1) : dc < 0 ? 0 : c;
    } else if (has(r, c) && has(r + dr, c + dc)) {
      while (inside(r + dr, c + dc) && has(r + dr, c + dc)) { r += dr; c += dc; }
    } else {
      r += dr; c += dc;
      while (inside(r + dr, c + dc) && !has(r, c)) { r += dr; c += dc; }
    }
    const p = { r, c };
    if (extend) setSel(anchor, p); else setSel(p, p);
  }

  /* ------------------------------------------------------------ */
  /* edits + undo                                                   */
  /* ------------------------------------------------------------ */

  function markDirty() { dirty = true; dirtyDot.hidden = false; }
  function pushUndo(entry) {
    undoStack.push(entry);
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    redoStack = [];
    syncUndo();
  }
  function syncUndo() { undoBtn.disabled = !undoStack.length; redoBtn.disabled = !redoStack.length; }
  const viewSel = () => ({ anchor: { ...anchor }, focus: { ...focus } });

  function apply(list) {
    const changes = book.setCells(sheet, list);
    if (!changes.length) return false;
    pushUndo({ kind: 'cells', sid: sheet.id, changes, sel: viewSel() });
    markDirty();
    ensureExtents();
    render();
    updateFx();
    return true;
  }

  function structural(fn) {
    const before = book.snapshot();
    const sidBefore = sheet.id;
    const selBefore = viewSel();
    if (fn() === false) return;
    pushUndo({ kind: 'snap', before, after: book.snapshot(), sidBefore, sidAfter: sheet.id, selBefore, selAfter: viewSel() });
    markDirty();
    afterBookChange();
  }

  function afterBookChange() {
    if (!book.sheets.includes(sheet)) sheet = book.sheetById(sheet.id) || book.sheets[0];
    renderTabs();
    ensureExtents(true);
    render();
    updateFx();
  }

  function undo() {
    if (editing) finishEdit(false);
    const e = undoStack.pop();
    if (!e) return;
    redoStack.push(e);
    applyEntry(e, 0);
    syncUndo();
  }
  function redo() {
    if (editing) finishEdit(false);
    const e = redoStack.pop();
    if (!e) return;
    undoStack.push(e);
    applyEntry(e, 1);
    syncUndo();
  }
  function applyEntry(e, side) {
    markDirty();
    if (e.kind === 'cells') {
      const s = book.sheetById(e.sid);
      if (!s) return;
      if (s !== sheet) switchSheet(s);
      book.applyChanges(s, e.changes, side);
      anchor = e.sel.anchor; focus = e.sel.focus;
      ensureExtents(); scrollToCell(anchor.r, anchor.c); render(); updateFx();
    } else {
      book.restore(side ? e.after : e.before);
      sheet = book.sheetById(side ? e.sidAfter : e.sidBefore) || book.sheets[0];
      const sv = side ? e.selAfter : e.selBefore;
      anchor = sv.anchor; focus = sv.focus;
      afterBookChange();
    }
  }

  function commitText(r, c, text) {
    const cell = cellAt(r, c);
    if (text === rawText(cell)) return false;
    const d = parseInput(text, cell?.z);
    if (d && d.f != null) {
      d.f = normalizeFormula(d.f);
      if (cell?.z) d.z = cell.z;
    }
    return apply([[r, c, d]]);
  }

  function clearSel() {
    const list = [];
    forEachInSel((r, c) => list.push([r, c, null]));
    apply(list);
  }

  /* ------------------------------------------------------------ */
  /* in-cell editor                                                 */
  /* ------------------------------------------------------------ */

  function startEdit(mode, initial) {
    if (editing || !sheet) return;
    const { r, c } = anchor;
    editing = { r, c, mode };
    const host = frozen && r === 0 ? band : layer;
    if (editor.parentNode !== host) host.append(editor);
    editor.style.left = `${(host === band ? rhW : 0) + colX[c]}px`;
    editor.style.top = `${host === band ? 0 : r * ROW_H}px`;
    editor.style.minWidth = `${colW(c) + 1}px`;
    editor.value = initial != null ? initial : rawText(cellAt(r, c));
    fitEditor();
    editor.hidden = false;
    scrollToCell(r, c);
    editor.focus({ preventScroll: true });
    const L = editor.value.length;
    editor.setSelectionRange(L, L);
    fx.value = editor.value;
  }
  function fitEditor() {
    const w = Math.min(640, Math.max(colW(editing ? editing.c : 0) + 1, editor.value.length * 7.6 + 16));
    editor.style.width = `${w}px`;
  }
  function finishEdit(commit, dr = 0, dc = 0, refocus = true) {
    if (!editing) return;
    const ed = editing;
    editing = null;
    const text = editor.value;
    editor.hidden = true;
    if (commit) commitText(ed.r, ed.c, text);
    if (refocus) scroller.focus({ preventScroll: true });
    if (dr || dc) move(dr, dc, false);
    else { render(); updateFx(); }
  }

  editor.addEventListener('input', () => { fx.value = editor.value; fitEditor(); });
  editor.addEventListener('blur', () => { if (editing) finishEdit(true, 0, 0, false); });
  editor.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'Enter' && !e.altKey) { e.preventDefault(); finishEdit(true, e.shiftKey ? -1 : 1, 0); }
    else if (k === 'Tab') { e.preventDefault(); finishEdit(true, 0, e.shiftKey ? -1 : 1); }
    else if (k === 'Escape') { e.preventDefault(); finishEdit(false); }
    else if (k === 'F2') { e.preventDefault(); editing.mode = editing.mode === 'edit' ? 'enter' : 'edit'; }
    else if (editing.mode === 'enter' && k.startsWith('Arrow') && !e.shiftKey && !(editor.value[0] === '=' && editor.value.length > 1)) {
      e.preventDefault();
      finishEdit(true, k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0, k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0);
    }
    e.stopPropagation();
  });

  // Formula bar
  let fxOrig = '';
  let fxDone = false;
  fx.addEventListener('focus', () => { if (editing) finishEdit(true, 0, 0, false); fxOrig = fx.value; fxDone = false; });
  fx.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); fxDone = true; commitText(anchor.r, anchor.c, fx.value); scroller.focus({ preventScroll: true }); move(1, 0, false); }
    else if (e.key === 'Escape') { e.preventDefault(); fxDone = true; fx.value = fxOrig; scroller.focus({ preventScroll: true }); }
  });
  fx.addEventListener('blur', () => { if (!fxDone && sheet && fx.value !== fxOrig) commitText(anchor.r, anchor.c, fx.value); fxDone = true; });

  addrInput.addEventListener('focus', () => addrInput.select());
  addrInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { updateFx(); scroller.focus(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const [a, b] = addrInput.value.split(':');
    const p = parseAddr(a), q = b ? parseAddr(b) : p;
    if (!p || !q) { status.error(`"${addrInput.value}" is not a cell address like B7 or A1:C10.`); return; }
    status.clear();
    scroller.focus({ preventScroll: true });
    setSel(p, q);
  });

  /* ------------------------------------------------------------ */
  /* keyboard                                                       */
  /* ------------------------------------------------------------ */

  scroller.addEventListener('keydown', (e) => {
    if (e.target !== scroller || !sheet) return;
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (mod && !e.altKey) {
      const kl = k.toLowerCase();
      if (kl === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (kl === 'y') { e.preventDefault(); redo(); }
      else if (kl === 'a') { e.preventDefault(); setSel({ r: 0, c: 0 }, { r: MAX_ROWS - 1, c: MAX_COLS - 1 }, false); }
      else if (kl === 'f') { e.preventDefault(); findInput.focus(); findInput.select(); }
      else if (kl === 's') { e.preventDefault(); save('xlsx'); }
      else if (k === 'Home') { e.preventDefault(); setSel({ r: 0, c: 0 }); }
      else if (k === 'End') { e.preventDefault(); const p = { r: Math.max(0, sheet.rows - 1), c: Math.max(0, sheet.cols - 1) }; setSel(p, p); }
      else if (arrows[k]) { e.preventDefault(); jump(...arrows[k], e.shiftKey); }
      return; // Ctrl+C / X / V go through the clipboard events.
    }
    if (arrows[k]) { e.preventDefault(); move(...arrows[k], e.shiftKey); return; }
    const page = Math.max(1, Math.floor((scroller.clientHeight - HEAD_H) / ROW_H) - 1);
    switch (k) {
      case 'Tab': e.preventDefault(); move(0, e.shiftKey ? -1 : 1, false); break;
      case 'Enter': e.preventDefault(); move(e.shiftKey ? -1 : 1, 0, false); break;
      case 'F2': e.preventDefault(); startEdit('edit'); break;
      case 'Delete': case 'Backspace': e.preventDefault(); clearSel(); break;
      case 'Home': e.preventDefault(); if (e.shiftKey) setSel(anchor, { r: focus.r, c: 0 }); else setSel({ r: anchor.r, c: 0 }); break;
      case 'PageDown': e.preventDefault(); move(page, 0, e.shiftKey); break;
      case 'PageUp': e.preventDefault(); move(-page, 0, e.shiftKey); break;
      case 'Escape': if (clip?.cut) clip = null; break;
      default:
        if (k.length === 1 && !e.altKey) { e.preventDefault(); startEdit('enter', k); }
    }
  });

  /* ------------------------------------------------------------ */
  /* mouse                                                          */
  /* ------------------------------------------------------------ */

  function cellFromPoint(e) {
    const lr = layer.getBoundingClientRect();
    if (frozen) {
      const br = band.getBoundingClientRect();
      if (e.clientY >= br.top && e.clientY < br.bottom) return { r: 0, c: colAt(Math.max(0, e.clientX - lr.left)) };
    }
    return { r: Math.max(0, Math.min(dispRows - 1, Math.floor((e.clientY - lr.top) / ROW_H))), c: colAt(Math.max(0, e.clientX - lr.left)) };
  }

  function drag(onMove) {
    const mm = (e) => onMove(e);
    const mu = () => { window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); };
    window.addEventListener('mousemove', mm);
    window.addEventListener('mouseup', mu);
  }

  function onCellDown(e) {
    if (e.button !== 0 || e.target === editor) return;
    if (editing) finishEdit(true, 0, 0, false);
    e.preventDefault();
    scroller.focus({ preventScroll: true });
    const p = cellFromPoint(e);
    if (e.shiftKey) setSel(anchor, p, false); else setSel(p, p, false);
    drag((ev) => { const q = cellFromPoint(ev); if (q.r !== focus.r || q.c !== focus.c) setSel(anchor, q, false); });
  }
  layer.addEventListener('mousedown', onCellDown);
  band.addEventListener('mousedown', (e) => { if (e.target === bandHead) return selectRows(e, 0); onCellDown(e); });
  layer.addEventListener('dblclick', (e) => { if (e.target !== editor) startEdit('edit'); });
  band.addEventListener('dblclick', (e) => { if (e.target !== editor && e.target !== bandHead) startEdit('edit'); });

  corner.addEventListener('mousedown', (e) => { e.preventDefault(); if (editing) finishEdit(true, 0, 0, false); scroller.focus({ preventScroll: true }); setSel({ r: 0, c: 0 }, { r: MAX_ROWS - 1, c: MAX_COLS - 1 }, false); });

  function selectRows(e, r) {
    e.preventDefault();
    if (editing) finishEdit(true, 0, 0, false);
    scroller.focus({ preventScroll: true });
    const a = e.shiftKey ? { r: anchor.r, c: 0 } : { r, c: 0 };
    setSel(a, { r, c: MAX_COLS - 1 }, false);
    drag((ev) => { const q = cellFromPoint(ev); setSel(a, { r: q.r, c: MAX_COLS - 1 }, false); });
  }
  rowHead.addEventListener('mousedown', (e) => {
    const lr = layer.getBoundingClientRect();
    selectRows(e, Math.max(0, Math.min(dispRows - 1, Math.floor((e.clientY - lr.top) / ROW_H))));
  });

  colHead.addEventListener('mousedown', (e) => {
    const hd = e.target.closest('.ed-ch');
    if (!hd || e.button !== 0) return;
    e.preventDefault();
    if (editing) finishEdit(true, 0, 0, false);
    const c = +hd.dataset.c;
    if (e.target.classList.contains('ed-resize')) {
      const x0 = e.clientX, w0 = colW(c);
      drag((ev) => { sheet.colW.set(c, Math.max(MIN_W, Math.round(w0 + ev.clientX - x0))); rebuildCols(); schedule(); });
      markDirty();
      return;
    }
    scroller.focus({ preventScroll: true });
    const a = e.shiftKey ? { r: 0, c: anchor.c } : { r: 0, c };
    setSel(a, { r: MAX_ROWS - 1, c }, false);
    drag((ev) => { const q = cellFromPoint(ev); setSel(a, { r: MAX_ROWS - 1, c: q.c }, false); });
  });
  colHead.addEventListener('dblclick', (e) => {
    if (!e.target.classList.contains('ed-resize')) return;
    const c = +e.target.closest('.ed-ch').dataset.c;
    autofit(c);
  });

  const measureCtx = document.createElement('canvas').getContext('2d');
  function autofit(c) {
    measureCtx.font = `13px ${getComputedStyle(scroller).fontFamily}`;
    let w = measureCtx.measureText(colName(c)).width;
    const lim = Math.min(sheet.rows, 5000);
    for (let r = 0; r < lim; r++) { const t = dispText(r, c); if (t) w = Math.max(w, measureCtx.measureText(t).width); }
    sheet.colW.set(c, Math.max(MIN_W, Math.min(600, Math.ceil(w + 14))));
    markDirty();
    rebuildCols();
    render();
  }

  scroller.addEventListener('scroll', schedule, { passive: true });
  const ro = new ResizeObserver(schedule);
  ro.observe(scroller);
  cleanups.push(() => ro.disconnect());

  /* ------------------------------------------------------------ */
  /* clipboard                                                      */
  /* ------------------------------------------------------------ */

  const gridActive = () => sheet && !editing && document.activeElement === scroller;
  const tsvField = (s) => (/[\t\n\r"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

  function copySel(cut) {
    const s = sel();
    const r2 = Math.min(s.r2, Math.max(0, sheet.rows - 1)), c2 = Math.min(s.c2, Math.max(0, sheet.cols - 1));
    if ((r2 - s.r1 + 1) * (c2 - s.c1 + 1) > 2_000_000) throw new Error('That selection is too large to copy.');
    const lines = [], data = [];
    for (let r = s.r1; r <= r2; r++) {
      const line = [], row = [];
      for (let c = s.c1; c <= c2; c++) {
        const cell = cellAt(r, c);
        line.push(tsvField(cell ? dispText(r, c) : ''));
        row.push(cell ? { v: cell.v, f: cell.f, z: cell.z } : null);
      }
      lines.push(line.join('\t'));
      data.push(row);
    }
    const text = lines.join('\n');
    clip = { text, data, r: s.r1, c: s.c1, cut };
    return text;
  }

  function pasteText(text) {
    const s = sel();
    let block;
    if (clip && clip.text === text.replace(/\r\n?/g, '\n').replace(/\n$/, '')) {
      const dr = s.r1 - clip.r, dc = s.c1 - clip.c;
      block = clip.data.map((row) => row.map((d) => (d && d.f != null ? { f: clip.cut ? d.f : translateFormula(d.f, dr, dc), z: d.z } : d && { v: d.v, z: d.z })));
    } else {
      const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
      block = parseCsv(t, '\t').map((row) => row.map((v) => {
        const d = parseInput(v);
        if (d && d.f != null) d.f = normalizeFormula(d.f);
        return d;
      }));
    }
    if (!block.length) return;
    const list = [];
    let er = s.r1 + block.length - 1;
    let ec = s.c1 + Math.max(...block.map((r) => r.length)) - 1;
    const single = block.length === 1 && block[0].length === 1;
    const fillR2 = Math.min(s.r2, Math.max(sheet.rows - 1, s.r1)), fillC2 = Math.min(s.c2, Math.max(sheet.cols - 1, s.c1));
    if (single && (fillR2 > s.r1 || fillC2 > s.c1) && (fillR2 - s.r1 + 1) * (fillC2 - s.c1 + 1) <= 200000) {
      // One value into a range: fill it (formulas shift per cell).
      const d = block[0][0];
      for (let r = s.r1; r <= fillR2; r++) for (let c = s.c1; c <= fillC2; c++) {
        list.push([r, c, d && d.f != null ? { f: translateFormula(d.f, r - s.r1, c - s.c1), z: d.z } : d]);
      }
      er = fillR2; ec = fillC2;
    } else {
      block.forEach((row, i) => row.forEach((d, j) => list.push([s.r1 + i, s.c1 + j, d])));
    }
    if (clip?.cut && clip.text === text.replace(/\r\n?/g, '\n').replace(/\n$/, '')) {
      // Move: clear the source cells that are not overwritten.
      const target = new Set(list.map(([r, c]) => cellKey(r, c)));
      clip.data.forEach((row, i) => row.forEach((d, j) => { const r = clip.r + i, c = clip.c + j; if (d && !target.has(cellKey(r, c))) list.unshift([r, c, null]); }));
      clip = null;
    }
    apply(list);
    setSel({ r: s.r1, c: s.c1 }, { r: Math.min(er, MAX_ROWS - 1), c: Math.min(ec, MAX_COLS - 1) });
  }

  const onCopy = (e) => {
    if (!gridActive()) return;
    e.preventDefault();
    try { e.clipboardData.setData('text/plain', copySel(e.type === 'cut')); status.clear(); } catch (err) { status.error(errorMessage(err)); }
  };
  const onPaste = (e) => {
    if (!gridActive()) return;
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (text) pasteText(text);
  };
  document.addEventListener('copy', onCopy);
  document.addEventListener('cut', onCopy);
  document.addEventListener('paste', onPaste);
  cleanups.push(() => { document.removeEventListener('copy', onCopy); document.removeEventListener('cut', onCopy); document.removeEventListener('paste', onPaste); });

  /* ------------------------------------------------------------ */
  /* rows / columns / sheets                                        */
  /* ------------------------------------------------------------ */

  function insertDelete(axis, dir) {
    if (!sheet) return;
    if (editing) finishEdit(true, 0, 0, false);
    const s = sel();
    const [a, b, used, max] = axis === 'row' ? [s.r1, s.r2, sheet.rows, MAX_ROWS] : [s.c1, s.c2, sheet.cols, MAX_COLS];
    const whole = b >= max - 1;
    const n = dir > 0 ? (whole ? 1 : b - a + 1) : (whole ? Math.max(1, used - a) : b - a + 1);
    if (dir < 0 && a >= used) { move(0, 0, false); return; }
    structural(() => book.shift(sheet, axis, a, dir * n));
    status.clear();
  }

  function switchSheet(s) {
    if (s === sheet) return;
    if (editing) finishEdit(true, 0, 0, false);
    if (sheet) views.set(sheet.id, { anchor, focus, top: scroller.scrollTop, left: scroller.scrollLeft });
    sheet = s;
    const v = views.get(s.id);
    anchor = v ? v.anchor : { r: 0, c: 0 };
    focus = v ? v.focus : { r: 0, c: 0 };
    ensureExtents(true);
    scroller.scrollTop = v ? v.top : 0;
    scroller.scrollLeft = v ? v.left : 0;
    findState = null;
    renderTabs();
    render();
    updateFx();
  }

  function renderTabs() {
    const items = book.sheets.map((s) => {
      const tab = h('button', { type: 'button', class: `ed-tab${s === sheet ? ' on' : ''}`, role: 'tab', 'aria-selected': String(s === sheet), title: 'Double-click to rename',
        onclick: () => switchSheet(s), ondblclick: () => renameTab(tab, s) }, h('span', {}, s.name));
      if (s === sheet && book.sheets.length > 1) {
        tab.append(h('span', { class: 'ed-tab-x', role: 'button', title: `Delete sheet "${s.name}"`, 'aria-label': `Delete sheet ${s.name}`,
          onclick: (e) => { e.stopPropagation(); deleteSheet(s); } }, icon('X', 14)));
      }
      return tab;
    });
    tabs.replaceChildren(...items, button('', () => addSheet(), { variant: 'ghost', iconName: 'Plus', class: 'btn btn-ghost btn-sm ed-ibtn', title: 'Add sheet', 'aria-label': 'Add sheet' }));
  }

  function addSheet() {
    structural(() => {
      const s = book.addSheet(uniqueSheetName(book), book.sheets.indexOf(sheet) + 1);
      book.recalcAll();
      views.set(sheet.id, { anchor, focus, top: scroller.scrollTop, left: scroller.scrollLeft });
      sheet = s; anchor = { r: 0, c: 0 }; focus = { r: 0, c: 0 };
    });
    scroller.scrollTop = 0; scroller.scrollLeft = 0;
  }

  function deleteSheet(s) {
    if (book.sheets.length < 2) return;
    const name = s.name;
    structural(() => {
      const i = book.sheets.indexOf(s);
      book.sheets.splice(i, 1);
      book.recalcAll();
      sheet = book.sheets[Math.max(0, i - 1)];
      const v = views.get(sheet.id);
      anchor = v ? v.anchor : { r: 0, c: 0 }; focus = v ? v.focus : anchor;
    });
    status.info(`Deleted sheet "${name}". Press Ctrl+Z to undo.`);
  }

  function renameTab(tab, s) {
    const inp = h('input', { value: s.name, 'aria-label': 'Sheet name', maxlength: 31 });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      const name = inp.value.trim();
      if (ok && name !== s.name) {
        const err = sheetNameError(book, name, s);
        if (err) { status.error(err); renderTabs(); return; }
        status.clear();
        structural(() => book.renameSheet(s, name));
      } else renderTabs();
      scroller.focus({ preventScroll: true });
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (e) => e.stopPropagation());
    tab.replaceChildren(inp);
    inp.focus();
    inp.select();
  }

  /* ------------------------------------------------------------ */
  /* find                                                           */
  /* ------------------------------------------------------------ */

  let findState = null;
  function findNext(dir) {
    const q = findInput.value.trim().toLowerCase();
    if (!q || !sheet) { findCount.textContent = ''; return; }
    if (!findState || findState.q !== q || findState.sid !== sheet.id) {
      const keys = [];
      for (const [k, cell] of sheet.cells) {
        const r = keyRow(k), c = keyCol(k);
        if (dispText(r, c).toLowerCase().includes(q) || (cell.f != null && cell.f.toLowerCase().includes(q))) keys.push(k);
      }
      keys.sort((a, b) => a - b);
      findState = { q, sid: sheet.id, keys, i: -1 };
    }
    const { keys } = findState;
    if (!keys.length) { findCount.textContent = 'No matches'; return; }
    const cur = cellKey(anchor.r, anchor.c);
    let i;
    if (findState.i >= 0 && keys[findState.i] === cur) i = (findState.i + dir + keys.length) % keys.length;
    else if (dir > 0) { i = keys.findIndex((k) => k > cur); if (i < 0) i = 0; }
    else { i = -1; for (let j = keys.length - 1; j >= 0; j--) if (keys[j] < cur) { i = j; break; } if (i < 0) i = keys.length - 1; }
    findState.i = i;
    findCount.textContent = `${i + 1} of ${keys.length}`;
    const p = { r: keyRow(keys[i]), c: keyCol(keys[i]) };
    setSel(p, p);
  }
  findInput.addEventListener('input', () => { findState = null; findCount.textContent = ''; });
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); scroller.focus({ preventScroll: true }); }
  });

  /* ------------------------------------------------------------ */
  /* open / save                                                    */
  /* ------------------------------------------------------------ */

  function confirmDiscard() {
    if (!dirty) return true;
    return window.confirm('Discard unsaved changes to this workbook?');
  }

  async function openFile(f) {
    try {
      status.busy(`Opening ${f.name}...`);
      const { book: b, warnings } = await openBook(f);
      status.busy('Calculating formulas...');
      await new Promise((r) => setTimeout(r, 0));
      start(b, baseName(f.name), warnings);
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    }
  }

  function start(b, name, warnings) {
    if (editing) finishEdit(false, 0, 0, false);
    book = b;
    book.recalcAll();
    sheet = book.sheets[0];
    fileBase = name || 'spreadsheet';
    titleName.textContent = fileBase;
    titleName.title = fileBase;
    dirty = false;
    dirtyDot.hidden = true;
    undoStack = []; redoStack = []; syncUndo();
    clip = null; findState = null; views.clear();
    findCount.textContent = '';
    anchor = { r: 0, c: 0 }; focus = { r: 0, c: 0 };
    startView.hidden = true;
    editorView.hidden = false;
    renderTabs();
    ensureExtents(true);
    scroller.scrollTop = 0; scroller.scrollLeft = 0;
    render();
    updateFx();
    scroller.focus({ preventScroll: true });
    const cells = book.sheets.reduce((n, s) => n + s.cells.size, 0);
    if (warnings.length || name !== 'spreadsheet') status.info([`Opened ${book.sheets.length} sheet${book.sheets.length > 1 ? 's' : ''} · ${cells.toLocaleString()} cells.`, ...warnings].join(' '));
    else status.clear();
  }

  async function save(type) {
    if (!book) return;
    if (editing) finishEdit(true, 0, 0, false);
    if (document.activeElement === fx) fx.blur();
    try {
      status.busy('Saving...');
      if (type === 'csv') {
        const blob = sheetCsv(sheet, (r, c) => dispText(r, c));
        download(blob, `${fileBase}${book.sheets.length > 1 ? `-${sheet.name.replace(/[\\/:*?"<>|]+/g, '_')}` : ''}.csv`);
        status.success(`Saved "${sheet.name}" as CSV (values only, current sheet).`);
      } else {
        const blob = await saveBook(book, type);
        download(blob, `${fileBase}.${type}`);
        dirty = false;
        dirtyDot.hidden = true;
        status.success(`Saved ${fileBase}.${type} (${book.sheets.length} sheet${book.sheets.length > 1 ? 's' : ''}, formulas kept).`);
      }
    } catch (e) {
      console.error(e);
      status.error(errorMessage(e));
    }
  }

  const beforeUnload = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);
  cleanups.push(() => window.removeEventListener('beforeunload', beforeUnload));

  // Drop a file onto the editor to open it.
  editorView.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
  editorView.addEventListener('drop', (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    e.preventDefault();
    if (confirmDiscard()) openFile(f);
  });

  return () => {
    cancelAnimationFrame(raf);
    cleanups.forEach((fn) => fn());
  };
}
