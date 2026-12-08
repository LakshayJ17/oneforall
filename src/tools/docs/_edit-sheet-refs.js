// Formula reference scanner for the spreadsheet editor.
// Finds A1-style references (A1, $B$2, A1:C9, A:A, 3:5, Sheet!A1, 'My sheet'!A1:B2) outside of
// string literals and lets callers rewrite them: relative copy/paste offsets, row/column insert and delete,
// and sheet renames. All row/column numbers here are 0-based.

export const MAX_ROWS = 1048576;
export const MAX_COLS = 16384;

export function colName(c) {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export function colIndex(s) {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export const addr = (r, c) => colName(c) + (r + 1);

/** Parse "B7" / "$B$7" → {r, c} (0-based) or null. */
export function parseAddr(s) {
  const m = /^\s*\$?([A-Za-z]{1,3})\$?(\d{1,7})\s*$/.exec(s || '');
  if (!m) return null;
  const r = +m[2] - 1;
  const c = colIndex(m[1]);
  if (r < 0 || r >= MAX_ROWS || c < 0 || c >= MAX_COLS) return null;
  return { r, c };
}

export function quoteSheet(name) {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) && !/^(TRUE|FALSE|R\d*C\d*)$/i.test(name)
    ? name : `'${name.replace(/'/g, "''")}'`;
}

const WORD = /[A-Za-z0-9_.$À-￿]/;
const CELL = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?/y;
const COLS = /(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})/y;
const ROWS = /(\$?)(\d{1,7}):(\$?)(\d{1,7})/y;
const SHEET_BARE = /[A-Za-z_À-￿][A-Za-z0-9_.À-￿]*!/y;
const IDENT = /[A-Za-z_À-￿][A-Za-z0-9_.À-￿]*/y;

function matchAt(re, s, i) { re.lastIndex = i; return re.exec(s); }

/**
 * Walk a formula; fn(ref) returns a replacement string, or undefined to re-serialize the ref as is.
 * ref: { sheet: string|null, kind: 'cell'|'range'|'cols'|'rows', r1, c1, r2, c2, ar1, ac1, ar2, ac2 }
 * Function names are upper-cased.
 */
export function mapRefs(f, fn, onName) {
  let out = '';
  let i = 0;
  const n = f.length;
  while (i < n) {
    const ch = f[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < n) { if (f[j] === '"') { if (f[j + 1] === '"') { j += 2; continue; } break; } j++; }
      out += f.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const prevWord = i > 0 && WORD.test(f[i - 1]);
    if (prevWord) { out += ch; i++; continue; }
    // Optional sheet prefix.
    let sheet = null;
    let j = i;
    if (ch === "'") {
      let k = i + 1;
      let name = '';
      while (k < n) { if (f[k] === "'") { if (f[k + 1] === "'") { name += "'"; k += 2; continue; } break; } name += f[k]; k++; }
      if (f[k] === "'" && f[k + 1] === '!') { sheet = name; j = k + 2; }
    } else {
      const m = matchAt(SHEET_BARE, f, i);
      if (m) { sheet = m[0].slice(0, -1); j = i + m[0].length; }
    }
    const ref = readRef(f, j);
    if (ref) {
      ref.sheet = sheet;
      const rep = fn(ref);
      out += rep === undefined ? refToString(ref) : rep;
      i = ref.end;
      continue;
    }
    if (sheet !== null) { out += f.slice(i, j); i = j; continue; }
    const id = matchAt(IDENT, f, i);
    if (id) {
      const after = f[i + id[0].length];
      if (after !== '(' && onName && !/^(TRUE|FALSE)$/i.test(id[0])) onName(id[0]);
      out += after === '(' ? id[0].toUpperCase() : id[0];
      i += id[0].length;
      continue;
    }
    if (/\d/.test(ch)) {
      const m = matchAt(/[\d.]+(?:[eE][-+]?\d+)?/y, f, i);
      out += m[0];
      i += m[0].length;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function readRef(f, j) {
  const ok = (end) => !(end < f.length && /[A-Za-z0-9_(!.À-￿]/.test(f[end]));
  let m = matchAt(CELL, f, j);
  if (m && ok(j + m[0].length)) {
    const r1 = +m[4] - 1, c1 = colIndex(m[2]);
    if (r1 >= 0 && r1 < MAX_ROWS && c1 < MAX_COLS) {
      const base = { ar1: !!m[3], ac1: !!m[1], r1, c1, end: j + m[0].length };
      if (m[5] === undefined) return { kind: 'cell', ...base, r2: r1, c2: c1, ar2: !!m[3], ac2: !!m[1] };
      const r2 = +m[8] - 1, c2 = colIndex(m[6]);
      if (r2 >= 0 && r2 < MAX_ROWS && c2 < MAX_COLS) return { kind: 'range', ...base, r2, c2, ar2: !!m[7], ac2: !!m[5] };
    }
  }
  m = matchAt(COLS, f, j);
  if (m && ok(j + m[0].length)) return { kind: 'cols', c1: colIndex(m[2]), c2: colIndex(m[4]), ac1: !!m[1], ac2: !!m[3], r1: 0, r2: MAX_ROWS - 1, end: j + m[0].length };
  m = matchAt(ROWS, f, j);
  if (m && ok(j + m[0].length) && +m[2] >= 1 && +m[4] >= 1) return { kind: 'rows', r1: +m[2] - 1, r2: +m[4] - 1, ar1: !!m[1], ar2: !!m[3], c1: 0, c2: MAX_COLS - 1, end: j + m[0].length };
  return null;
}

export function refToString(ref, sheetOverride) {
  const sheet = sheetOverride !== undefined ? sheetOverride : ref.sheet;
  const pre = sheet != null ? `${quoteSheet(sheet)}!` : '';
  const cell = (r, c, ar, ac) => `${ac ? '$' : ''}${colName(c)}${ar ? '$' : ''}${r + 1}`;
  switch (ref.kind) {
    case 'cell': return pre + cell(ref.r1, ref.c1, ref.ar1, ref.ac1);
    case 'range': return `${pre}${cell(ref.r1, ref.c1, ref.ar1, ref.ac1)}:${cell(ref.r2, ref.c2, ref.ar2, ref.ac2)}`;
    case 'cols': return `${pre}${ref.ac1 ? '$' : ''}${colName(ref.c1)}:${ref.ac2 ? '$' : ''}${colName(ref.c2)}`;
    default: return `${pre}${ref.ar1 ? '$' : ''}${ref.r1 + 1}:${ref.ar2 ? '$' : ''}${ref.r2 + 1}`;
  }
}

/** Normalize user-typed formula text (upper-case refs and function names). */
export const normalizeFormula = (f) => mapRefs(f, () => undefined);

/** True when the formula uses a bare name (defined names are not supported → #NAME?). */
export function hasBareName(f) {
  let found = false;
  mapRefs(f, () => undefined, () => { found = true; });
  return found;
}

/** Shift relative parts of every reference by (dr, dc), as when copying a formula. */
export function translateFormula(f, dr, dc) {
  if (!dr && !dc) return f;
  return mapRefs(f, (ref) => {
    const o = { ...ref };
    if (ref.kind !== 'cols') {
      if (!ref.ar1) o.r1 += dr;
      if (!ref.ar2) o.r2 += dr;
    }
    if (ref.kind !== 'rows') {
      if (!ref.ac1) o.c1 += dc;
      if (!ref.ac2) o.c2 += dc;
    }
    if (o.r1 < 0 || o.c1 < 0 || o.r2 < 0 || o.c2 < 0 || o.r1 >= MAX_ROWS || o.r2 >= MAX_ROWS || o.c1 >= MAX_COLS || o.c2 >= MAX_COLS) return '#REF!';
    return refToString(o);
  });
}

/**
 * Rewrite references after rows/columns were inserted (count > 0) or deleted (count < 0) at index `at`
 * of sheet `target`. `own` is the name of the sheet the formula lives on.
 */
export function shiftFormula(f, own, target, axis, at, count) {
  const t = target.toLowerCase();
  return mapRefs(f, (ref) => {
    const sheet = (ref.sheet ?? own).toLowerCase();
    if (sheet !== t) return undefined;
    if (axis === 'row' && ref.kind === 'cols') return undefined;
    if (axis === 'col' && ref.kind === 'rows') return undefined;
    const [k1, k2] = axis === 'row' ? ['r1', 'r2'] : ['c1', 'c2'];
    const o = { ...ref };
    let a = ref[k1], b = ref[k2];
    if (count > 0) {
      if (a >= at) a += count;
      if (b >= at) b += count;
      const max = axis === 'row' ? MAX_ROWS : MAX_COLS;
      if (a >= max) return '#REF!';
      b = Math.min(b, max - 1);
    } else {
      const del = -count;
      const end = at + del; // first index after the deleted block
      if (a >= at && b < end) return '#REF!';
      a = a >= end ? a - del : (a >= at ? at : a);
      b = b >= end ? b - del : (b >= at ? at - 1 : b);
      if (b < a) return '#REF!';
    }
    o[k1] = a; o[k2] = b;
    return refToString(o);
  });
}

/** Point references at a renamed sheet. */
export function renameSheetInFormula(f, oldName, newName) {
  const old = oldName.toLowerCase();
  return mapRefs(f, (ref) => (ref.sheet != null && ref.sheet.toLowerCase() === old ? refToString(ref, newName) : undefined));
}
