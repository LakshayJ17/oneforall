// Spreadsheet editor I/O: XLSX/XLS/ODS/CSV → Book, Book → XLSX/ODS/CSV (SheetJS).
import { getXLSX, decodeText, detectDelimiter, parseCsv } from './_docs-sheet.js';
import { Book, cellKey, keyRow, keyCol, isErr, mkErr, parseInput, uniqueSheetName } from './_edit-sheet-engine.js';
import { MAX_COLS, MAX_ROWS } from './_edit-sheet-refs.js';

export const OPEN_ACCEPT = '.xlsx,.xlsm,.xls,.xlsb,.ods,.fods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet,text/csv,text/tab-separated-values';

const ERR_BY_CODE = { 0x00: '#NULL!', 0x07: '#DIV/0!', 0x0F: '#VALUE!', 0x17: '#REF!', 0x1D: '#NAME?', 0x24: '#NUM!', 0x2A: '#N/A', 0x2B: '#GETTING_DATA' };
const CODE_BY_ERR = Object.fromEntries(Object.entries(ERR_BY_CODE).map(([k, v]) => [v, +k]));

export function blankBook() {
  const b = new Book();
  b.addSheet('Sheet1');
  return b;
}

/** Load a file into a Book. */
export async function openBook(file) {
  const XLSX = await getXLSX();
  const book = new Book();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (/\.(csv|tsv|txt)$/i.test(file.name)) {
    const text = decodeText(buf);
    const delim = /\.tsv$/i.test(file.name) ? '\t' : detectDelimiter(text);
    const rows = parseCsv(text, delim);
    while (rows.length && rows[rows.length - 1].every((v) => v === '')) rows.pop();
    const s = book.addSheet((file.name.replace(/\.[^.]+$/, '').replace(/[\\/?*[\]:]/g, ' ').trim() || 'Sheet1').slice(0, 31));
    const list = [];
    for (let r = 0; r < rows.length && r < MAX_ROWS; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length && c < MAX_COLS; c++) {
        if (row[c] === '') continue;
        // CSV cells are values: a leading "=" stays text so files can't inject formulas.
        const d = row[c][0] === '=' ? { v: row[c] } : parseInput(row[c]);
        if (d) list.push([r, c, d]);
      }
    }
    load(book, s, list);
    return { book, warnings: [] };
  }
  let wb;
  try {
    wb = XLSX.read(buf, { type: 'array', cellFormula: true, cellNF: true, cellDates: false, cellStyles: true });
  } catch (e) {
    const m = (e && e.message) || String(e);
    if (/password|encrypt/i.test(m)) throw new Error(`"${file.name}" is password-protected. Remove the password in Excel first.`);
    throw new Error(`"${file.name}" could not be read as a spreadsheet (${m}).`);
  }
  const warnings = [];
  let merges = 0;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const s = book.addSheet(name);
    if (!ws) continue;
    const list = [];
    for (const a of Object.keys(ws)) {
      if (a[0] === '!') continue;
      const c = ws[a];
      const p = XLSX.utils.decode_cell(a);
      if (p.r >= MAX_ROWS || p.c >= MAX_COLS) continue;
      let v;
      if (c.t === 'e') v = mkErr(c.w && c.w[0] === '#' ? c.w : (ERR_BY_CODE[c.v] || '#VALUE!'));
      else if (c.t === 'd') v = c.v instanceof Date ? dateToSerial(c.v) : c.v;
      else if (c.t === 'z') v = null;
      else v = c.v;
      const d = {};
      if (c.f) { d.f = String(c.f).replace(/^=/, '').replace(/^_xlfn\./g, '').replace(/_xlfn\./g, ''); d.cached = v; d.v = null; }
      else { if (v == null || v === '') continue; d.v = v; }
      if (c.z && c.z !== 'General') d.z = String(c.z);
      else if (c.t === 'd') d.z = 'yyyy-mm-dd';
      list.push([p.r, p.c, d]);
    }
    if (ws['!cols']) ws['!cols'].forEach((col, i) => { if (!col) return; const px = col.wpx || (col.wch ? Math.round(col.wch * 7 + 5) : 0); if (px > 8) s.colW.set(i, Math.min(800, px)); });
    if (ws['!merges']) merges += ws['!merges'].length;
    load(book, s, list);
  }
  if (!book.sheets.length) book.addSheet('Sheet1');
  if (merges) warnings.push(`${merges} merged cell range${merges > 1 ? 's are' : ' is'} shown unmerged.`);
  warnings.push('Cell styles (fonts, colors, borders) are not kept when saving.');
  return { book, warnings };
}

function load(book, sheet, list) {
  for (const [r, c, d] of list) {
    const cell = { v: d.f != null ? null : d.v };
    if (d.f != null) { cell.f = d.f; if (d.cached !== undefined) cell.cached = d.cached; }
    if (d.z) cell.z = d.z;
    sheet.cells.set(cellKey(r, c), cell);
    sheet.extend(r, c);
  }
}

function dateToSerial(d) {
  return (d.getTime() - Date.UTC(1899, 11, 30)) / 86400000 - d.getTimezoneOffset() / 1440;
}

/** Book → SheetJS workbook (formulas with cached values). */
/** SheetJS's ODS writer rejects unescaped literal characters such as "-" and "." in number formats. */
function odsFormat(z) {
  let out = '', q = false;
  for (let i = 0; i < z.length; i++) {
    const ch = z[i];
    if (ch === '"') q = !q;
    if (!q && ch === '\\') { out += ch + (z[i + 1] ?? ''); i++; continue; }
    out += !q && /[-. ,]/.test(ch) && /[ymdhs]/i.test(z) && !/[0#?]/.test(z) ? `\\${ch}` : ch;
  }
  return out;
}

async function toWorkbook(book, type) {
  const XLSX = await getXLSX();
  const wb = XLSX.utils.book_new();
  for (const s of book.sheets) {
    const ws = {};
    let maxR = 0, maxC = 0;
    for (const [k, cell] of s.cells) {
      const r = keyRow(k), c = keyCol(k);
      const val = cell.f != null ? cell.val : cell.v;
      const out = {};
      if (isErr(val)) {
        if (val.e === '#CIRC!' || !(val.e in CODE_BY_ERR)) { out.t = 'n'; out.v = 0; }
        else if (type === 'ods' && cell.f == null) { out.t = 's'; out.v = val.e; } // ODS writer drops error constants
        else { out.t = 'e'; out.v = CODE_BY_ERR[val.e]; out.w = val.e; }
      } else if (typeof val === 'number') { out.t = 'n'; out.v = val; }
      else if (typeof val === 'boolean') { out.t = 'b'; out.v = val; }
      else if (val == null) { if (cell.f == null) continue; out.t = 'n'; out.v = 0; }
      else { out.t = 's'; out.v = String(val); }
      if (cell.f != null) out.f = cell.f;
      if (cell.z) out.z = type === 'ods' ? odsFormat(cell.z) : cell.z;
      ws[XLSX.utils.encode_cell({ r, c })] = out;
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;
    }
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    if (s.colW.size) {
      const cols = [];
      for (const [c, px] of s.colW) cols[c] = { wpx: px };
      ws['!cols'] = Array.from(cols, (x) => x || {});
    }
    XLSX.utils.book_append_sheet(wb, ws, s.name);
  }
  if (!book.sheets.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), uniqueSheetName(book));
  return { XLSX, wb };
}

export async function saveBook(book, type) {
  const { XLSX, wb } = await toWorkbook(book, type);
  const data = XLSX.write(wb, { bookType: type, type: 'array', compression: true });
  const mime = type === 'ods' ? 'application/vnd.oasis.opendocument.spreadsheet' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return new Blob([data], { type: mime });
}

const csvField = (s) => (/[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Current sheet → CSV of the displayed values. text(r, c) gives the display text. */
export function sheetCsv(sheet, text) {
  const lines = [];
  for (let r = 0; r < sheet.rows; r++) {
    const row = [];
    for (let c = 0; c < sheet.cols; c++) row.push(csvField(sheet.cells.has(cellKey(r, c)) ? text(r, c) : ''));
    lines.push(row.join(','));
  }
  return new Blob(['﻿' + lines.join('\r\n') + (lines.length ? '\r\n' : '')], { type: 'text/csv;charset=utf-8' });
}
