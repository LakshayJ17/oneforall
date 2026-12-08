// Markdown editor helpers: sanitizing renderer with source-line anchors, code highlighting, text-editing commands.
import DOMPurify from 'dompurify';

// Private DOMPurify instance so our hooks don't leak into other tools.
const purify = DOMPurify(window);
purify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'input' && (node.getAttribute('type') || '').toLowerCase() !== 'checkbox') node.remove();
});
purify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName === 'class') data.keepAttr = /^language-[\w#+.-]+$/.test(data.attrValue);
});
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.getAttribute('href')) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
  if (node.tagName === 'INPUT') { node.setAttribute('disabled', ''); }
});

export function sanitizeMd(html) {
  return purify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option', 'iframe', 'frame', 'object', 'embed', 'link', 'meta', 'base', 'script', 'template', 'svg', 'math'],
    FORBID_ATTR: ['style', 'id', 'name', 'srcset', 'autofocus', 'formaction'],
    ALLOW_DATA_ATTR: true,
  });
}

/**
 * Render Markdown for the live preview: one wrapper per top-level block carrying its source line,
 * so the editor and preview can scroll together.
 */
export function renderWithLines(marked, src) {
  const tokens = marked.lexer(src);
  let line = 0;
  let out = '';
  for (const t of tokens) {
    const start = line;
    line += (t.raw.match(/\n/g) || []).length;
    if (t.type === 'space') continue;
    const one = [t];
    one.links = tokens.links;
    out += `<div class="md-b" data-line="${start}">${marked.parser(one)}</div>`;
  }
  return out;
}

/* ---------------- tiny code highlighter ---------------- */

const KW = new Set(('abstract and as async await break case catch class const continue def default defer del delete do elif else elseif end enum except export extends false final finally fn for foreach from func function go goto if impl import in instanceof interface is lambda let loop match mod module mut namespace new nil none not null of or package pass private protected pub public raise readonly ref return select self static struct super switch template then this throw throws true try type typeof undefined unless until use using val var void when where while with yield ' +
  'SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP JOIN LEFT RIGHT INNER OUTER ON AS AND OR NOT NULL ORDER BY GROUP HAVING LIMIT PRIMARY KEY').split(' '));
const HASH_LANGS = /^(py|python|sh|bash|shell|zsh|console|rb|ruby|ya?ml|toml|r|perl|pl|ps1|powershell|dockerfile|makefile|conf|ini|nginx|coffee|elixir|ex|nim|julia|jl|tcl)$/i;
const SQL_LANGS = /^(sql|mysql|pgsql|postgres|sqlite|plsql)$/i;
const NO_HL = /^(text|txt|plain|plaintext|md|markdown|csv|log|diff)$/i;

export function highlightCode(root) {
  for (const code of root.querySelectorAll('pre > code[class*="language-"]')) {
    const lang = (/language-([\w#+.-]+)/.exec(code.className) || [])[1] || '';
    if (!lang || NO_HL.test(lang)) continue;
    const text = code.textContent;
    if (text.length > 60000) continue;
    const comment = HASH_LANGS.test(lang) ? String.raw`#[^\n]*` : SQL_LANGS.test(lang) ? String.raw`--[^\n]*|\/\*[\s\S]*?\*\/` : /^(html|xml|svg|vue)$/i.test(lang) ? String.raw`<!--[\s\S]*?-->` : String.raw`\/\/[^\n]*|\/\*[\s\S]*?\*\/`;
    const re = new RegExp(String.raw`(${comment})|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60(?:\\.|[^\x60\\])*\x60)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_][\w]*)\b`, 'g');
    const frag = document.createDocumentFragment();
    let last = 0;
    const push = (s, cls) => {
      if (!s) return;
      if (!cls) { frag.append(s); return; }
      const sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = s;
      frag.append(sp);
    };
    const sql = SQL_LANGS.test(lang);
    for (let m; (m = re.exec(text));) {
      if (m[4] && !(KW.has(m[4]) || (sql && KW.has(m[4].toUpperCase())))) continue;
      push(text.slice(last, m.index));
      push(m[0], m[1] ? 'hl-c' : m[2] ? 'hl-s' : m[3] ? 'hl-n' : 'hl-k');
      last = m.index + m[0].length;
    }
    push(text.slice(last));
    code.replaceChildren(frag);
  }
}

/* ---------------- textarea editing commands ---------------- */

/** Replace [s, e) with text through the browser's editing pipeline so native undo works. */
export function insertText(ta, text, s = ta.selectionStart, e = ta.selectionEnd, selectFrom, selectTo) {
  ta.focus();
  ta.setSelectionRange(s, e);
  let ok = false;
  try { ok = document.execCommand('insertText', false, text); } catch { ok = false; }
  if (!ok || ta.value.slice(s, s + text.length) !== text) {
    ta.setRangeText(text, s, e, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (selectFrom != null) ta.setSelectionRange(selectFrom, selectTo ?? selectFrom);
}

export function wrapInline(ta, before, after = before, placeholder = 'text') {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  if (v.slice(s - before.length, s) === before && v.slice(e, e + after.length) === after && (s !== e || before !== after)) {
    insertText(ta, v.slice(s, e), s - before.length, e + after.length, s - before.length, e - before.length);
    return;
  }
  const sel = v.slice(s, e);
  if (sel.length > before.length + after.length && sel.startsWith(before) && sel.endsWith(after)) {
    const inner = sel.slice(before.length, sel.length - after.length);
    insertText(ta, inner, s, e, s, s + inner.length);
    return;
  }
  // Keep surrounding spaces outside the markers so the Markdown still parses.
  const lead = sel.match(/^\s*/)[0], trail = sel.length > lead.length ? sel.match(/\s*$/)[0] : '';
  const core = sel.slice(lead.length, sel.length - trail.length) || placeholder;
  const text = `${lead}${before}${core}${after}${trail}`;
  const from = s + lead.length + before.length;
  insertText(ta, text, s, e, from, from + core.length);
}

function lineRange(ta) {
  const v = ta.value;
  const s = ta.selectionStart;
  let e = ta.selectionEnd;
  if (e > s && v[e - 1] === '\n') e--;
  const ls = v.lastIndexOf('\n', s - 1) + 1;
  let le = v.indexOf('\n', e);
  if (le < 0) le = v.length;
  return [ls, le];
}

const MARKER = /^(\s*)(> ?|[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;

export function toggleLines(ta, kind) {
  const [ls, le] = lineRange(ta);
  const lines = ta.value.slice(ls, le).split('\n');
  const test = {
    quote: (l) => /^\s*> ?/.test(l),
    ul: (l) => /^\s*[-*+] (?!\[[ xX]\] )/.test(l),
    ol: (l) => /^\s*\d+[.)] /.test(l),
    task: (l) => /^\s*[-*+] \[[ xX]\] /.test(l),
  }[kind];
  const content = lines.filter((l) => l.trim());
  const allHave = content.length > 0 && content.every(test);
  let n = 0;
  const out = lines.map((l) => {
    if (!l.trim() && lines.length > 1) return l;
    const m = MARKER.exec(l);
    const indent = m[1];
    const rest = l.slice(m[0].length);
    if (allHave) return indent + rest;
    n++;
    const mark = kind === 'quote' ? '> ' : kind === 'ul' ? '- ' : kind === 'ol' ? `${n}. ` : '- [ ] ';
    return indent + mark + rest;
  });
  const text = out.join('\n');
  insertText(ta, text, ls, le, ls === le ? ls + text.length : ls, ls + text.length);
}

export function cycleHeading(ta) {
  const [ls, le] = lineRange(ta);
  const v = ta.value;
  const end = v.indexOf('\n', ls) < 0 ? v.length : Math.min(le, v.indexOf('\n', ls));
  const line = v.slice(ls, end);
  const m = /^(#{1,6})\s+/.exec(line);
  const level = m ? m[1].length : 0;
  const rest = m ? line.slice(m[0].length) : line;
  const next = level >= 3 ? 0 : level + 1;
  const text = (next ? `${'#'.repeat(next)} ` : '') + (rest || (next ? 'Heading' : ''));
  const from = ls + (next ? next + 1 : 0);
  insertText(ta, text, ls, end, from, ls + text.length);
}

export function insertBlock(ta, block, selectInside, { replace = false } = {}) {
  const v = ta.value;
  let s = ta.selectionStart, e = ta.selectionEnd;
  if (!replace) {
    // Insert after the block (paragraph, list, table) holding the cursor instead of overwriting or splitting it.
    const from = e > s && v[e - 1] === '\n' ? e - 1 : e;
    const lineStart = v.lastIndexOf('\n', from - 1) + 1;
    const lineEnd = v.indexOf('\n', from) < 0 ? v.length : v.indexOf('\n', from);
    if (!v.slice(lineStart, lineEnd).trim()) s = e = from;
    else { const m = /\n[ \t]*\n/.exec(v.slice(from)); s = e = m ? from + m.index : v.length; }
  }
  const before = v.slice(0, s);
  const pre = !before.length || /\n\n$/.test(before) ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const after = v.slice(e);
  const post = !after.length || /^\n\n/.test(after) ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const text = pre + block + post;
  const start = s + pre.length;
  const [a, b] = selectInside ? selectInside(start) : [start + block.length, start + block.length];
  insertText(ta, text, s, e, a, b);
}

export function codeBlock(ta) {
  const v = ta.value;
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = v.slice(s, e);
  if (sel && !sel.includes('\n')) { wrapInline(ta, '`', '`', 'code'); return; }
  const body = sel.replace(/\n$/, '') || 'code';
  insertBlock(ta, `\`\`\`\n${body}\n\`\`\``, (start) => [start + 4, start + 4 + body.length], { replace: true });
}

export function link(ta, image = false) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  const sel = v.slice(s, e).trim();
  const isUrl = /^(https?:\/\/|www\.)\S+$/i.test(sel);
  const label = isUrl ? (image ? 'image' : 'link text') : sel || (image ? 'image' : 'link text');
  const url = isUrl ? sel : 'https://';
  const text = `${image ? '!' : ''}[${label}](${url})`;
  const labelStart = s + (image ? 2 : 1);
  if (isUrl || !sel) insertText(ta, text, s, e, labelStart, labelStart + label.length);
  else { const us = s + text.length - 1 - url.length; insertText(ta, text, s, e, us, us + url.length); }
}

export function table(ta) {
  const tpl = '| Column 1 | Column 2 | Column 3 |\n| -------- | -------- | -------- |\n| Cell     | Cell     | Cell     |\n| Cell     | Cell     | Cell     |';
  insertBlock(ta, tpl, (start) => [start + 2, start + 10]);
}

/** Enter in a list item continues the list; on an empty item it ends the list. Returns true if handled. */
export function continueList(ta) {
  const { selectionStart: s, selectionEnd: e, value: v } = ta;
  if (s !== e) return false;
  const ls = v.lastIndexOf('\n', s - 1) + 1;
  const line = v.slice(ls, s);
  const m = /^(\s*)(> |[-*+] \[[ xX]\] |[-*+] |(\d+)([.)]) )/.exec(line);
  if (!m) return false;
  if (/^```/.test(line.trim())) return false;
  const rest = v.slice(ls + m[0].length, (v.indexOf('\n', s) + 1 || v.length + 1) - 1);
  if (!line.slice(m[0].length).trim() && !rest.trim()) {
    // Empty item: remove the marker instead of continuing.
    insertText(ta, m[1], ls, s, ls + m[1].length);
    return true;
  }
  let mark = m[2];
  if (m[3]) mark = `${+m[3] + 1}${m[4]} `;
  else if (/\[[ xX]\]/.test(mark)) mark = mark.replace(/\[[ xX]\]/, '[ ]');
  insertText(ta, `\n${m[1]}${mark}`, s, e);
  return true;
}

export function indent(ta, out) {
  const [ls, le] = lineRange(ta);
  const s0 = ta.selectionStart, e0 = ta.selectionEnd;
  const v = ta.value;
  if (!out && s0 === e0 && !/^\s*([-*+]|\d+[.)]) /.test(v.slice(ls, le))) { insertText(ta, '  ', s0, e0); return; }
  const lines = v.slice(ls, le).split('\n');
  const res = lines.map((l) => (out ? l.replace(/^ {1,2}|^\t/, '') : `  ${l}`));
  const text = res.join('\n');
  const delta0 = res[0].length - lines[0].length;
  insertText(ta, text, ls, le, Math.max(ls, s0 + delta0), Math.max(ls, e0 + text.length - (le - ls)));
}

export function stats(text) {
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
  return { words, chars: text.length, minutes: Math.max(1, Math.round(words / 230)) };
}
