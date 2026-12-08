// RFC 4180 CSV parsing / writing with delimiter detection.

const CANDIDATES = [',', ';', '\t', '|'];

/** Guess the delimiter by checking which candidate gives the most consistent column count (outside quotes). */
export function detectDelimiter(text) {
  const sample = text.slice(0, 64 * 1024);
  let best = ',';
  let bestScore = -1;
  for (const d of CANDIDATES) {
    const rows = parseCSV(sample, d, 30);
    if (rows.length < 1) continue;
    const counts = rows.slice(0, rows.length > 1 ? -1 : undefined).map((r) => r.length); // last row may be cut
    const first = counts[0] || 1;
    if (first < 2) continue;
    const consistent = counts.filter((c) => c === first).length / counts.length;
    const score = consistent * 100 + Math.min(first, 50);
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best;
}

/**
 * Parse CSV text into an array of rows (arrays of strings).
 * Handles quoted fields, "" escapes, delimiters/newlines inside quotes, CRLF/LF/CR line endings and a BOM.
 */
export function parseCSV(text, delimiter = ',', maxRows = Infinity) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let i = 0;
  let inQuotes = false;
  let fieldStarted = false; // distinguishes "" (empty quoted) handling
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && !fieldStarted) { inQuotes = true; fieldStarted = true; i++; continue; }
    if (c === delimiter) { row.push(field); field = ''; fieldStarted = false; i++; continue; }
    if (c === '\r' || c === '\n') {
      row.push(field); field = ''; fieldStarted = false;
      rows.push(row); row = [];
      if (rows.length >= maxRows) return rows;
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += c; fieldStarted = true; i++;
  }
  if (field !== '' || fieldStarted || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const NUM = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** Convert a CSV string cell into a typed JSON value. */
export function inferType(s) {
  const t = s.trim();
  if (t === '') return null;
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^null$/i.test(t)) return null;
  if (NUM.test(t)) {
    const v = Number(t);
    // Keep as string if conversion would lose digits (e.g. long IDs, phone numbers).
    if (Number.isFinite(v) && (!/^-?\d+$/.test(t) || Number.isSafeInteger(v))) return v;
  }
  return s;
}

/** rows → JSON value. header: use the first row as keys. */
export function rowsToJSON(rows, { header = true, infer = true, skipEmpty = true } = {}) {
  let data = rows;
  if (skipEmpty) data = data.filter((r) => r.some((c) => c.trim() !== ''));
  const conv = infer ? inferType : (s) => s;
  if (!header) return data.map((r) => r.map(conv));
  const [head = [], ...body] = data;
  const keys = [];
  const seen = new Map();
  head.forEach((k, i) => {
    let key = k.trim() || `column${i + 1}`;
    if (seen.has(key)) { const c = seen.get(key) + 1; seen.set(key, c); key = `${key}_${c}`; } else seen.set(key, 1);
    keys.push(key);
  });
  return body.map((r) => {
    const o = {};
    const len = Math.max(keys.length, r.length);
    for (let i = 0; i < len; i++) {
      const k = keys[i] ?? `column${i + 1}`;
      o[k] = r[i] === undefined ? null : conv(r[i]);
    }
    return o;
  });
}

/** Flatten nested objects into dot-path keys. Arrays become JSON strings unless they are arrays of primitives and joinArrays is set. */
export function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) flatten(v, key, out);
    else if (v && typeof v === 'object') out[key] = JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}

function cellString(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export function escapeCell(s, delimiter) {
  if (s.includes('"') || s.includes(delimiter) || /[\r\n]/.test(s) || /^\s|\s$/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** JSON value → CSV text. Accepts an array of objects, array of arrays, or a single object. */
export function jsonToCSV(value, { delimiter = ',', header = true, eol = '\r\n' } = {}) {
  let arr = value;
  if (!Array.isArray(arr)) {
    if (arr && typeof arr === 'object') {
      // An object whose single array property holds the rows, e.g. { "data": [...] }
      const arrays = Object.values(arr).filter(Array.isArray);
      arr = arrays.length === 1 && Object.keys(arr).length === 1 ? arrays[0] : [arr];
    } else arr = [arr];
  }
  if (arr.every((r) => Array.isArray(r))) {
    return arr.map((r) => r.map((c) => escapeCell(cellString(c), delimiter)).join(delimiter)).join(eol);
  }
  const flat = arr.map((r) => (r && typeof r === 'object' && !Array.isArray(r) ? flatten(r) : { value: r }));
  const cols = [];
  const seen = new Set();
  for (const r of flat) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); cols.push(k); }
  const lines = [];
  if (header) lines.push(cols.map((c) => escapeCell(c, delimiter)).join(delimiter));
  for (const r of flat) lines.push(cols.map((c) => escapeCell(cellString(r[c]), delimiter)).join(delimiter));
  return lines.join(eol);
}
