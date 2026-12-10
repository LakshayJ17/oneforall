// JSON diff, flatten / unflatten, key sorting and formatting. DOM-free so it can be unit tested in Node.
import { diff as seqDiff } from '../utils/_utils-diff.js';

/** Error with 1-based line and column. */
export class JSONError extends Error {
  constructor(message, pos, text) {
    const before = text.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    super(message);
    this.pos = pos; this.line = line; this.col = col;
    const lineText = text.split('\n')[line - 1] ?? '';
    const start = Math.max(0, col - 50);
    this.snippet = `${lineText.slice(start, start + 100)}\n${' '.repeat(Math.max(0, col - 1 - start))}^`;
  }
}

const describe = (c) => (c === undefined ? 'end of input' : c === '\n' ? 'a line break' : `'${c}'`);

/** Find where and why text is not valid JSON. Returns null when it is valid. */
export function locateJSONError(text) {
  let i = 0; let comma = 0; const n = text.length;
  const fail = (msg, at = i) => { throw new JSONError(msg, at, text); };
  const ws = () => {
    for (;;) {
      while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i++;
      if (text[i] === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) fail('Comments are not allowed in JSON');
      return;
    }
  };
  const str = () => {
    const start = i; i++;
    while (i < n) {
      const c = text[i];
      if (c === '"') { i++; return; }
      if (c === '\\') {
        const e = text[i + 1];
        if (e === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail('Invalid \\u escape: it needs 4 hex digits', i); i += 6; continue; }
        if (!'"\\/bfnrt'.includes(e) || e === undefined) fail(`Invalid escape sequence \\${e ?? ''}`, i);
        i += 2; continue;
      }
      if (c === '\n' || c === '\r') fail('Unterminated string: line breaks must be written as \\n', i);
      if (c < ' ') fail('Control characters must be escaped inside strings', i);
      i++;
    }
    fail('Unterminated string', start);
  };
  const value = (depth) => {
    if (depth > 5000) fail('Nesting is too deep');
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (text[i] === "'") fail('Property names must use double quotes, not single quotes');
        if (text[i] === '}') fail('Trailing comma before }', comma);
        if (text[i] !== '"') fail(`Expected a double-quoted property name but found ${describe(text[i])}`);
        str(); ws();
        if (text[i] !== ':') fail(`Expected ':' after property name but found ${describe(text[i])}`);
        i++; value(depth + 1); ws();
        if (text[i] === ',') { comma = i; i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail(`Expected ',' or '}' after property value but found ${describe(text[i])}`);
      }
    }
    if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        ws();
        if (text[i] === ']') fail('Trailing comma before ]', comma);
        value(depth + 1); ws();
        if (text[i] === ',') { comma = i; i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail(`Expected ',' or ']' after array element but found ${describe(text[i])}`);
      }
    }
    if (c === '"') { str(); return; }
    if (c === "'") fail('Strings must use double quotes, not single quotes');
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (m && m[0] && m[0] !== '-') { i += m[0].length; return; }
    for (const lit of ['true', 'false', 'null']) if (text.startsWith(lit, i)) { i += lit.length; return; }
    if (c === undefined) fail('Unexpected end of input: a value is missing');
    if (/[A-Za-z_]/.test(c)) { const word = /^[A-Za-z_]\w*/.exec(text.slice(i))[0]; fail(`Unexpected word '${word}'${/^(True|False|None|NaN|Infinity|undefined)$/.test(word) ? ' (JSON only has true, false and null)' : ''}`); }
    fail(`Unexpected ${describe(c)}`);
  };
  try {
    if (text.charCodeAt(0) === 0xfeff) i = 1;
    value(0); ws();
    if (i < n) fail(`Unexpected ${describe(text[i])} after the end of the JSON value`);
    return null;
  } catch (e) {
    if (e instanceof JSONError) return e;
    throw e;
  }
}

/** JSON.parse that throws a JSONError with line and column on failure. label prefixes the message. */
export function parseJSON(text, label = '') {
  const t = String(text ?? '');
  if (!t.trim()) throw Object.assign(new Error(`${label ? `${label}: ` : ''}nothing to read yet`), { empty: true });
  try { return JSON.parse(t.replace(/^\ufeff/, '')); } catch (e) {
    const loc = locateJSONError(t);
    if (loc) { loc.message = `${label ? `${label}: ` : ''}${loc.message} (line ${loc.line}, column ${loc.col})`; throw loc; }
    throw new Error(`${label ? `${label}: ` : ''}${e.message}`);
  }
}

const cmpCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const ORDERED = Symbol('ordered');
const ordered = (pairs) => { pairs[ORDERED] = true; return pairs; };

// ---------- paths ----------
const IDENT = /^[A-Za-z_$][\w$]*$/;
/** Display path like a.b[0]["odd key"] */
export function pathString(parts) {
  let s = '';
  for (const p of parts) {
    if (typeof p === 'number') s += `[${p}]`;
    else if (IDENT.test(p)) s += s ? `.${p}` : p;
    else s += `[${JSON.stringify(p)}]`;
  }
  return s || '(root)';
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const typeName = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/** Stable text of a value with sorted keys (and optionally sorted arrays), for equality checks. */
export function canonical(v, sortArrays = false) {
  if (Array.isArray(v)) { const items = v.map((x) => canonical(x, sortArrays)); if (sortArrays) items.sort(); return `[${items.join(',')}]`; }
  if (isObj(v)) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k], sortArrays)}`).join(',')}}`;
  return JSON.stringify(v);
}

/**
 * Structural diff. Key order never matters. Arrays are aligned by content (insertions do not shift every later element),
 * or compared as unordered multisets when ignoreArrayOrder is set.
 * Returns [{ op: 'added'|'removed'|'changed', path: (string|number)[], old?, new? }].
 */
export function diffJSON(a, b, { ignoreArrayOrder = false } = {}) {
  const out = [];
  const walk = (x, y, path) => {
    if (isObj(x) && isObj(y)) {
      for (const k of Object.keys(x)) {
        if (!Object.prototype.hasOwnProperty.call(y, k)) out.push({ op: 'removed', path: [...path, k], old: x[k] });
        else walk(x[k], y[k], [...path, k]);
      }
      for (const k of Object.keys(y)) if (!Object.prototype.hasOwnProperty.call(x, k)) out.push({ op: 'added', path: [...path, k], new: y[k] });
      return;
    }
    if (Array.isArray(x) && Array.isArray(y)) { (ignoreArrayOrder ? arrUnordered : arrOrdered)(x, y, path); return; }
    if (typeName(x) !== typeName(y) || (typeof x !== 'object' && x !== y)) out.push({ op: 'changed', path, old: x, new: y });
  };
  const arrOrdered = (x, y, path) => {
    const key = (v) => canonical(v, ignoreArrayOrder);
    let ops;
    try { ops = seqDiff(x, y, key, 4000); } catch { ops = null; }
    if (!ops) { // too different: compare by index
      const m = Math.max(x.length, y.length);
      for (let i = 0; i < m; i++) {
        if (i >= y.length) out.push({ op: 'removed', path: [...path, i], old: x[i] });
        else if (i >= x.length) out.push({ op: 'added', path: [...path, i], new: y[i] });
        else walk(x[i], y[i], [...path, i]);
      }
      return;
    }
    // Pair runs of deletions and additions as in-place changes so nested edits show the inner path.
    for (let k = 0; k < ops.length;) {
      if (ops[k].t === 'eq') { k++; continue; }
      const dels = []; const adds = [];
      while (k < ops.length && ops[k].t !== 'eq') { (ops[k].t === 'del' ? dels : adds).push(ops[k]); k++; }
      const pairs = Math.min(dels.length, adds.length);
      for (let p = 0; p < pairs; p++) walk(x[dels[p].a], y[adds[p].b], [...path, adds[p].b]);
      for (let p = pairs; p < dels.length; p++) out.push({ op: 'removed', path: [...path, dels[p].a], old: x[dels[p].a] });
      for (let p = pairs; p < adds.length; p++) out.push({ op: 'added', path: [...path, adds[p].b], new: y[adds[p].b] });
    }
  };
  const arrUnordered = (x, y, path) => {
    const pool = new Map();
    y.forEach((v, i) => { const k = canonical(v, true); if (!pool.has(k)) pool.set(k, []); pool.get(k).push(i); });
    const usedY = new Set(); const lostX = [];
    x.forEach((v, i) => { const list = pool.get(canonical(v, true)); if (list && list.length) usedY.add(list.shift()); else lostX.push(i); });
    const newY = y.map((_, i) => i).filter((i) => !usedY.has(i));
    // Pair leftovers of the same kind (e.g. two objects) so small edits inside an element show precisely.
    const pairs = Math.min(lostX.length, newY.length);
    const restX = []; const restY = [...newY];
    for (let p = 0; p < lostX.length; p++) {
      const xi = lostX[p];
      const j = p < pairs ? restY.findIndex((yi) => typeName(y[yi]) === typeName(x[xi]) && typeof x[xi] === 'object' && x[xi] !== null) : -1;
      if (j >= 0) { const yi = restY.splice(j, 1)[0]; walk(x[xi], y[yi], [...path, yi]); } else restX.push(xi);
    }
    for (const i of restX) out.push({ op: 'removed', path: [...path, i], old: x[i] });
    for (const i of restY) out.push({ op: 'added', path: [...path, i], new: y[i] });
  };
  walk(a, b, []);
  return out;
}

/** Pretty JSON with sorted keys (and sorted arrays when asked), used for the line views of a diff. */
export function normalizedText(v, { sortArrays = false } = {}) {
  const norm = (x) => {
    if (Array.isArray(x)) {
      const items = sortArrays ? x.map((it) => [canonical(it, true), it]).sort((p, q) => cmpCode(p[0], q[0])).map((p) => p[1]) : x;
      return items.map(norm);
    }
    if (isObj(x)) return ordered(Object.keys(x).sort().map((k) => [k, norm(x[k])]));
    return x;
  };
  return stringifyOrdered(norm(v), 2);
}

/** Line diff of two texts: [{ t: 'eq'|'del'|'add', a?: line, b?: line }] (line numbers are 1-based). */
export function lineDiff(textA, textB) {
  const A = textA.split('\n'); const B = textB.split('\n');
  const ops = seqDiff(A, B, (x) => x, 20000);
  return ops.map((o) => ({ t: o.t, text: o.t === 'add' ? B[o.b] : A[o.a], a: o.a == null ? null : o.a + 1, b: o.b == null ? null : o.b + 1 }));
}

/** Unified diff text with context lines. */
export function unifiedText(ops, context = 3, labels = ['original', 'changed']) {
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, i) => { if (o.t !== 'eq') for (let j = Math.max(0, i - context); j <= Math.min(ops.length - 1, i + context); j++) keep[j] = true; });
  const out = [`--- ${labels[0]}`, `+++ ${labels[1]}`];
  let i = 0;
  while (i < ops.length) {
    if (!keep[i]) { i++; continue; }
    let j = i; while (j < ops.length && keep[j]) j++;
    const hunk = ops.slice(i, j);
    const aStart = hunk.find((o) => o.a != null)?.a ?? 0; const bStart = hunk.find((o) => o.b != null)?.b ?? 0;
    const aLen = hunk.filter((o) => o.t !== 'add').length; const bLen = hunk.filter((o) => o.t !== 'del').length;
    out.push(`@@ -${aLen ? aStart : aStart - 1},${aLen} +${bLen ? bStart : bStart - 1},${bLen} @@`);
    for (const o of hunk) out.push(`${o.t === 'add' ? '+' : o.t === 'del' ? '-' : ' '}${o.text}`);
    i = j;
  }
  return out.length > 2 ? `${out.join('\n')}\n` : '';
}

// ---------- ordered stringify ----------
/**
 * Stringify where objects may be given as arrays of [key, value] pairs (wrapped by ordered()) so key order is exact,
 * even for integer-like keys that plain objects would move to the front.
 */
export function stringifyOrdered(v, indent = 2, level = 0) {
  const ind = indent === 'tab' ? '\t' : ' '.repeat(+indent || 0);
  const nl = ind ? '\n' : ''; const pad = ind.repeat(level + 1); const end = ind.repeat(level); const sep = ind ? ': ' : ':';
  if (Array.isArray(v) && v[ORDERED]) {
    if (!v.length) return '{}';
    return `{${nl}${v.map(([k, x]) => `${pad}${JSON.stringify(k)}${sep}${stringifyOrdered(x, indent, level + 1)}`).join(`,${nl}`)}${nl}${end}}`;
  }
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    return `[${nl}${v.map((x) => `${pad}${stringifyOrdered(x, indent, level + 1)}`).join(`,${nl}`)}${nl}${end}]`;
  }
  if (isObj(v)) return stringifyOrdered(ordered(Object.entries(v)), indent, level);
  return v === undefined ? 'null' : JSON.stringify(v);
}

// ---------- flatten / unflatten ----------
/**
 * Flatten to [[path, value]] pairs. arrays: 'brackets' gives a.b[0].c, 'sep' gives a.b.0.c.
 * Keys that contain the separator, brackets or quotes (or that are empty) are written as ["key"] so unflatten can restore them.
 * Empty objects and arrays are kept as {} and [] values.
 */
export function flattenEntries(value, { sep = '.', arrays = 'brackets' } = {}) {
  const out = [];
  const keySeg = (k, first) => {
    const needsQuote = k === '' || k.includes(sep) || /[[\]"]/.test(k) || (arrays === 'sep' && /^\d+$/.test(k));
    if (needsQuote) return `[${JSON.stringify(k)}]`;
    return first ? k : `${sep}${k}`;
  };
  const idxSeg = (i, first) => (arrays === 'sep' ? (first ? String(i) : `${sep}${i}`) : `[${i}]`);
  const walk = (v, path) => {
    if (Array.isArray(v)) {
      if (!v.length) { out.push([path, []]); return; }
      v.forEach((x, i) => walk(x, path + idxSeg(i, path === '')));
      return;
    }
    if (isObj(v)) {
      const keys = Object.keys(v);
      if (!keys.length) { out.push([path, {}]); return; }
      for (const k of keys) walk(v[k], path + keySeg(k, path === ''));
      return;
    }
    out.push([path, v]);
  };
  if (!isObj(value) && !Array.isArray(value)) return [['', value]];
  walk(value, '');
  return out;
}

export function flattenText(value, opts = {}, indent = 2) {
  const pairs = flattenEntries(value, opts);
  if (pairs.length === 1 && pairs[0][0] === '') return stringifyOrdered(pairs[0][1], indent);
  return stringifyOrdered(ordered(pairs), indent);
}

/** Parse a flat path into segments: numbers are array indexes, strings are keys. */
export function parsePath(path, { sep = '.', arrays = 'brackets' } = {}) {
  const segs = []; let i = 0; let cur = ''; const n = path.length;
  const pushCur = (force) => { if (cur !== '' || force) segs.push(arrays === 'sep' && /^\d+$/.test(cur) ? Number(cur) : cur); cur = ''; };
  while (i < n) {
    if (path[i] === '[') {
      const rest = path.slice(i);
      let m = /^\[(\d+)\]/.exec(rest);
      if (m) { pushCur(false); segs.push(Number(m[1])); i += m[0].length; continue; }
      m = /^\[("(?:[^"\\]|\\.)*")\]/.exec(rest);
      if (m) { pushCur(false); segs.push(JSON.parse(m[1])); i += m[0].length; continue; }
    }
    if (sep && path.startsWith(sep, i)) { if (cur !== '') pushCur(false); i += sep.length; continue; }
    cur += path[i]; i++;
  }
  if (cur !== '') pushCur(false);
  return segs;
}

/** Rebuild nested JSON from a flat object (path to value). Index segments create arrays. */
export function unflatten(flat, opts = {}) {
  if (!isObj(flat)) throw new Error('Unflatten needs a JSON object whose keys are paths, like {"a.b": 1, "a.c[0]": 2}.');
  const entries = Object.entries(flat);
  if (entries.length === 1 && entries[0][0] === '') return entries[0][1];
  let root;
  for (const [path, value] of entries) {
    const segs = parsePath(path, opts);
    if (!segs.length) throw new Error(`Empty path for value ${JSON.stringify(value)}`);
    if (root === undefined) root = typeof segs[0] === 'number' ? [] : {};
    let node = root;
    for (let s = 0; s < segs.length; s++) {
      const k = segs[s]; const last = s === segs.length - 1;
      if (typeof k === 'number' && !Array.isArray(node)) throw new Error(`Path "${path}" uses index [${k}] where an object already exists.`);
      if (typeof k === 'string' && Array.isArray(node)) throw new Error(`Path "${path}" uses key "${k}" where an array already exists.`);
      if (last) {
        if (node[k] !== undefined) throw new Error(`Path "${path}" is set twice or overlaps another path.`);
        node[k] = value; break;
      }
      const nextIsIdx = typeof segs[s + 1] === 'number';
      if (node[k] !== undefined && (node[k] === null || typeof node[k] !== 'object')) throw new Error(`Path "${path}" goes inside ${JSON.stringify(node[k])}, which another path set to a plain value.`);
      if (node[k] === undefined) node[k] = nextIsIdx ? [] : {};
      node = node[k];
    }
  }
  return root ?? {};
}

// ---------- sort ----------
const RANK = { boolean: 0, number: 1, string: 2 };
function cmpPrim(a, b) {
  const ta = a === null ? -1 : RANK[typeof a]; const tb = b === null ? -1 : RANK[typeof b];
  if (ta !== tb) return ta - tb;
  return typeof a === 'number' ? a - b : cmpCode(String(a), String(b));
}

/**
 * Sort keys recursively; returns ordered pairs ready for stringifyOrdered. order: 'asc' | 'desc'.
 * sortArrays sorts arrays whose items are all primitives. caseInsensitive compares keys ignoring case.
 */
export function sortKeys(v, { order = 'asc', sortArrays = false, caseInsensitive = false } = {}) {
  const dir = order === 'desc' ? -1 : 1;
  const keyCmp = (a, b) => dir * (caseInsensitive ? cmpCode(a.toLowerCase(), b.toLowerCase()) || cmpCode(a, b) : cmpCode(a, b));
  const walk = (x) => {
    if (Array.isArray(x)) {
      const items = x.map(walk);
      if (sortArrays && x.every((y) => y === null || typeof y !== 'object')) items.sort((p, q) => dir * cmpPrim(p, q));
      return items;
    }
    if (isObj(x)) return ordered(Object.keys(x).sort(keyCmp).map((k) => [k, walk(x[k])]));
    return x;
  };
  return walk(v);
}

export function sortText(v, opts = {}, indent = 2) { return stringifyOrdered(sortKeys(v, opts), indent); }

// ---------- format (token-preserving) ----------
/**
 * Re-indent or minify JSON text without parsing values, so key order, number spelling and big integers are kept exactly.
 * Call only on valid JSON. indent: number of spaces, 'tab', or 0 for minified.
 */
export function reformat(text, indent = 2) {
  const ind = indent === 'tab' ? '\t' : ' '.repeat(+indent || 0);
  const t = String(text).replace(/^\ufeff/, '');
  let out = ''; let level = 0; let i = 0; const n = t.length;
  const nl = () => (ind ? `\n${ind.repeat(level)}` : '');
  while (i < n) {
    const c = t[i];
    if (c === '"') {
      let j = i + 1;
      while (j < n && t[j] !== '"') j += t[j] === '\\' ? 2 : 1;
      out += t.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
    if (c === '{' || c === '[') {
      let j = i + 1; while (j < n && /\s/.test(t[j])) j++;
      if (t[j] === (c === '{' ? '}' : ']')) { out += c === '{' ? '{}' : '[]'; i = j + 1; continue; }
      level++; out += c + nl(); i++; continue;
    }
    if (c === '}' || c === ']') { level--; out += nl() + c; i++; continue; }
    if (c === ',') { out += `,${nl()}`; i++; continue; }
    if (c === ':') { out += ind ? ': ' : ':'; i++; continue; }
    out += c; i++;
  }
  return out;
}
