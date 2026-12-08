// Workbook model + formula engine for the spreadsheet editor (fast-formula-parser).
// Cells live in a Map per sheet keyed by row * MAX_COLS + col (0-based).
// Formula precedents are recorded while evaluating, so an edit recalculates only what depends on it.
// Circular references evaluate to #CIRC!.
import FormulaParser from 'fast-formula-parser';
import { MAX_COLS, MAX_ROWS, shiftFormula, renameSheetInFormula, hasBareName } from './_edit-sheet-refs.js';

const { FormulaError } = FormulaParser;

export const cellKey = (r, c) => r * MAX_COLS + c;
export const keyRow = (k) => Math.floor(k / MAX_COLS);
export const keyCol = (k) => k % MAX_COLS;

export const ERROR_CODES = ['#NULL!', '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#NUM!', '#N/A', '#CIRC!', '#ERROR!', '#GETTING_DATA'];
export const isErr = (v) => v != null && typeof v === 'object' && typeof v.e === 'string';
export const mkErr = (code) => ({ e: code });

const CIRC = { circular: true };
const BIG_CHANGE = 3000;
const nameCache = new Map();

let sheetSeq = 1;

export class Sheet {
  constructor(name) {
    this.id = sheetSeq++;
    this.name = name;
    this.cells = new Map();
    this.colW = new Map(); // col → px
    this.rows = 0; // used extent (max row + 1)
    this.cols = 0;
  }

  extend(r, c) {
    if (r + 1 > this.rows) this.rows = r + 1;
    if (c + 1 > this.cols) this.cols = c + 1;
  }

  recount() {
    let rows = 0, cols = 0;
    for (const k of this.cells.keys()) { rows = Math.max(rows, keyRow(k) + 1); cols = Math.max(cols, keyCol(k) + 1); }
    this.rows = rows; this.cols = cols;
  }
}

/** Plain data of a cell ({v, f, z}) for undo/clipboard. */
export function cellData(cell) {
  if (!cell) return null;
  const d = { v: cell.v };
  if (cell.f != null) { d.f = cell.f; if (cell.cached !== undefined) d.cached = cell.cached; }
  if (cell.z) d.z = cell.z;
  return d;
}

/** Interpret typed text: "=..." formula, number, percent, TRUE/FALSE, 'text, plain text. Returns data or null (empty). */
export function parseInput(text, prevZ) {
  if (text == null) return null;
  const s = String(text);
  if (s === '') return null;
  if (s[0] === "'") return { v: s.slice(1) };
  if (s[0] === '=' && s.length > 1) return { v: null, f: s.slice(1).trim() };
  const t = s.trim();
  // Leading zeros ("007") and long digit strings (IDs, card numbers) stay text, as they would lose digits.
  const digits = t.replace(/[^0-9]/g, '').length;
  if (/^[-+]?0\d/.test(t) || (digits > 15 && !/[eE]/.test(t))) return { v: s };
  if (/^[-+]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][-+]?\d+)?$/.test(t) && /\d/.test(t)) {
    const v = Number(t.replace(/,/g, ''));
    if (Number.isFinite(v)) return prevZ && !/[%@]/.test(prevZ) ? { v, z: prevZ } : { v };
  }
  const pct = /^([-+]?\d+(?:\.\d+)?)\s*%$/.exec(t);
  if (pct) return { v: Number(pct[1]) / 100, z: /\./.test(pct[1]) ? '0.00%' : '0%' };
  if (/^true$/i.test(t)) return { v: true };
  if (/^false$/i.test(t)) return { v: false };
  if (ERROR_CODES.includes(t.toUpperCase())) return { v: mkErr(t.toUpperCase()) };
  return { v: s };
}

function toParser(v) {
  if (isErr(v)) {
    switch (v.e) {
      case '#DIV/0!': return FormulaError.DIV0;
      case '#N/A': return FormulaError.NA;
      case '#NAME?': return FormulaError.NAME;
      case '#NULL!': return FormulaError.NULL;
      case '#NUM!': return FormulaError.NUM;
      case '#REF!': return FormulaError.REF;
      case '#VALUE!': return FormulaError.VALUE;
      default: return new FormulaError(v.e);
    }
  }
  return v === undefined ? null : v;
}

function fromParser(out) {
  while (Array.isArray(out)) out = out[0];
  if (out instanceof FormulaError) return mkErr(out.error);
  if (out == null) return 0;
  if (typeof out === 'number') return Number.isFinite(out) ? out : mkErr('#NUM!');
  if (typeof out === 'boolean' || typeof out === 'string') return out;
  if (out instanceof Date) return out.toISOString();
  if (typeof out === 'object' && 'value' in out) return fromParser(out.value);
  return String(out);
}

export class Book {
  constructor() {
    this.sheets = [];
    this.cellDeps = new Map(); // "sid:key" → Set of dependent ids
    this.rangeDeps = new Set(); // { sid, r1, c1, r2, c2, dep }
    this.stack = [];
    this.circ = new Set();
    this.cur = null;
    this.parser = new FormulaParser({
      onCell: ({ sheet, row, col }) => this._cellRef(sheet, row - 1, col - 1),
      onRange: (ref) => this._rangeRef(ref),
      onVariable: () => null,
    });
  }

  sheetByName(name) {
    const n = String(name).toLowerCase();
    return this.sheets.find((s) => s.name.toLowerCase() === n) || null;
  }
  sheetById(id) { return this.sheets.find((s) => s.id === id) || null; }

  addSheet(name, at = this.sheets.length) {
    const s = new Sheet(name);
    this.sheets.splice(at, 0, s);
    return s;
  }

  /** Value used for display: formula result or constant. */
  value(sheet, r, c) {
    const cell = sheet.cells.get(cellKey(r, c));
    if (!cell) return null;
    return cell.f != null ? cell.val : cell.v;
  }

  /* ---------------- evaluation ---------------- */

  _cellRef(sheetName, r, c) {
    const s = this.sheetByName(sheetName);
    if (!s) return FormulaError.REF;
    const k = cellKey(r, c);
    this.cur.deps.cells.push(`${s.id}:${k}`);
    return this._valueAt(s, k);
  }

  _rangeRef(ref) {
    const s = this.sheetByName(ref.sheet);
    if (!s) return [[FormulaError.REF]];
    const r1 = ref.from.row - 1, c1 = ref.from.col - 1;
    let r2 = ref.to.row - 1, c2 = ref.to.col - 1;
    this.cur.deps.ranges.push({ sid: s.id, r1, c1, r2, c2 });
    // Whole-column / whole-row references: only read the used part of the sheet.
    if (r2 - r1 > 5000) r2 = Math.max(r1, Math.min(r2, s.rows - 1));
    if (c2 - c1 > 500) c2 = Math.max(c1, Math.min(c2, s.cols - 1));
    const out = [];
    for (let r = r1; r <= r2; r++) {
      const row = new Array(c2 - c1 + 1);
      for (let c = c1; c <= c2; c++) row[c - c1] = this._valueAt(s, cellKey(r, c));
      out.push(row);
    }
    return out;
  }

  _valueAt(s, k) {
    const cell = s.cells.get(k);
    if (!cell) return null;
    if (cell.f == null) return toParser(cell.v);
    if (cell.st === 'busy') {
      const id = `${s.id}:${k}`;
      const at = this.stack.lastIndexOf(id);
      for (let i = Math.max(0, at); i < this.stack.length; i++) this.circ.add(this.stack[i]);
      throw CIRC;
    }
    if (cell.st !== 'ok') this._eval(s, k, cell);
    return toParser(cell.val);
  }

  _clearDeps(cell, id) {
    if (!cell.deps) return;
    for (const p of cell.deps.cells) { const set = this.cellDeps.get(p); if (set) { set.delete(id); if (!set.size) this.cellDeps.delete(p); } }
    for (const rd of cell.deps.ranges) this.rangeDeps.delete(rd);
    cell.deps = null;
  }

  _eval(s, k, cell) {
    const id = `${s.id}:${k}`;
    this._clearDeps(cell, id);
    const deps = { cells: [], ranges: [] };
    const prev = this.cur;
    this.cur = { deps };
    cell.st = 'busy';
    this.stack.push(id);
    let val;
    try {
      let bare = nameCache.get(cell.f);
      if (bare === undefined) { bare = hasBareName(cell.f); if (nameCache.size > 5000) nameCache.clear(); nameCache.set(cell.f, bare); }
      if (bare) throw FormulaError.NAME;
      val = fromParser(this.parser.parse(cell.f, { sheet: s.name, row: keyRow(k) + 1, col: keyCol(k) + 1 }, true));
    } catch (e) {
      if (e === CIRC) val = mkErr('#CIRC!');
      else if (e instanceof FormulaError) {
        if (/not implemented/i.test(e.message || '')) val = cell.cached !== undefined ? cell.cached : mkErr('#NAME?');
        else val = mkErr(e.error === '#ERROR!' && /Expecting|position|token|Redundant/i.test(e.message || '') ? '#ERROR!' : e.error);
      } else val = mkErr(e instanceof RangeError ? '#NUM!' : '#ERROR!');
    }
    this.stack.pop();
    this.cur = prev;
    if (this.circ.has(id)) val = mkErr('#CIRC!');
    cell.val = val;
    cell.st = 'ok';
    cell.deps = deps;
    for (const p of deps.cells) {
      let set = this.cellDeps.get(p);
      if (!set) this.cellDeps.set(p, (set = new Set()));
      set.add(id);
    }
    for (const rd of deps.ranges) { rd.dep = id; this.rangeDeps.add(rd); }
  }

  /** Recalculate every formula (after load or structural changes). */
  recalcAll() {
    this.cellDeps.clear();
    this.rangeDeps.clear();
    this.circ = new Set();
    const todo = [];
    for (const s of this.sheets) {
      const keys = [];
      for (const [k, cell] of s.cells) if (cell.f != null) { cell.st = 'dirty'; cell.deps = null; keys.push(k); }
      keys.sort((a, b) => a - b);
      todo.push([s, keys]);
    }
    for (const [s, keys] of todo) for (const k of keys) { const cell = s.cells.get(k); if (cell.st !== 'ok') this._eval(s, k, cell); }
  }

  /** Recalculate what depends on the given changed cells [[sheet, key], ...]. */
  _recalcFrom(changed) {
    if (changed.length > BIG_CHANGE) { this.recalcAll(); return; }
    const dirty = new Set();
    const queue = [];
    for (const [s, k] of changed) {
      const id = `${s.id}:${k}`;
      queue.push(id);
      if (s.cells.get(k)?.f != null) dirty.add(id);
    }
    const ranges = [...this.rangeDeps];
    while (queue.length) {
      const id = queue.pop();
      const set = this.cellDeps.get(id);
      if (set) for (const d of set) if (!dirty.has(d)) { dirty.add(d); queue.push(d); }
      if (ranges.length) {
        const i = id.indexOf(':');
        const sid = +id.slice(0, i), k = +id.slice(i + 1), r = keyRow(k), c = keyCol(k);
        for (const rd of ranges) {
          if (rd.sid === sid && r >= rd.r1 && r <= rd.r2 && c >= rd.c1 && c <= rd.c2 && !dirty.has(rd.dep)) { dirty.add(rd.dep); queue.push(rd.dep); }
        }
      }
      if (dirty.size > 20000) { this.recalcAll(); return; }
    }
    this.circ = new Set();
    const list = [];
    for (const id of dirty) {
      const i = id.indexOf(':');
      const s = this.sheetById(+id.slice(0, i));
      const k = +id.slice(i + 1);
      const cell = s && s.cells.get(k);
      if (cell && cell.f != null) { cell.st = 'dirty'; list.push([s, k, cell]); }
    }
    list.sort((a, b) => (a[0].id - b[0].id) || (a[1] - b[1]));
    for (const [s, k, cell] of list) if (cell.st !== 'ok') this._eval(s, k, cell);
  }

  /* ---------------- edits ---------------- */

  /** Set cells [[r, c, data|null], ...] on a sheet. Returns undo changes [[key, before, after], ...]. */
  setCells(sheet, list) {
    const changes = [];
    const changed = [];
    for (const [r, c, data] of list) {
      if (r < 0 || c < 0 || r >= MAX_ROWS || c >= MAX_COLS) continue;
      const k = cellKey(r, c);
      const old = sheet.cells.get(k);
      const before = cellData(old);
      if (old && old.f != null) this._clearDeps(old, `${sheet.id}:${k}`);
      if (!data || (data.f == null && (data.v == null || data.v === ''))) {
        if (!old) continue;
        sheet.cells.delete(k);
      } else {
        const cell = { v: data.f != null ? null : data.v };
        if (data.f != null) { cell.f = data.f; cell.st = 'dirty'; if (data.cached !== undefined) cell.cached = data.cached; }
        if (data.z) cell.z = data.z;
        sheet.cells.set(k, cell);
        sheet.extend(r, c);
      }
      changes.push([k, before, cellData(sheet.cells.get(k))]);
      changed.push([sheet, k]);
    }
    if (changed.length) this._recalcFrom(changed);
    return changes;
  }

  /** Apply undo/redo changes (side: 1 = after, 1 → redo; 0 → before). */
  applyChanges(sheet, changes, side) {
    return this.setCells(sheet, changes.map(([k, b, a]) => [keyRow(k), keyCol(k), side ? a : b]));
  }

  /** Insert (count > 0) or delete (count < 0) rows/cols at index `at`. */
  shift(sheet, axis, at, count) {
    const moved = new Map();
    const del = count < 0 ? -count : 0;
    for (const [k, cell] of sheet.cells) {
      let r = keyRow(k), c = keyCol(k);
      const p = axis === 'row' ? r : c;
      let np = p;
      if (count > 0) { if (p >= at) np = p + count; }
      else if (p >= at && p < at + del) continue;
      else if (p >= at + del) np = p - del;
      if (axis === 'row') r = np; else c = np;
      if (r >= MAX_ROWS || c >= MAX_COLS) continue;
      moved.set(cellKey(r, c), cell);
    }
    sheet.cells = moved;
    if (axis === 'col') {
      const w = new Map();
      for (const [c, px] of sheet.colW) {
        if (count > 0) w.set(c >= at ? c + count : c, px);
        else if (c < at) w.set(c, px);
        else if (c >= at + del) w.set(c - del, px);
      }
      sheet.colW = w;
    }
    for (const s of this.sheets) {
      for (const cell of s.cells.values()) if (cell.f != null) cell.f = shiftFormula(cell.f, s.name, sheet.name, axis, at, count);
    }
    sheet.recount();
    this.recalcAll();
  }

  renameSheet(sheet, name) {
    const old = sheet.name;
    for (const s of this.sheets) for (const cell of s.cells.values()) if (cell.f != null) cell.f = renameSheetInFormula(cell.f, old, name);
    sheet.name = name;
    this.recalcAll();
  }

  /* ---------------- snapshots (structural undo) ---------------- */

  snapshot() {
    return this.sheets.map((s) => ({
      id: s.id, name: s.name, colW: new Map(s.colW),
      cells: new Map([...s.cells].map(([k, c]) => [k, cellData(c)])),
    }));
  }

  restore(snap) {
    this.sheets = snap.map((d) => {
      const s = new Sheet(d.name);
      s.id = d.id;
      s.colW = new Map(d.colW);
      for (const [k, data] of d.cells) {
        const cell = { v: data.v };
        if (data.f != null) { cell.f = data.f; cell.v = null; if (data.cached !== undefined) cell.cached = data.cached; }
        if (data.z) cell.z = data.z;
        s.cells.set(k, cell);
      }
      s.recount();
      return s;
    });
    this.recalcAll();
  }
}

/** Validate a sheet name (Excel rules). Returns an error message or ''. */
export function sheetNameError(book, name, self) {
  const n = name.trim();
  if (!n) return 'Sheet names cannot be empty.';
  if (n.length > 31) return 'Sheet names can be at most 31 characters.';
  if (/[\\/?*[\]:]/.test(n)) return 'Sheet names cannot contain \\ / ? * [ ] :';
  if (/^'|'$/.test(n)) return 'Sheet names cannot start or end with an apostrophe.';
  const other = book.sheetByName(n);
  if (other && other !== self) return `There is already a sheet named "${n}".`;
  return '';
}

export function uniqueSheetName(book, base = 'Sheet') {
  for (let i = 1; ; i++) if (!book.sheetByName(`${base}${i}`)) return `${base}${i}`;
}

export { MAX_ROWS, MAX_COLS };
