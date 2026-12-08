import { h, download, formatBytes } from '../../ui.js';
import { textarea, copyButton, toolbar, loadTextFile, stat } from './_utils-common.js';

const hasRaw = typeof JSON.rawJSON === 'function';

/** Parse JSON, preserving big/precise numbers exactly when the browser supports JSON.rawJSON. */
export function parseJSON(text) {
  let lossy = false;
  const value = JSON.parse(text, function (key, val, ctx) {
    if (typeof val === 'number' && ctx && typeof ctx.source === 'string') {
      // Keep the original literal if converting to a JS number would change it.
      const src = ctx.source;
      if (!numberRoundTrips(src, val)) {
        if (hasRaw) return JSON.rawJSON(src);
        lossy = true;
      }
    } else if (typeof val === 'number' && !ctx && Math.abs(val) > Number.MAX_SAFE_INTEGER) {
      lossy = true;
    }
    return val;
  });
  return { value, lossy };
}

function numberRoundTrips(src, val) {
  // Compare significant digits + exponent, so 1.0, 1e0 and 1 are equal but 12345678901234567890 ≠ 12345678901234567000.
  const norm = (str) => {
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(str);
    if (!m) return str;
    const all = m[2] + (m[3] || '');
    const lead = all.match(/^0*/)[0].length;
    const digits = all.slice(lead).replace(/0+$/, '');
    if (!digits) return '0';
    const exp = parseInt(m[4] || '0', 10) + m[2].length - lead;
    return `${m[1]}${digits}e${exp}`;
  };
  return norm(src) === norm(String(val));
}

/** Find the offset of the first syntax error with a strict JSON scanner (engines' messages don't always include it). */
export function findErrorPos(text) {
  let i = 0;
  const n = text.length;
  const ws = () => { while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i++; };
  const fail = () => { throw i; };
  const lit = (w) => { if (text.startsWith(w, i)) i += w.length; else fail(); };
  const str = () => {
    i++; // opening quote
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 34) { i++; return; }
      if (c < 32) fail();
      if (c === 92) {
        i++;
        const e = text[i];
        if (e === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) fail(); i += 5; continue; }
        if (!'"\\/bfnrt'.includes(e) || e === undefined) fail();
      }
      i++;
    }
    fail();
  };
  const num = () => {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (!m) fail();
    i += m[0].length;
  };
  const val = (depth) => {
    if (depth > 5000) fail();
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        ws(); if (text[i] !== '"') fail(); str(); ws();
        if (text[i] !== ':') fail(); i++;
        val(depth + 1); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') { i++; return; }
        fail();
      }
    } else if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        val(depth + 1); ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') { i++; return; }
        fail();
      }
    } else if (c === '"') str();
    else if (c === 't') lit('true');
    else if (c === 'f') lit('false');
    else if (c === 'n') lit('null');
    else if (c === '-' || (c >= '0' && c <= '9')) num();
    else fail();
  };
  try {
    val(0); ws();
    return i < n ? i : null;
  } catch (pos) {
    return typeof pos === 'number' ? Math.min(pos, n) : null;
  }
}

/** Locate the error from a JSON.parse exception message. Returns {line, col, pos} or null. */
export function errorLocation(text, err) {
  const scanned = findErrorPos(text);
  if (scanned != null) {
    const before = text.slice(0, scanned);
    return { line: before.split('\n').length, col: scanned - before.lastIndexOf('\n'), pos: scanned };
  }
  const msg = String(err && err.message);
  let m = /line (\d+) column (\d+)/i.exec(msg);
  if (m) {
    const line = +m[1];
    const col = +m[2];
    const lines = text.split('\n');
    let pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    return { line, col, pos: pos + col - 1 };
  }
  m = /position (\d+)/i.exec(msg);
  let pos = m ? +m[1] : null;
  if (pos == null && /Unexpected end/i.test(msg)) pos = text.length;
  if (pos == null) return null;
  const before = text.slice(0, pos);
  const line = before.split('\n').length;
  const col = pos - before.lastIndexOf('\n');
  return { line, col, pos };
}

export function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === 'object' && !(hasRaw && JSON.isRawJSON && JSON.isRawJSON(v))) {
    const o = {};
    for (const k of Object.keys(v).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) o[k] = sortKeys(v[k]);
    return o;
  }
  return v;
}

function isRaw(v) { return hasRaw && JSON.isRawJSON && JSON.isRawJSON(v); }

export function stats(v) {
  const s = { objects: 0, arrays: 0, keys: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, depth: 0 };
  const walk = (x, d) => {
    s.depth = Math.max(s.depth, d);
    if (x === null) s.nulls++;
    else if (isRaw(x)) s.numbers++;
    else if (Array.isArray(x)) { s.arrays++; x.forEach((y) => walk(y, d + 1)); }
    else if (typeof x === 'object') { s.objects++; const ks = Object.keys(x); s.keys += ks.length; ks.forEach((k) => walk(x[k], d + 1)); }
    else if (typeof x === 'string') s.strings++;
    else if (typeof x === 'number') s.numbers++;
    else if (typeof x === 'boolean') s.booleans++;
  };
  walk(v, 0);
  return s;
}

function treeNode(key, v, budget) {
  if (budget.n-- <= 0) return null;
  const label = key == null ? '' : h('span', { style: { color: 'var(--brand)' } }, JSON.stringify(key), ': ');
  if (v !== null && typeof v === 'object' && !isRaw(v)) {
    const arr = Array.isArray(v);
    const entries = arr ? v.map((x, i) => [i, x]) : Object.entries(v);
    const d = h('details', { open: budget.depth < 2 },
      h('summary', {}, label, h('span', { class: 'muted' }, arr ? `[ ${entries.length} item${entries.length === 1 ? '' : 's'} ]` : `{ ${entries.length} key${entries.length === 1 ? '' : 's'} }`)));
    budget.depth++;
    const kids = h('div', { style: { paddingLeft: '18px' } });
    for (const [k, x] of entries) {
      const n = treeNode(arr ? null : k, x, budget);
      if (!n) { kids.append(h('div', { class: 'muted' }, '... (tree truncated)')); break; }
      kids.append(arr ? h('div', {}, h('span', { class: 'muted' }, `${k}: `), n) : n);
    }
    budget.depth--;
    d.append(kids);
    return d;
  }
  const color = typeof v === 'string' ? 'var(--ok)' : v === null ? 'var(--text-3)' : 'var(--warn)';
  return h('div', { style: { display: arrayLike(key) ? 'inline' : 'block' } }, label, h('span', { style: { color } }, JSON.stringify(v)));
}
const arrayLike = (k) => k == null;

export async function mount(root) {
  const input = textarea({ class: 'textarea ut-textarea-tall', placeholder: 'Paste JSON here...', 'aria-label': 'JSON input' });
  const output = textarea({ class: 'textarea ut-textarea-tall', readonly: true, 'aria-label': 'Formatted JSON', placeholder: 'Formatted output appears here' });
  const msg = h('div', {});
  const statsEl = h('div', { class: 'stat-grid' });
  const tree = h('div', { class: 'ut-tree card', hidden: true });
  let indent = '2';
  let sort = false;
  let last = null;

  const indentSel = h('select', { class: 'input', style: { width: 'auto' }, onchange: (e) => { indent = e.target.value; format(); } },
    [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs'], ['0', 'Minified']].map(([v, l]) => h('option', { value: v, selected: v === indent }, l)));

  function format(mode) {
    const text = input.value;
    tree.hidden = true;
    if (!text.trim()) { output.value = ''; msg.replaceChildren(); statsEl.replaceChildren(); last = null; return; }
    let parsed;
    try {
      parsed = parseJSON(text.replace(/^﻿/, ''));
    } catch (e) {
      last = null;
      const loc = errorLocation(text, e);
      const lines = text.split('\n');
      const parts = [h('div', { class: 'ut-err' }, '✗ Invalid JSON: ', String(e.message).replace(/^JSON\.parse: /, ''))];
      if (loc) {
        const lineText = lines[loc.line - 1] ?? '';
        const start = Math.max(0, loc.col - 60);
        parts.push(h('div', { class: 'muted small' }, `Line ${loc.line}, column ${loc.col}`),
          h('pre', { class: 'output-box', style: { margin: 0 } }, lineText.slice(start, start + 120) + '\n' + ' '.repeat(Math.max(0, loc.col - 1 - start)) + '^'));
        // Select the offending character in the input.
        input.setSelectionRange(loc.pos, Math.min(text.length, loc.pos + 1));
      }
      msg.replaceChildren(...parts);
      output.value = '';
      statsEl.replaceChildren();
      return;
    }
    let v = parsed.value;
    if (sort) v = sortKeys(v);
    last = v;
    const ind = mode === 'minify' || indent === '0' ? undefined : indent === 'tab' ? '\t' : +indent;
    output.value = JSON.stringify(v, null, ind);
    const st = stats(v);
    msg.replaceChildren(h('div', {}, h('div', { class: 'ut-ok' }, '✓ Valid JSON'),
      parsed.lossy ? h('div', { class: 'note warn' }, 'Some numbers are too large or precise for JavaScript and were rounded. Use a newer browser to keep them exact.') : null));
    statsEl.replaceChildren(
      stat('Size', formatBytes(new Blob([output.value]).size)), stat('Objects', st.objects), stat('Arrays', st.arrays), stat('Keys', st.keys),
      stat('Strings', st.strings), stat('Numbers', st.numbers), stat('Booleans', st.booleans), stat('Nulls', st.nulls), stat('Max depth', st.depth));
  }

  function showTree() {
    if (last === null && !input.value.trim()) return;
    if (last === null) { format(); if (last === null) return; }
    tree.replaceChildren(h('div', { class: 'field-label', style: { marginBottom: '8px' } }, 'Tree view'), treeNode(null, last, { n: 3000, depth: 0 }));
    tree.hidden = false;
  }

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => format(), 250); });

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      toolbar(
        loadTextFile('.json,application/json,text/*', (t) => { input.value = t; format(); }, 'Open .json'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => format() }, 'Format'),
        h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { indentSel.value = '0'; indent = '0'; format(); } }, 'Minify'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { sort = e.target.checked; format(); } }), 'Sort keys'),
        indentSel,
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: showTree }, 'Tree view'),
        h('span', { class: 'ut-spacer' }),
        copyButton(() => output.value, { label: 'Copy result' }),
        h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => output.value && download(new Blob([output.value], { type: 'application/json' }), 'formatted.json') }, 'Download')),
      msg,
      h('div', { class: 'ut-split' },
        h('div', { class: 'ut-col' }, h('div', { class: 'field-label' }, 'Input'), input),
        h('div', { class: 'ut-col' }, h('div', { class: 'field-label' }, 'Output'), output))),
    statsEl,
    tree));
}
