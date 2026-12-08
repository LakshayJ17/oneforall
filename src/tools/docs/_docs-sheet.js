// Spreadsheet helpers (SheetJS) shared by Excel/CSV tools.
import { h } from '../../ui.js';

let xlsxP;
export function getXLSX() {
  if (!xlsxP) xlsxP = import('xlsx');
  return xlsxP;
}

export const SHEET_ACCEPT = '.xlsx,.xlsm,.xlsb,.xls,.ods,.fods,.csv,.tsv,.numbers,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet,text/csv';

/** Read a workbook from any spreadsheet file. */
export async function readWorkbook(file) {
  const XLSX = await getXLSX();
  const buf = await file.arrayBuffer();
  const isText = /\.(csv|tsv|txt)$/i.test(file.name);
  try {
    if (isText) {
      const text = decodeText(new Uint8Array(buf));
      const aoa = parseCsv(text, detectDelimiter(text));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa.map((r) => r.map(autoValue))), safeSheetName(file.name.replace(/\.[^.]+$/, ''), new Set()));
      return wb;
    }
    return XLSX.read(buf, { type: 'array', cellDates: true, dense: false });
  } catch (e) {
    const m = (e && e.message) || String(e);
    if (/password|encrypt/i.test(m)) throw new Error(`"${file.name}" is password-protected. Remove the password in Excel first.`);
    if (/Unsupported|Corrupted|zip|not a|invalid/i.test(m)) throw new Error(`"${file.name}" could not be read as a spreadsheet (${m}).`);
    throw e;
  }
}

/** Rows × columns actually used by a sheet. */
export function sheetDims(XLSX, ws) {
  if (!ws || !ws['!ref']) return { rows: 0, cols: 0 };
  const r = XLSX.utils.decode_range(ws['!ref']);
  return { rows: r.e.r - r.s.r + 1, cols: r.e.c - r.s.c + 1 };
}

/** Sheet → array of arrays of display strings, with trailing empty rows/columns removed. */
export function sheetToRows(XLSX, ws) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
  while (rows.length && rows[rows.length - 1].every((c) => String(c).trim() === '')) rows.pop();
  let maxC = 0;
  for (const r of rows) for (let c = r.length - 1; c >= 0; c--) if (String(r[c]).trim() !== '') { maxC = Math.max(maxC, c + 1); break; }
  return rows.map((r) => { const o = r.slice(0, maxC).map((v) => String(v)); while (o.length < maxC) o.push(''); return o; });
}

/** Decode bytes as UTF-8 (BOM aware), falling back to Windows-1252 for legacy CSV exports. */
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Guess the delimiter from the first lines (ignoring quoted text). */
export function detectDelimiter(text) {
  const sample = text.slice(0, 20000).split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 20);
  const cands = [',', ';', '\t', '|'];
  let best = ',';
  let bestScore = -1;
  for (const d of cands) {
    const counts = sample.map((line) => {
      let n = 0, q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') q = !q;
        else if (ch === d && !q) n++;
      }
      return n;
    });
    if (!counts.length || counts[0] === 0) continue;
    const consistent = counts.filter((c) => c === counts[0]).length / counts.length;
    const score = counts[0] * consistent;
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best;
}

/** RFC 4180 CSV parser (quotes, escaped quotes, newlines in quotes, CRLF). */
export function parseCsv(text, delim = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
      } else field += ch;
    } else if (ch === '"' && field === '') q = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** Convert plain numeric strings to numbers, keeping things like "007" or long IDs as text. */
export function autoValue(s) {
  if (typeof s !== 'string') return s;
  const t = s.trim();
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(t) && t.replace(/[-.]/g, '').length <= 15) return Number(t);
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  return s;
}

/** Excel sheet-name rules: ≤31 chars, no []:*?/\ , not blank, unique (case-insensitive), not "History". */
export function safeSheetName(name, used) {
  let base = String(name || 'Sheet').replace(/[[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim() || 'Sheet';
  if (base.toLowerCase() === 'history') base = 'History 1';
  base = base.slice(0, 31);
  let n = base;
  let i = 2;
  while (used.has(n.toLowerCase())) {
    const suf = ` (${i++})`;
    n = base.slice(0, 31 - suf.length) + suf;
  }
  used.add(n.toLowerCase());
  return n;
}

/** Small HTML preview table for an array of arrays. */
export function previewTable(rows, { maxRows = 50, maxCols = 30, header = true } = {}) {
  const shown = rows.slice(0, maxRows);
  const cols = Math.min(maxCols, Math.max(0, ...shown.map((r) => r.length)));
  if (!shown.length || !cols) return h('p', { class: 'muted small' }, 'This sheet is empty.');
  const cell = (v) => { const s = v == null ? '' : String(v); return s.length > 80 ? s.slice(0, 80) + '...' : s; };
  const head = header ? shown[0] : null;
  const body = header ? shown.slice(1) : shown;
  return h('div', {},
    h('div', { class: 'table-wrap' },
      h('table', { class: 'data' },
        head ? h('thead', {}, h('tr', {}, Array.from({ length: cols }, (_, i) => h('th', {}, cell(head[i]))))) : null,
        h('tbody', {}, body.map((r) => h('tr', {}, Array.from({ length: cols }, (_, i) => h('td', {}, cell(r[i])))))))),
    rows.length > maxRows || cols < Math.max(...rows.slice(0, maxRows).map((r) => r.length))
      ? h('p', { class: 'dx-preview-note' }, `Preview shows the first ${Math.min(maxRows, rows.length)} of ${rows.length} rows.`) : null);
}
