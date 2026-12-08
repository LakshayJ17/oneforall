// String escaping / unescaping for many languages. Pure functions; every pair round-trips (see tests).
import { tokenize } from './_dev2-curl.js';

const hex = (n, w) => n.toString(16).padStart(w, '0');
const CTRL = /[\u0000-\u001f\u007f]/;

/** Generic backslash-escape decoder shared by JS / Java / C# / Python / unicode modes. */
function decodeBackslashes(s, { octal = false, x = true, bigU = false, braceU = true, jsZero = false, simple = {} } = {}) {
  const map = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0', '\\': '\\', "'": "'", '"': '"', ...simple };
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c !== '\\' || i === s.length - 1) { out += c; continue; }
    const e = s[i + 1];
    let m;
    if (e === 'u' && braceU && (m = /^\{([0-9a-fA-F]{1,6})\}/.exec(s.slice(i + 2)))) { out += String.fromCodePoint(parseInt(m[1], 16)); i += 1 + m[0].length; continue; }
    if (e === 'u' && (m = /^[0-9a-fA-F]{4}/.exec(s.slice(i + 2)))) { out += String.fromCharCode(parseInt(m[0], 16)); i += 5; continue; }
    if (e === 'U' && bigU && (m = /^[0-9a-fA-F]{8}/.exec(s.slice(i + 2)))) { const cp = parseInt(m[0], 16); if (cp <= 0x10ffff) { out += String.fromCodePoint(cp); i += 9; continue; } }
    if (e === 'x' && x && (m = /^[0-9a-fA-F]{2}/.exec(s.slice(i + 2)))) { out += String.fromCharCode(parseInt(m[0], 16)); i += 3; continue; }
    if (octal && /[0-7]/.test(e)) { m = /^[0-7]{1,3}/.exec(s.slice(i + 1)); out += String.fromCharCode(parseInt(m[0], 8)); i += m[0].length; continue; }
    if (jsZero && e === '0' && /[0-9]/.test(s[i + 2] || '')) { out += '\\'; continue; }
    if (e in map) { out += map[e]; i++; continue; }
    if (e === '\n') { i++; continue; } // line continuation
    out += e; i++; // unknown escape: keep the character
  }
  return out;
}

const uEsc = (ch) => { const cp = ch.codePointAt(0); return cp > 0xffff ? `\\u${hex(ch.charCodeAt(0), 4)}\\u${hex(ch.charCodeAt(1), 4)}` : `\\u${hex(cp, 4)}`; };
const nonAscii = (s, fn) => s.replace(/[^\u0000-\u007f]/gu, fn);

function unwrap(s, quotes, o) {
  if (!o || !o.wrap) return s;
  const t = s.trim();
  for (const q of quotes) if (t.length >= 2 * q.length && t.startsWith(q) && t.endsWith(q)) return t.slice(q.length, t.length - q.length);
  return s;
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', divide: '÷', laquo: '«', raquo: '»', bull: '•', middot: '·', sect: '§', para: '¶' };
function decodeEntities(s, htmlMode) {
  if (htmlMode && typeof document !== 'undefined') { const ta = document.createElement('textarea'); ta.innerHTML = s.replace(/</g, '&lt;'); return ta.value; }
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);/g, (m, e) => {
    if (e[0] === '#') { const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(cp); } catch { return m; } }
    return e in NAMED && (htmlMode || ['amp', 'lt', 'gt', 'quot', 'apos'].includes(e)) ? NAMED[e] : m;
  });
}

export const MODES = [
  { id: 'json', name: 'JSON', hint: 'Content of a JSON string (without the surrounding quotes).',
    escape: (s, o) => { let r = JSON.stringify(s).slice(1, -1); if (o.ascii) r = nonAscii(r, uEsc); return o.wrap ? `"${r}"` : r; },
    unescape: (s, o) => { const body = unwrap(s, ['"'], o); try { return JSON.parse(`"${body}"`); } catch { return JSON.parse(`"${body.replace(/[\u0000-\u001f]/g, (c) => `\\u${hex(c.charCodeAt(0), 4)}`).replace(/(^|[^\\])((?:\\\\)*)"/g, '$1$2\\"')}"`); } } },
  { id: 'js', name: 'JavaScript', hint: 'Safe inside single quotes, double quotes and template literals.',
    escape: (s, o) => {
      let r = s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
        .replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\u0008/g, '\\b').replace(/\f/g, '\\f').replace(/\v/g, '\\v')
        .replace(/\0(?![0-9])/g, '\\0').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, (c) => `\\u${hex(c.charCodeAt(0), 4)}`).replace(/<\/(script)/gi, '<\\/$1');
      if (o.ascii) r = nonAscii(r, (ch) => (ch.codePointAt(0) > 0xffff ? `\\u{${ch.codePointAt(0).toString(16)}}` : uEsc(ch)));
      return o.wrap ? `'${r}'` : r;
    },
    unescape: (s, o) => decodeBackslashes(unwrap(s, ["'", '"', '`'], o), { jsZero: true, simple: { '`': '`', $: '$', '/': '/' } }) },
  { id: 'html', name: 'HTML', hint: 'Escapes & < > " \' so text is safe in HTML content and attributes.',
    escape: (s, o) => { let r = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); if (o.ascii) r = nonAscii(r, (ch) => `&#${ch.codePointAt(0)};`); return r; },
    unescape: (s) => decodeEntities(s, true) },
  { id: 'xml', name: 'XML', hint: 'The five predefined XML entities; control characters become numeric references.',
    escape: (s, o) => { let r = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;').replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, (c) => `&#x${hex(c.charCodeAt(0), 1).toUpperCase()};`); if (o.ascii) r = nonAscii(r, (ch) => `&#x${ch.codePointAt(0).toString(16).toUpperCase()};`); return r; },
    unescape: (s) => decodeEntities(s, false) },
  { id: 'url', name: 'URL (percent-encoding)', hint: 'encodeURIComponent: for a query value or path segment.',
    escape: (s) => encodeURIComponent(s.toWellFormed ? s.toWellFormed() : s).replace(/[!'()*]/g, (c) => `%${hex(c.charCodeAt(0), 2).toUpperCase()}`),
    unescape: (s) => { try { return decodeURIComponent(s); } catch { return s.replace(/(%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } }); } } },
  { id: 'sql', name: 'SQL (standard)', hint: "Doubles single quotes (' → ''). Works for PostgreSQL, SQLite, SQL Server, Oracle. Prefer bound parameters in real code.",
    escape: (s, o) => { const r = s.replace(/'/g, "''"); return o.wrap ? `'${r}'` : r; },
    unescape: (s, o) => unwrap(s, ["'"], o).replace(/''/g, "'") },
  { id: 'mysql', name: 'SQL (MySQL)', hint: 'MySQL backslash escapes (like mysql_real_escape_string). Prefer bound parameters in real code.',
    escape: (s, o) => { const r = s.replace(/[\0\b\t\n\r\u001a"'\\]/g, (c) => ({ '\0': '\\0', '\b': '\\b', '\t': '\\t', '\n': '\\n', '\r': '\\r', '\u001a': '\\Z', '"': '\\"', "'": "\\'", '\\': '\\\\' }[c])); return o.wrap ? `'${r}'` : r; },
    unescape: (s, o) => unwrap(s, ["'", '"'], o).replace(/\\([\s\S])|''/g, (m, c) => (m === "''" ? "'" : ({ 0: '\0', b: '\b', t: '\t', n: '\n', r: '\r', Z: '\u001a' }[c] ?? c))) },
  { id: 'csv', name: 'CSV field', hint: 'Quotes the field when it contains a comma, quote or line break; quotes are doubled.',
    escape: (s, o) => (o.wrap || /[",\r\n;\t]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s),
    unescape: (s) => { const t = s; return t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t.slice(1, -1).replace(/""/g, '"') : t; } },
  { id: 'regex', name: 'Regular expression', hint: 'Escapes characters that have a special meaning in a regex, so the text matches literally.',
    escape: (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/-/g, '\\x2d').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u0000-\u001f\u007f]/g, (c) => `\\x${hex(c.charCodeAt(0), 2)}`),
    unescape: (s) => s.replace(/\\x([0-9a-fA-F]{2})|\\u([0-9a-fA-F]{4})|\\([\s\S])/g, (m, x, u, c) => (x || u ? String.fromCharCode(parseInt(x || u, 16)) : ({ n: '\n', r: '\r', t: '\t', f: '\f', v: '\v', 0: '\0' }[c] ?? c))) },
  { id: 'bash', name: 'Shell (bash / sh)', hint: "Single-quoted for POSIX shells; text with control characters uses bash $'...' quoting.",
    escape: (s) => {
      if (s === '') return "''";
      if (/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s)) return `$'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/[\u0001-\u001f\u007f]/g, (c) => `\\x${hex(c.charCodeAt(0), 2)}`).replace(/\0/g, '')}'`;
      return `'${s.replace(/'/g, "'\\''")}'`;
    },
    unescape: (s) => { const t = tokenize(`x ${s}`); return t.slice(1).join(' '); } },
  { id: 'powershell', name: 'PowerShell', hint: "Single-quoted PowerShell string; single quotes are doubled.",
    escape: (s) => `'${s.replace(/['\u2018\u2019]/g, '$&$&')}'`,
    unescape: (s) => { const t = s.trim(); if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) return t.slice(1, -1).replace(/(['\u2018\u2019])\1/g, '$1'); if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) return t.slice(1, -1).replace(/`([\s\S])/g, (m, c) => ({ n: '\n', r: '\r', t: '\t', 0: '\0', a: '\u0007', b: '\b', f: '\f', v: '\v', e: '\u001b' }[c] ?? c)).replace(/""/g, '"'); return s; } },
  { id: 'python', name: 'Python', hint: 'A Python string literal body (like repr).',
    escape: (s, o) => {
      let r = s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')
        .replace(/[\u0000-\u001f\u007f]/g, (c) => `\\x${hex(c.charCodeAt(0), 2)}`).replace(/[\ud800-\udfff]/g, (c, i, str) => { const cp = str.codePointAt(i); return (c >= '\ud800' && c <= '\udbff' && cp > 0xffff) || (c >= '\udc00' && i > 0 && str.codePointAt(i - 1) > 0xffff) ? c : `\\u${hex(c.charCodeAt(0), 4)}`; });
      if (o.ascii) r = nonAscii(r, (ch) => { const cp = ch.codePointAt(0); return cp > 0xffff ? `\\U${hex(cp, 8)}` : cp > 0xff ? `\\u${hex(cp, 4)}` : `\\x${hex(cp, 2)}`; });
      return o.wrap ? `'${r}'` : r;
    },
    unescape: (s, o) => decodeBackslashes(unwrap(s, ['"""', "'''", "'", '"'], o), { octal: true, bigU: true, braceU: false, simple: { a: '\u0007' } }) },
  { id: 'java', name: 'Java / Kotlin', hint: 'A Java string literal body.',
    escape: (s, o) => {
      let r = s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\u0008/g, '\\b').replace(/\f/g, '\\f')
        .replace(/[\u0000-\u001f\u007f]/g, (c) => `\\u${hex(c.charCodeAt(0), 4)}`);
      if (o.ascii) r = nonAscii(r, uEsc);
      return o.wrap ? `"${r}"` : r;
    },
    unescape: (s, o) => decodeBackslashes(unwrap(s, ['"'], o).replace(/\\u+([0-9a-fA-F]{4})/g, '\\u$1'), { octal: true, x: false, braceU: false, simple: { s: ' ', $: '$' } }) },
  { id: 'csharp', name: 'C#', hint: 'A regular C# string literal body ("...").',
    escape: (s, o) => {
      let r = s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\0/g, '\\0').replace(/\u0007/g, '\\a').replace(/\u0008/g, '\\b').replace(/\f/g, '\\f').replace(/\v/g, '\\v')
        .replace(/[\u0001-\u001f\u007f\u0085\u2028\u2029]/g, (c) => `\\u${hex(c.charCodeAt(0), 4)}`);
      if (o.ascii) r = nonAscii(r, uEsc);
      return o.wrap ? `"${r}"` : r;
    },
    unescape: (s, o) => { const t = s.trim(); if (o && o.wrap && /^@"[\s\S]*"$/.test(t)) return t.slice(2, -1).replace(/""/g, '"'); return decodeBackslashes(unwrap(s, ['"'], o).replace(/\\x([0-9a-fA-F]{1,4})/g, (m, h) => `\\u${h.padStart(4, '0')}`), { bigU: true, braceU: false, x: false, simple: { a: '\u0007' } }); } },
  { id: 'unicode', name: 'Unicode escapes (\\uXXXX)', hint: 'Turns every non-ASCII character into a \\uXXXX escape (as used by JSON, Java, JavaScript and .properties files).',
    escape: (s, o) => (o.all ? [...s].map(uEsc).join('') : nonAscii(s, uEsc).replace(/[\u0000-\u001f\u007f]/g, (c) => `\\u${hex(c.charCodeAt(0), 4)}`)),
    unescape: (s) => s.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\U([0-9a-fA-F]{8})|\\x([0-9a-fA-F]{2})|U\+([0-9a-fA-F]{4,6})/g, (m, a, b, c, d, e) => { try { return String.fromCodePoint(parseInt(a || b || c || d || e, 16)); } catch { return m; } }) },
];

export const modeById = Object.fromEntries(MODES.map((m) => [m.id, m]));
void CTRL;
