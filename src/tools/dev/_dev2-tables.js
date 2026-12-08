// Turn CSV / TSV / XLSX / JSON / NDJSON files into typed tables. Shared by "Query CSV with SQL".
import { detectDelimiter, parseCSV } from '../utils/_utils-csv.js';

const INT = /^[-+]?(0|[1-9]\d{0,18})$/;
const REAL = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;

export function sqlIdent(name, taken = new Set()) {
  let n = String(name ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
  if (!n) n = 'col';
  if (/^\d/.test(n)) n = `t_${n}`;
  let u = n; let i = 2;
  while (taken.has(u)) u = `${n}_${i++}`;
  taken.add(u);
  return u;
}

/** rows: array of arrays (first row = header when header=true). Returns {columns:[{name,type}], rows} with typed values (null for empty). */
export function typeRows(rawRows, { header = true } = {}) {
  const width = rawRows.reduce((m, r) => Math.max(m, r.length), 0);
  const head = header && rawRows.length ? rawRows[0] : [];
  const body = header ? rawRows.slice(1) : rawRows;
  const taken = new Set();
  const names = Array.from({ length: width }, (_, i) => sqlIdent(head[i] != null && String(head[i]).trim() !== '' ? head[i] : `column_${i + 1}`, taken));
  const types = names.map((_, c) => {
    let t = 'INTEGER'; let any = false;
    for (const r of body) {
      const v = r[c];
      if (v === undefined || v === null || v === '') continue;
      if (typeof v === 'number') { any = true; if (!Number.isInteger(v)) t = t === 'TEXT' ? 'TEXT' : 'REAL'; continue; }
      if (typeof v === 'boolean') { any = true; continue; }
      const s = String(v).trim(); any = true;
      if (t === 'INTEGER' && INT.test(s) && !/^[-+]?0\d/.test(s)) continue;
      if ((t === 'INTEGER' || t === 'REAL') && REAL.test(s) && !/^[-+]?0\d/.test(s)) { t = 'REAL'; continue; }
      t = 'TEXT'; break;
    }
    return any ? t : 'TEXT';
  });
  const rows = body.map((r) => names.map((_, c) => {
    const v = r[c];
    if (v === undefined || v === null || v === '') return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (types[c] === 'TEXT') return typeof v === 'string' ? v : String(v);
    if (typeof v === 'number') return v;
    const n = Number(String(v).trim());
    return types[c] === 'INTEGER' && !Number.isSafeInteger(n) ? String(v).trim() : n;
  }));
  return { columns: names.map((name, i) => ({ name, type: types[i] })), rows };
}

const flat = (o, p = '', out = {}) => {
  for (const [k, v] of Object.entries(o)) {
    const key = p ? `${p}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, key, out); else out[key] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return out;
};

export function jsonToRows(value) {
  let arr = value;
  if (!Array.isArray(arr)) {
    const firstArr = arr && typeof arr === 'object' ? Object.values(arr).find((v) => Array.isArray(v) && v.length && typeof v[0] === 'object') : null;
    arr = firstArr || [arr];
  }
  const objs = arr.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? flat(x) : { value: Array.isArray(x) ? JSON.stringify(x) : x }));
  const keys = []; const seen = new Set();
  for (const o of objs) for (const k of Object.keys(o)) if (!seen.has(k)) { seen.add(k); keys.push(k); }
  return [keys, ...objs.map((o) => keys.map((k) => (o[k] === undefined ? null : o[k])))];
}

/** Read a File into one or more raw tables: [{name, rows (incl. header)}]. */
export async function readTables(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'numbers'].includes(ext)) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true, dense: true });
    return wb.SheetNames.map((s) => ({ name: wb.SheetNames.length > 1 ? `${file.name.replace(/\.[^.]+$/, '')}_${s}` : file.name, rows: XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, raw: true, defval: null, blankrows: false })
      .map((r) => r.map((v) => (v instanceof Date ? v.toISOString().replace(/T00:00:00\.000Z$/, '').replace(/\.000Z$/, 'Z') : v))) })).filter((t) => t.rows.length);
  }
  const text = await file.text();
  if (ext === 'json' || ext === 'geojson' || (/^\s*[[{]/.test(text) && !['csv', 'tsv', 'txt'].includes(ext))) {
    try { const v = JSON.parse(text); return [{ name: file.name, rows: jsonToRows(v.type === 'FeatureCollection' ? v.features.map((f) => ({ ...f.properties, geometry_type: f.geometry && f.geometry.type })) : v) }]; } catch (e) {
      if (ext === 'json') {
        const lines = text.split('\n').filter((l) => l.trim());
        try { return [{ name: file.name, rows: jsonToRows(lines.map((l) => JSON.parse(l))) }]; } catch { throw new Error(`${file.name}: invalid JSON (${e.message}).`); }
      }
    }
  }
  if (ext === 'ndjson' || ext === 'jsonl') return [{ name: file.name, rows: jsonToRows(text.split('\n').filter((l) => l.trim()).map((l, i) => { try { return JSON.parse(l); } catch { throw new Error(`${file.name}: line ${i + 1} is not valid JSON.`); } })) }];
  const delim = ext === 'tsv' ? '\t' : detectDelimiter(text);
  const rows = parseCSV(text, delim);
  while (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
  return [{ name: file.name, rows }];
}

export function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
