// Pure line/list logic for the Text tools (no DOM): runs on the main thread, in the text worker and in Node tests.

export const splitLines = (t) => (t === '' ? [] : t.replace(/\r\n?/g, '\n').split('\n'));
const unesc = (s) => String(s ?? '').replace(/\\(n|t|r|\\)/g, (m, c) => ({ n: '\n', t: '\t', r: '\r', '\\': '\\' }[c]));
export const unescapeDelim = unesc;

let _seg;
/** Grapheme clusters (emoji sequences and combining marks stay intact). */
export function graphemes(s) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    _seg ||= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const out = [];
    for (const g of _seg.segment(s)) out.push(g.segment);
    return out;
  }
  return Array.from(s);
}
/** Number of user-perceived characters. Fast path for ASCII. */
export function glen(s) {
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7f]*$/.test(s) ? s.length : graphemes(s).length;
}

/** Unbiased shuffle with a cryptographic RNG. */
export function shuffle(arr) {
  const a = arr;
  const buf = new Uint32Array(Math.min(a.length, 16384) || 1);
  let k = buf.length;
  const next = () => { if (k >= buf.length) { crypto.getRandomValues(buf); k = 0; } return buf[k++]; };
  for (let i = a.length - 1; i > 0; i--) {
    const n = i + 1;
    const limit = Math.floor(4294967296 / n) * n;
    let r;
    do { r = next(); } while (r >= limit);
    const j = r % n;
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

const firstNumber = (s) => {
  const m = /[-+−]?(?:\d[\d,  _]*\d|\d)(?:\.\d+)?(?:e[-+]?\d+)?|[-+−]?\.\d+/i.exec(s);
  if (!m) return NaN;
  return parseFloat(m[0].replace('−', '-').replace(/[,  _]/g, ''));
};

/**
 * Sort / dedupe / shuffle / number lines.
 * opts: { order, ignoreCase, locale, column (1-based, 0 = whole line), delimiter, trim, removeEmpty,
 *         dedupe: 'none'|'first'|'last'|'unique'|'dups', dedupeIgnoreCase, dedupeTrim, count, number, numberStart, numberSep }
 * Returns { text, stats: { input, output, removedEmpty, removedDuplicates } }
 */
export function sortLines(text, o = {}) {
  let lines = splitLines(text);
  const stats = { input: lines.length, removedEmpty: 0, removedDuplicates: 0 };
  if (o.trim) lines = lines.map((l) => l.trim());
  if (o.removeEmpty) { const n = lines.length; lines = lines.filter((l) => l.trim() !== ''); stats.removedEmpty = n - lines.length; }

  let counts = null;
  const keyOf = (l) => { let k = o.dedupeTrim === false ? l : l.trim(); if (o.dedupeIgnoreCase) k = k.normalize('NFC').toLocaleLowerCase(); else k = k.normalize('NFC'); return k; };
  if ((o.dedupe && o.dedupe !== 'none') || o.count) {
    counts = new Map();
    for (const l of lines) { const k = keyOf(l); counts.set(k, (counts.get(k) || 0) + 1); }
  }
  if (o.dedupe && o.dedupe !== 'none') {
    const n = lines.length;
    if (o.dedupe === 'first') { const seen = new Set(); lines = lines.filter((l) => { const k = keyOf(l); if (seen.has(k)) return false; seen.add(k); return true; }); }
    else if (o.dedupe === 'last') { const seen = new Set(); const out = []; for (let i = lines.length - 1; i >= 0; i--) { const k = keyOf(lines[i]); if (!seen.has(k)) { seen.add(k); out.push(lines[i]); } } lines = out.reverse(); }
    else if (o.dedupe === 'unique') lines = lines.filter((l) => counts.get(keyOf(l)) === 1);
    else if (o.dedupe === 'dups') { const seen = new Set(); lines = lines.filter((l) => { const k = keyOf(l); if (counts.get(k) < 2 || seen.has(k)) return false; seen.add(k); return true; }); }
    stats.removedDuplicates = n - lines.length;
  }

  const order = o.order || 'none';
  if (order === 'shuffle') shuffle(lines);
  else if (order === 'reverse') lines.reverse();
  else if (order !== 'none') {
    const delim = o.delimiter ? unesc(o.delimiter) : '';
    const col = Math.max(0, o.column | 0);
    const field = col && delim ? (l) => l.split(delim)[col - 1] ?? '' : col ? (l) => l.trim().split(/\s+/)[col - 1] ?? '' : (l) => l;
    const desc = order.endsWith('-desc') || order === 'za';
    const base = order.replace('-desc', '');
    const coll = new Intl.Collator(o.locale || undefined, { numeric: base === 'natural', sensitivity: o.ignoreCase ? 'accent' : 'variant', caseFirst: o.ignoreCase ? 'false' : 'upper' });
    // Decorate once so the comparator stays cheap on large inputs.
    const dec = lines.map((l, i) => { const f = field(l); return { l, i, f, n: base === 'numeric' ? firstNumber(f) : base === 'length' ? glen(f) : 0 }; });
    let cmp;
    if (base === 'numeric') cmp = (a, b) => { const an = Number.isNaN(a.n), bn = Number.isNaN(b.n); if (an || bn) return an && bn ? 0 : an ? 1 : -1; return desc ? b.n - a.n : a.n - b.n; };
    else if (base === 'length') cmp = (a, b) => (desc ? b.n - a.n : a.n - b.n);
    else cmp = (a, b) => (desc ? coll.compare(b.f, a.f) : coll.compare(a.f, b.f));
    dec.sort((a, b) => cmp(a, b) || a.i - b.i); // stable; ties keep input order
    lines = dec.map((d) => d.l);
  }

  if (o.count && counts) lines = lines.map((l) => `${counts.get(keyOf(l))}\t${l}`);
  if (o.number) {
    let n = Number.isFinite(+o.numberStart) ? +o.numberStart : 1;
    const sep = o.numberSep == null ? '. ' : unesc(o.numberSep);
    lines = lines.map((l) => `${n++}${sep}${l}`);
  }
  stats.output = lines.length;
  return { text: lines.join('\n'), stats };
}

/**
 * Compare two lists (one item per line).
 * opts: { ignoreCase, trim (default true), collapseSpaces, ignoreEmpty (default true), sort }
 */
export function compareLists(aText, bText, o = {}) {
  const norm = (l) => {
    let k = o.trim === false ? l : l.trim();
    if (o.collapseSpaces) k = k.replace(/\s+/g, ' ');
    k = k.normalize('NFC');
    if (o.ignoreCase) k = k.toLocaleLowerCase();
    return k;
  };
  const load = (t) => {
    const m = new Map(); let total = 0;
    for (const l of splitLines(t)) {
      if (o.ignoreEmpty !== false && l.trim() === '') continue;
      total++;
      const k = norm(l);
      if (!m.has(k)) m.set(k, o.trim === false ? l : l.trim());
    }
    return { m, total };
  };
  const A = load(aText), B = load(bText);
  const both = [], onlyA = [], onlyB = [];
  for (const [k, v] of A.m) (B.m.has(k) ? both : onlyA).push(v);
  for (const [k, v] of B.m) if (!A.m.has(k)) onlyB.push(v);
  let union = [...both, ...onlyA, ...onlyB];
  let symdiff = [...onlyA, ...onlyB];
  if (o.sort) {
    const coll = new Intl.Collator(undefined, { numeric: true, sensitivity: 'accent' });
    for (const arr of [both, onlyA, onlyB, union, symdiff]) arr.sort(coll.compare);
  } else {
    // union in order of first appearance: all of A, then new items from B
    union = [...A.m.values(), ...onlyB];
  }
  return { both, onlyA, onlyB, union, symdiff,
    counts: { aLines: A.total, bLines: B.total, aUnique: A.m.size, bUnique: B.m.size, aDuplicates: A.total - A.m.size, bDuplicates: B.total - B.m.size,
      both: both.length, onlyA: onlyA.length, onlyB: onlyB.length, union: union.length, symdiff: symdiff.length } };
}

/* ------------------------------ Line tools ------------------------------ */

const csvSplit = (line, d) => {
  if (!line.includes('"')) return line.split(d);
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && cur === '') q = true;
    else if (line.startsWith(d, i)) { out.push(cur); cur = ''; i += d.length - 1; }
    else cur += c;
  }
  out.push(cur);
  return out;
};

/** Word-wrap one paragraph to `width` grapheme columns. Long words are kept whole unless `breakLong`. */
export function wrapParagraph(p, width, breakLong = false) {
  const words = p.split(/[ \t]+/).filter((w) => w !== '');
  const out = []; let cur = ''; let curLen = 0;
  const push = () => { if (cur !== '') out.push(cur); cur = ''; curLen = 0; };
  for (let w of words) {
    let wl = glen(w);
    if (breakLong && wl > width) {
      const g = graphemes(w);
      if (curLen) push();
      while (g.length > width) out.push(g.splice(0, width).join(''));
      w = g.join(''); wl = g.length;
      if (!wl) continue;
    }
    if (curLen && curLen + 1 + wl > width) push();
    cur = curLen ? `${cur} ${w}` : w; curLen += (curLen ? 1 : 0) + wl;
  }
  push();
  return out;
}

export const LINE_OPS = {
  affix: { name: 'Add prefix / suffix', defaults: { prefix: '', suffix: '', skipEmpty: true },
    run: (t, p) => splitLines(t).map((l) => (p.skipEmpty && l.trim() === '' ? l : unesc(p.prefix) + l + unesc(p.suffix))).join('\n') },
  quote: { name: 'Wrap each line in quotes', defaults: { quote: '"', escape: true, comma: false, skipEmpty: true },
    run: (t, p) => {
      const [open, close] = { '"': ['"', '"'], "'": ["'", "'"], '`': ['`', '`'], '()': ['(', ')'], '[]': ['[', ']'], '{}': ['{', '}'], '<>': ['<', '>'], '“”': ['“', '”'] }[p.quote] || [p.quote, p.quote];
      const ls = splitLines(t).filter((l) => !(p.skipEmpty && l.trim() === ''));
      return ls.map((l, i) => {
        const body = p.escape && open === close && open.length === 1 ? l.replace(/\\/g, '\\\\').split(open).join(`\\${open}`) : l;
        return open + body + close + (p.comma && i < ls.length - 1 ? ',' : '');
      }).join('\n');
    } },
  join: { name: 'Join lines into one', defaults: { delimiter: ', ', skipEmpty: true, trim: true },
    run: (t, p) => splitLines(t).map((l) => (p.trim ? l.trim() : l)).filter((l) => !(p.skipEmpty && l === '')).join(unesc(p.delimiter)) },
  split: { name: 'Split text into lines', defaults: { delimiter: ',', trim: true, skipEmpty: true, regex: false },
    run: (t, p) => {
      if (!p.delimiter) return t;
      const parts = p.regex ? t.split(new RegExp(p.delimiter, 'u')) : t.split(unesc(p.delimiter));
      return parts.map((s) => (p.trim ? s.trim() : s)).filter((s) => !(p.skipEmpty && s === '')).join('\n');
    } },
  columns: { name: 'Extract / reorder columns', defaults: { delimiter: ',', columns: '1', outDelimiter: '', quoted: true },
    run: (t, p) => {
      const d = unesc(p.delimiter);
      const ws = d === '' || d === ' +';
      const spec = String(p.columns).split(/[\s,;]+/).filter(Boolean).flatMap((s) => {
        const m = /^(-?\d+)(?:-(-?\d+)?|:(-?\d+)?)?$/.exec(s);
        if (!m) throw new Error(`"${s}" is not a column number. Use e.g. 1,3 or 2-4 or -1 for the last column.`);
        if (s.includes('-', 1) || s.includes(':')) return [{ from: +m[1], to: m[2] != null ? +m[2] : m[3] != null ? +m[3] : Infinity }];
        return [{ from: +m[1], to: +m[1] }];
      });
      if (!spec.length) throw new Error('Enter at least one column number.');
      const outD = p.outDelimiter === '' ? (ws ? ' ' : d) : unesc(p.outDelimiter);
      return splitLines(t).map((l) => {
        if (l === '') return l;
        const cells = ws ? l.trim().split(/\s+/) : p.quoted ? csvSplit(l, d) : l.split(d);
        const pick = [];
        for (const { from, to } of spec) {
          const a = from < 0 ? cells.length + from + 1 : from;
          const b = to === Infinity ? cells.length : to < 0 ? cells.length + to + 1 : to;
          if (a <= b) for (let i = a; i <= b; i++) pick.push(cells[i - 1] ?? ''); else for (let i = a; i >= b; i--) pick.push(cells[i - 1] ?? '');
        }
        return pick.join(outD);
      }).join('\n');
    } },
  wrap: { name: 'Hard-wrap at a width', defaults: { width: 80, breakLong: false },
    run: (t, p) => {
      const w = Math.max(1, p.width | 0);
      return splitLines(t).map((l) => { if (l.trim() === '') return ''; const ind = /^[ \t]*/.exec(l)[0]; return wrapParagraph(l, Math.max(1, w - ind.length), p.breakLong).map((x) => ind + x).join('\n'); }).join('\n');
    } },
  unwrap: { name: 'Unwrap (join wrapped lines, keep paragraphs)', defaults: { fixHyphens: true },
    run: (t, p) => t.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((para) => {
      let s = para.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
      if (p.fixHyphens) s = s.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2');
      return s.replace(/\n/g, ' ');
    }).join('\n\n') },
  indent: { name: 'Indent', defaults: { size: 2, useTabs: false, skipEmpty: true },
    run: (t, p) => { const ind = p.useTabs ? '\t'.repeat(Math.max(1, p.size | 0)) : ' '.repeat(Math.max(0, p.size | 0)); return splitLines(t).map((l) => (p.skipEmpty && l.trim() === '' ? l : ind + l)).join('\n'); } },
  dedent: { name: 'Remove indentation', defaults: { mode: 'common', size: 2 },
    run: (t, p) => {
      const ls = splitLines(t);
      if (p.mode === 'all') return ls.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
      if (p.mode === 'size') { const n = Math.max(1, p.size | 0); return ls.map((l) => l.replace(new RegExp(`^(?:\\t| {1,${n}})`), '')).join('\n'); }
      let min = Infinity;
      for (const l of ls) if (l.trim() !== '') min = Math.min(min, /^[ \t]*/.exec(l)[0].length);
      if (!Number.isFinite(min) || !min) return ls.join('\n');
      return ls.map((l) => (l.trim() === '' ? l.trimEnd() : l.slice(min))).join('\n');
    } },
  tabs2spaces: { name: 'Tabs → spaces', defaults: { size: 4, align: true },
    run: (t, p) => {
      const n = Math.max(1, p.size | 0);
      if (!p.align) return t.replace(/\t/g, ' '.repeat(n));
      return splitLines(t).map((l) => { if (!l.includes('\t')) return l; let out = ''; let col = 0; for (const g of graphemes(l)) { if (g === '\t') { const k = n - (col % n); out += ' '.repeat(k); col += k; } else { out += g; col++; } } return out; }).join('\n');
    } },
  spaces2tabs: { name: 'Leading spaces → tabs', defaults: { size: 4 },
    run: (t, p) => { const n = Math.max(1, p.size | 0); return splitLines(t).map((l) => l.replace(/^[ \t]+/, (s) => { let w = 0; for (const c of s) w = c === '\t' ? w + n - (w % n) : w + 1; return '\t'.repeat(Math.floor(w / n)) + ' '.repeat(w % n); })).join('\n'); } },
  align: { name: 'Align columns', defaults: { delimiter: ',', outDelimiter: ' | ', alignRight: false, trim: true },
    run: (t, p) => {
      const d = unesc(p.delimiter);
      const rows = splitLines(t).map((l) => (l === '' ? null : (d ? csvSplit(l, d) : l.trim().split(/\s+/)).map((c) => (p.trim ? c.trim() : c))));
      const widths = [];
      for (const r of rows) if (r) r.forEach((c, i) => { widths[i] = Math.max(widths[i] || 0, glen(c)); });
      const numeric = widths.map((_, i) => { let n = 0, tot = 0; for (const r of rows) if (r && r[i] != null && r[i] !== '') { tot++; if (/^[-+]?[\d.,]+%?$/.test(r[i])) n++; } return tot > 1 && n >= tot - 1; });
      const outD = unesc(p.outDelimiter);
      return rows.map((r) => (r ? r.map((c, i) => { const pad = ' '.repeat(widths[i] - glen(c)); return p.alignRight || numeric[i] ? pad + c : c + pad; }).join(outD).trimEnd() : '')).join('\n');
    } },
  json: { name: 'Lines → JSON array', defaults: { skipEmpty: true, trim: true, numbers: false, pretty: true },
    run: (t, p) => {
      const arr = splitLines(t).map((l) => (p.trim ? l.trim() : l)).filter((l) => !(p.skipEmpty && l === '')).map((l) => (p.numbers && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(l) ? Number(l) : l));
      return JSON.stringify(arr, null, p.pretty ? 2 : 0);
    } },
  fromJson: { name: 'JSON array → lines', defaults: {},
    run: (t) => { let v; try { v = JSON.parse(t); } catch (e) { throw new Error(`Not valid JSON: ${e.message}`); } if (!Array.isArray(v)) throw new Error('The JSON must be an array, e.g. ["a", "b"].'); return v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n'); } },
  sqlIn: { name: 'Lines → SQL IN (...) list', defaults: { numbers: true, perLine: 0, upper: false, dedupe: true },
    run: (t, p) => {
      let items = splitLines(t).map((l) => l.trim()).filter(Boolean);
      if (p.dedupe) items = [...new Set(items)];
      const lit = items.map((l) => (p.numbers && /^-?\d+(?:\.\d+)?$/.test(l) ? l : `'${l.replace(/'/g, "''")}'`));
      const n = p.perLine | 0;
      if (n > 0) { const rows = []; for (let i = 0; i < lit.length; i += n) rows.push(`  ${lit.slice(i, i + n).join(', ')}`); return `IN (\n${rows.join(',\n')}\n)`; }
      return `IN (${lit.join(', ')})`;
    } },
};

export function runLineOp(text, id, params = {}) {
  const op = LINE_OPS[id];
  if (!op) throw new Error(`Unknown operation ${id}`);
  return op.run(text, { ...op.defaults, ...params });
}

/* ------------------------------ Repeat / reverse ------------------------------ */

export const MAX_REPEAT_CHARS = 5_000_000;
export function repeatText(text, times, sep = '') {
  const n = Math.floor(+times);
  if (!Number.isFinite(n) || n < 1) throw new Error('Enter how many times to repeat (1 or more).');
  const s = unesc(sep);
  const size = text.length * n + s.length * (n - 1);
  if (size > MAX_REPEAT_CHARS) throw new Error(`That would be ${size.toLocaleString()} characters. The limit is ${MAX_REPEAT_CHARS.toLocaleString()}; use fewer repeats.`);
  return Array(n).fill(text).join(s);
}

const FLIP = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: 'ꓭ', C: 'Ɔ', D: 'ꓷ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ꓘ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ꓤ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  0: '0', 1: 'Ɩ', 2: 'ᄅ', 3: 'Ɛ', 4: 'ㄣ', 5: 'ϛ', 6: '9', 7: 'ㄥ', 8: '8', 9: '6',
  '.': '˙', ',': "'", "'": ',', '"': '„', '!': '¡', '?': '¿', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '&': '⅋', _: '‾', ';': '؛', '‿': '⁀', '⁅': '⁆',
};
const UNFLIP = {};
for (const [k, v] of Object.entries(FLIP)) if (!(v in UNFLIP) && !(v in FLIP && FLIP[v] !== k)) UNFLIP[v] = k;
const MIRROR = { b: 'd', d: 'b', p: 'q', q: 'p', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '/': '\\', '\\': '/', E: 'Ǝ', R: 'Я', N: 'И', S: 'Ƨ', s: 'ƨ', '?': '⸮', J: 'L', L: '⅃', 3: 'Ɛ', B: 'ᙠ', C: 'Ɔ', c: 'ɔ', D: 'ᗡ', F: 'ꟻ', G: 'Ꭾ', K: 'ꓘ', P: 'ꟼ', Q: 'Ọ', e: 'ɘ', a: 'ɒ', f: 'ʇ', g: 'ǫ', h: 'ʜ', j: 'ꞁ', k: 'ʞ', r: 'ɿ', t: 'ƚ', y: 'ʏ', z: 'z' };

export const REVERSE_MODES = {
  chars: { name: 'Reverse all characters', run: (t) => graphemes(t).reverse().join('') },
  charsPerLine: { name: 'Reverse characters in each line', run: (t) => splitLines(t).map((l) => graphemes(l).reverse().join('')).join('\n') },
  words: { name: 'Reverse word order (per line)', run: (t) => splitLines(t).map((l) => l.split(/(\s+)/).reverse().join('')).join('\n') },
  letters: { name: 'Reverse letters inside each word', run: (t) => t.replace(/\S+/g, (w) => graphemes(w).reverse().join('')) },
  lines: { name: 'Reverse line order', run: (t) => splitLines(t).reverse().join('\n') },
  flip: { name: 'Upside down (ʇxǝʇ)', run: (t) => splitLines(t).map((l) => graphemes(l.normalize('NFC')).reverse().map((g) => FLIP[g] ?? UNFLIP[g] ?? g).join('')).reverse().join('\n') },
  mirror: { name: 'Mirror (ɿoɿɿim)', run: (t) => splitLines(t).map((l) => graphemes(l).reverse().map((g) => MIRROR[g] ?? g).join('')).join('\n') },
};
