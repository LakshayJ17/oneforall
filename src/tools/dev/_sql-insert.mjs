// JSON / CSV to SQL: input parsing, column type inference, dialect-aware quoting, CREATE TABLE + INSERT, IN lists.
// DOM-free so it can be unit tested in Node.
import { parseCSV, detectDelimiter } from '../utils/_utils-csv.js';

export const DIALECTS = [['postgresql', 'PostgreSQL'], ['mysql', 'MySQL / MariaDB'], ['sqlite', 'SQLite'], ['sqlserver', 'SQL Server']];

/** Quote an identifier for the dialect, doubling the closing quote character inside it. */
export function quoteIdent(name, dialect) {
  const s = String(name);
  if (dialect === 'mysql') return `\`${s.replace(/`/g, '``')}\``;
  if (dialect === 'sqlserver') return `[${s.replace(/]/g, ']]')}]`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** Table name, allowing schema.table (each part quoted separately). */
export function quoteTable(name, dialect) {
  const parts = String(name || 'my_table').split('.').map((p) => p.trim()).filter(Boolean);
  return (parts.length ? parts : ['my_table']).map((p) => quoteIdent(p, dialect)).join('.');
}

/**
 * String literal. Single quotes are doubled everywhere. MySQL treats backslash as an escape by default, so it is doubled too.
 * SQL Server gets an N prefix when the text is not plain ASCII, so Unicode survives in NVARCHAR columns.
 */
export function quoteString(v, dialect) {
  let s = String(v).replace(/'/g, "''");
  if (dialect === 'mysql') s = s.replace(/\\/g, '\\\\');
  if (dialect === 'sqlserver' && /[^\x00-\x7f]/.test(s)) return `N'${s}'`;
  return `'${s}'`;
}

export function boolLiteral(b, dialect) {
  if (dialect === 'postgresql' || dialect === 'mysql') return b ? 'TRUE' : 'FALSE';
  return b ? '1' : '0';
}

const INT_RE = /^[-+]?(0|[1-9]\d*)$/;
const DEC_RE = /^[-+]?(0|[1-9]\d*)?\.\d+$|^[-+]?(0|[1-9]\d*)\.\d*$/;
const FLOAT_RE = /^[-+]?(\d+\.?\d*|\.\d+)[eE][-+]?\d+$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TS_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
const validDate = (y, m, d) => { const t = new Date(Date.UTC(+y, +m - 1, +d)); return t.getUTCFullYear() === +y && t.getUTCMonth() === +m - 1 && t.getUTCDate() === +d; };

/** Parse pasted text: JSON (array of objects, one object, or array of arrays with a header row), NDJSON, or CSV/TSV. */
export function parseInput(text, { delimiter = 'auto' } = {}) {
  const t = String(text || '').replace(/^\ufeff/, '').trim();
  if (!t) return { columns: [], rows: [], source: 'empty' };
  if (/^[[{]/.test(t)) {
    let value;
    try { value = JSON.parse(t); } catch (e) {
      // NDJSON: one JSON object per line.
      const lines = t.split(/\r?\n/).filter((l) => l.trim());
      try { value = lines.map((l) => JSON.parse(l)); } catch { throw new Error(`Invalid JSON: ${e.message}`); }
    }
    return fromJSON(value);
  }
  const d = delimiter === 'auto' ? detectDelimiter(t) : delimiter;
  const raw = parseCSV(t, d).filter((r) => !(r.length === 1 && r[0] === ''));
  if (!raw.length) return { columns: [], rows: [], source: 'csv' };
  const width = raw.reduce((m, r) => Math.max(m, r.length), 0);
  const columns = uniqueNames(Array.from({ length: width }, (_, i) => raw[0][i]));
  const rows = raw.slice(1).map((r) => Array.from({ length: width }, (_, i) => (r[i] === undefined ? '' : r[i])));
  return { columns, rows, source: 'csv', delimiter: d };
}

function uniqueNames(names) {
  const seen = new Map();
  return names.map((n, i) => {
    let k = n == null || String(n).trim() === '' ? `column_${i + 1}` : String(n).trim();
    if (seen.has(k)) { const c = seen.get(k) + 1; seen.set(k, c); k = `${k}_${c}`; } else seen.set(k, 1);
    return k;
  });
}

export function fromJSON(value) {
  let arr = value;
  if (!Array.isArray(arr)) {
    const arrays = arr && typeof arr === 'object' ? Object.values(arr).filter(Array.isArray) : [];
    arr = arrays.length === 1 && Object.keys(arr).length === 1 ? arrays[0] : [arr];
  }
  if (!arr.length) return { columns: [], rows: [], source: 'json' };
  if (arr.every(Array.isArray)) {
    const width = arr.reduce((m, r) => Math.max(m, r.length), 0);
    const columns = uniqueNames(Array.from({ length: width }, (_, i) => (arr[0][i] == null ? '' : String(arr[0][i]))));
    return { columns, rows: arr.slice(1).map((r) => Array.from({ length: width }, (_, i) => (r[i] === undefined ? null : r[i]))), source: 'json' };
  }
  const columns = []; const seen = new Set();
  for (const r of arr) {
    const o = r && typeof r === 'object' && !Array.isArray(r) ? r : { value: r };
    for (const k of Object.keys(o)) if (!seen.has(k)) { seen.add(k); columns.push(k); }
  }
  const rows = arr.map((r) => { const o = r && typeof r === 'object' && !Array.isArray(r) ? r : { value: r }; return columns.map((c) => (o[c] === undefined ? null : o[c])); });
  return { columns, rows, source: 'json' };
}

/**
 * Infer a column type from its values. CSV cells are strings; JSON values keep their JSON types
 * (a JSON string is never treated as a number, so zip codes and ids stay text).
 * Returns { kind: 'integer'|'bigint'|'decimal'|'float'|'boolean'|'date'|'timestamp'|'text', precision, scale, maxLen, tz }.
 */
export function inferColumn(values, source) {
  let kind = null; let maxLen = 0; let intDigits = 0; let scale = 0; let tz = false; let big = false;
  const merge = (k) => {
    if (kind === null || kind === k) { kind = k; return; }
    const num = ['integer', 'decimal', 'float'];
    if (num.includes(kind) && num.includes(k)) { kind = kind === 'float' || k === 'float' ? 'float' : 'decimal'; return; }
    if ((kind === 'date' && k === 'timestamp') || (kind === 'timestamp' && k === 'date')) { kind = 'timestamp'; return; }
    kind = 'text';
  };
  for (const v of values) {
    if (v === null || v === undefined || v === '') continue;
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    maxLen = Math.max(maxLen, s.length);
    if (kind === 'text') continue;
    if (typeof v === 'boolean') { merge('boolean'); continue; }
    if (typeof v === 'object') { merge('text'); continue; }
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) { merge('text'); continue; }
      if (Number.isInteger(v) && !/e/i.test(s)) { merge('integer'); intDigits = Math.max(intDigits, s.replace('-', '').length); if (Math.abs(v) > 2147483647) big = true; continue; }
      if (/e/i.test(s)) { merge('float'); continue; }
      const [a, b = ''] = s.replace('-', '').split('.');
      intDigits = Math.max(intDigits, a.length); scale = Math.max(scale, b.length); merge('decimal'); continue;
    }
    const x = s.trim();
    if (source !== 'json') {
      if (/^(true|false)$/i.test(x)) { merge('boolean'); continue; }
      if (INT_RE.test(x) && !/^[-+]?0\d/.test(x)) {
        const digits = x.replace(/^[-+]/, '');
        if (digits.length > 18) { merge('text'); continue; }
        intDigits = Math.max(intDigits, digits.length); if (Math.abs(Number(x)) > 2147483647) big = true; merge('integer'); continue;
      }
      if (DEC_RE.test(x)) {
        const [a = '', b = ''] = x.replace(/^[-+]/, '').split('.');
        intDigits = Math.max(intDigits, a.replace(/^0+(?=\d)/, '').length || 1); scale = Math.max(scale, b.length); merge('decimal'); continue;
      }
      if (FLOAT_RE.test(x)) { merge('float'); continue; }
    }
    let m = DATE_RE.exec(x);
    if (m && validDate(m[1], m[2], m[3])) { merge('date'); continue; }
    m = TS_RE.exec(x);
    if (m && validDate(m[1], m[2], m[3]) && +m[4] < 24 && +m[5] < 60 && (!m[6] || +m[6] < 60)) { if (m[8]) tz = true; merge('timestamp'); continue; }
    merge('text');
  }
  if (kind === null) kind = 'text';
  if (kind === 'integer' && big) kind = 'bigint';
  if (kind === 'decimal' && intDigits + scale > 38) kind = 'float';
  return { kind, precision: Math.max(1, intDigits + scale), scale, maxLen, tz };
}

/** SQL type name for an inferred column in a dialect. */
export function sqlType(col, dialect) {
  const { kind, precision, scale, maxLen, tz } = col;
  const D = dialect;
  switch (kind) {
    case 'integer': return D === 'mysql' ? 'INT' : D === 'sqlite' ? 'INTEGER' : D === 'sqlserver' ? 'INT' : 'INTEGER';
    case 'bigint': return D === 'sqlite' ? 'INTEGER' : 'BIGINT';
    case 'decimal': {
      if (D === 'sqlite') return 'REAL';
      const p = Math.min(38, Math.max(precision, scale + 1) + 2); // a little headroom for larger values
      return `${D === 'postgresql' ? 'NUMERIC' : 'DECIMAL'}(${p}, ${scale})`;
    }
    case 'float': return D === 'postgresql' ? 'DOUBLE PRECISION' : D === 'mysql' ? 'DOUBLE' : D === 'sqlserver' ? 'FLOAT' : 'REAL';
    case 'boolean': return D === 'sqlserver' ? 'BIT' : 'BOOLEAN';
    case 'date': return 'DATE';
    case 'timestamp': return D === 'postgresql' ? (tz ? 'TIMESTAMPTZ' : 'TIMESTAMP') : D === 'mysql' ? 'DATETIME' : D === 'sqlserver' ? (tz ? 'DATETIMEOFFSET' : 'DATETIME2') : 'TIMESTAMP';
    default:
      if (D === 'mysql') return maxLen <= 255 ? 'VARCHAR(255)' : 'TEXT';
      if (D === 'sqlserver') return maxLen <= 255 ? 'NVARCHAR(255)' : maxLen <= 4000 ? 'NVARCHAR(4000)' : 'NVARCHAR(MAX)';
      return 'TEXT';
  }
}

/** Timestamp text for MySQL DATETIME: 'YYYY-MM-DD HH:MM:SS[.ffffff]', converted to UTC when an offset is given. */
function mysqlTimestamp(x) {
  const m = TS_RE.exec(x);
  if (!m) return x;
  if (m[8]) {
    const d = new Date(x.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
    if (!Number.isNaN(d.getTime())) return d.toISOString().replace('T', ' ').replace(/\.000Z$|Z$/, '');
  }
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6] || '00'}${m[7] ? m[7].slice(0, 7) : ''}`;
}

/** One value as an SQL literal for a column. */
export function literal(v, col, dialect, { emptyAsNull = true } = {}) {
  if (v === null || v === undefined) return 'NULL';
  if (v === '' && (emptyAsNull || col.kind !== 'text')) return 'NULL';
  const k = col.kind;
  if (k === 'boolean') return boolLiteral(typeof v === 'boolean' ? v : /^true$/i.test(String(v).trim()), dialect);
  if (k === 'integer' || k === 'bigint') return String(v).trim().replace(/^\+/, '');
  if (k === 'decimal' || k === 'float') return String(v).trim().replace(/^\+/, '').replace(/^(-?)\./, '$10.').replace(/\.$/, '');
  if (k === 'timestamp' && (dialect === 'mysql' || (dialect === 'sqlserver' && !col.tz))) return quoteString(mysqlTimestamp(String(v).trim()), dialect);
  if (k === 'date' || k === 'timestamp') return quoteString(String(v).trim(), dialect);
  return quoteString(typeof v === 'object' ? JSON.stringify(v) : v, dialect);
}

/** snake_case identifier, for the "Clean column names" option. */
export function snakeCase(name, taken) {
  let n = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'column';
  if (/^\d/.test(n)) n = `c_${n}`;
  let u = n; let i = 2;
  while (taken.has(u)) u = `${n}_${i++}`;
  taken.add(u);
  return u;
}

const TX = { postgresql: ['BEGIN;', 'COMMIT;'], mysql: ['START TRANSACTION;', 'COMMIT;'], sqlite: ['BEGIN TRANSACTION;', 'COMMIT;'], sqlserver: ['BEGIN TRANSACTION;', 'COMMIT;'] };

/**
 * Build SQL from { columns, rows, source }.
 * options: dialect, table, batch (rows per INSERT), createTable, emptyAsNull, cleanNames, transaction, dropTable.
 */
export function buildSQL(data, { dialect = 'postgresql', table = 'my_table', batch = 100, createTable = true, emptyAsNull = true, cleanNames = false, transaction = false, dropTable = false } = {}) {
  const { rows, source } = data;
  const taken = new Set();
  const names = cleanNames ? data.columns.map((c) => snakeCase(c, taken)) : data.columns;
  const cols = names.map((name, i) => ({ name, ...inferColumn(rows.map((r) => r[i]), source) }));
  const tbl = quoteTable(table, dialect);
  let size = Math.max(1, Math.floor(+batch) || 1);
  if (dialect === 'sqlserver') size = Math.min(size, 1000); // SQL Server allows at most 1000 rows per VALUES list
  const out = [];
  if (transaction) out.push(TX[dialect][0], '');
  if (dropTable) out.push(`DROP TABLE IF EXISTS ${tbl};`, '');
  if (createTable && cols.length) out.push(`CREATE TABLE ${tbl} (\n${cols.map((c) => `  ${quoteIdent(c.name, dialect)} ${sqlType(c, dialect)}`).join(',\n')}\n);`, '');
  if (cols.length) {
    const colList = cols.map((c) => quoteIdent(c.name, dialect)).join(', ');
    for (let i = 0; i < rows.length; i += size) {
      const chunk = rows.slice(i, i + size).map((r) => `(${cols.map((c, j) => literal(r[j], c, dialect, { emptyAsNull })).join(', ')})`);
      out.push(size === 1 ? `INSERT INTO ${tbl} (${colList}) VALUES ${chunk[0]};` : `INSERT INTO ${tbl} (${colList}) VALUES\n  ${chunk.join(',\n  ')};`);
    }
  }
  if (transaction) out.push('', TX[dialect][1]);
  return `${out.join('\n').replace(/\n+$/, '')}\n`;
}

/** Column summary for display: [{ name, type }]. */
export function describeColumns(data, { dialect = 'postgresql', cleanNames = false } = {}) {
  const taken = new Set();
  return data.columns.map((c, i) => {
    const col = inferColumn(data.rows.map((r) => r[i]), data.source);
    return { name: cleanNames ? snakeCase(c, taken) : c, type: sqlType(col, dialect), kind: col.kind };
  });
}

/**
 * Split a pasted list into values. split: 'auto' (lines if there are several, else commas), 'lines', 'comma', 'whitespace'.
 */
export function splitList(text, { split = 'auto', trim = true, stripQuotes = true, dedupe = true, skipEmpty = true } = {}) {
  let t = String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  let mode = split;
  if (mode === 'auto') mode = t.trim().includes('\n') ? 'lines' : 'comma';
  // Allow a pasted IN list like ('a', 'b') or (1, 2).
  if (mode === 'comma') t = t.trim().replace(/^\(([\s\S]*)\)$/, '$1');
  let vals;
  if (mode === 'lines') vals = t.split('\n');
  else if (mode === 'whitespace') vals = t.split(/\s+/);
  else vals = (parseCSV(t.replace(/\n/g, ','), ',')[0] || []);
  if (mode === 'lines') vals = vals.map((v) => v.replace(/,\s*$/, ''));
  if (trim) vals = vals.map((v) => v.trim());
  if (stripQuotes) vals = vals.map((v) => { const m = /^(['"`])([\s\S]*)\1$/.exec(v); return m ? m[2].replace(m[1] === "'" ? /''/g : /(?!)/g, "'") : v; });
  if (skipEmpty) vals = vals.filter((v) => v !== '');
  if (dedupe) vals = [...new Set(vals)];
  return vals;
}

/** ('a', 'b') or (1, 2). quote: 'auto' (numbers stay bare when every value is a number), 'always', 'never'. */
export function inClause(values, { dialect = 'postgresql', quote = 'auto', column = '', perLine = 0 } = {}) {
  const numeric = values.length > 0 && values.every((v) => /^[-+]?(\d+\.?\d*|\.\d+)$/.test(v) && !/^[-+]?0\d/.test(v));
  const bare = quote === 'never' || (quote === 'auto' && numeric);
  const lits = values.map((v) => (bare ? v : quoteString(v, dialect)));
  let body;
  if (perLine > 0 && lits.length > perLine) {
    const lines = [];
    for (let i = 0; i < lits.length; i += perLine) lines.push(lits.slice(i, i + perLine).join(', '));
    body = `(\n  ${lines.join(',\n  ')}\n)`;
  } else body = `(${lits.join(', ')})`;
  return column.trim() ? `WHERE ${quoteIdentMaybe(column.trim(), dialect)} IN ${body}` : body;
}

const quoteIdentMaybe = (c, d) => (/^[A-Za-z_][\w.]*$/.test(c) ? c : quoteIdent(c, d));
