// Jupyter notebook engine: read nbformat 3 and 4, render cells (markdown + KaTeX math, highlighted code, rich outputs)
// and write HTML, Markdown, a script, or a copy without outputs.
import DOMPurify from 'dompurify';
import { esc } from './_files-common.js';

const join = (s) => (Array.isArray(s) ? s.join('') : s == null ? '' : String(s));
const V3_MIME = { png: 'image/png', jpeg: 'image/jpeg', svg: 'image/svg+xml', html: 'text/html', latex: 'text/latex', text: 'text/plain', javascript: 'application/javascript', json: 'application/json', markdown: 'text/markdown', pdf: 'application/pdf' };

/** Parse notebook JSON into { nbformat, lang, ext, meta, cells:[{type, source, outputs, count, attachments, meta}] }. */
export function parseNotebook(text) {
  let nb;
  try { nb = JSON.parse(text); } catch (e) { throw new Error(`This is not a valid notebook: the JSON could not be read (${e.message}).`); }
  if (!nb || typeof nb !== 'object' || (!Array.isArray(nb.cells) && !Array.isArray(nb.worksheets))) throw new Error('This JSON file is not a Jupyter notebook (it has no "cells").');
  const major = nb.nbformat || (nb.worksheets ? 3 : 4);
  const md = nb.metadata || {};
  let cells;
  if (major < 4) {
    const ws = (nb.worksheets || [])[0] || { cells: [] };
    cells = (ws.cells || []).map((c) => {
      if (c.cell_type === 'heading') return { type: 'markdown', source: `${'#'.repeat(c.level || 1)} ${join(c.source)}`, outputs: [], meta: c.metadata || {} };
      if (c.cell_type === 'code') {
        return { type: 'code', source: join(c.input), count: c.prompt_number ?? null, meta: c.metadata || {},
          outputs: (c.outputs || []).map((o) => {
            if (o.output_type === 'stream') return { output_type: 'stream', name: o.stream || 'stdout', text: join(o.text) };
            if (o.output_type === 'pyerr') return { output_type: 'error', ename: o.ename, evalue: o.evalue, traceback: o.traceback || [] };
            const data = {}; for (const [k, m] of Object.entries(V3_MIME)) if (o[k] != null) data[m] = o[k];
            return { output_type: o.output_type === 'pyout' ? 'execute_result' : 'display_data', data, execution_count: o.prompt_number };
          }) };
      }
      return { type: c.cell_type === 'markdown' ? 'markdown' : 'raw', source: join(c.source), outputs: [], meta: c.metadata || {} };
    });
  } else {
    cells = nb.cells.map((c) => ({ type: c.cell_type === 'code' ? 'code' : c.cell_type === 'markdown' ? 'markdown' : 'raw', source: join(c.source), count: c.execution_count ?? null, outputs: c.outputs || [], attachments: c.attachments || null, meta: c.metadata || {}, id: c.id }));
  }
  const lang = String((md.kernelspec && md.kernelspec.language) || (md.language_info && md.language_info.name) || md.language || 'python').toLowerCase();
  const ext = (md.language_info && md.language_info.file_extension) || { python: '.py', r: '.r', julia: '.jl', javascript: '.js', typescript: '.ts', scala: '.scala', java: '.java', 'c++': '.cpp', cpp: '.cpp', bash: '.sh', sql: '.sql', matlab: '.m', octave: '.m', go: '.go', rust: '.rs', ruby: '.rb', csharp: '.cs', 'c#': '.cs', kotlin: '.kt', haskell: '.hs', powershell: '.ps1' }[lang] || '.txt';
  const kernel = (md.kernelspec && (md.kernelspec.display_name || md.kernelspec.name)) || lang;
  return { nbformat: `${major}.${nb.nbformat_minor ?? 0}`, major, lang, ext, kernel, meta: md, cells, raw: nb };
}

/* ---------------- ANSI → HTML ---------------- */
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
export const stripAnsi = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');
export function ansiToHtml(s) {
  let out = ''; let open = false; let st = { fg: null, bg: null, b: false, u: false };
  const parts = String(s).split(/(\x1b\[[0-9;]*m)/);
  for (const p of parts) {
    const m = p.match(/^\x1b\[([0-9;]*)m$/);
    if (!m) { if (p) out += esc(stripAnsi(p)); continue; }
    const codes = m[1] === '' ? [0] : m[1].split(';').map(Number);
    for (let i = 0; i < codes.length; i++) {
      const c = codes[i];
      if (c === 0) st = { fg: null, bg: null, b: false, u: false }; else if (c === 1) st.b = true; else if (c === 4) st.u = true; else if (c === 22) st.b = false; else if (c === 24) st.u = false;
      else if (c >= 30 && c <= 37) st.fg = `a-${ANSI[c - 30]}`; else if (c >= 90 && c <= 97) st.fg = `a-${ANSI[c - 90]} a-bright`; else if (c === 39) st.fg = null;
      else if (c >= 40 && c <= 47) st.bg = `ab-${ANSI[c - 40]}`; else if (c >= 100 && c <= 107) st.bg = `ab-${ANSI[c - 100]}`; else if (c === 49) st.bg = null;
      else if ((c === 38 || c === 48) && codes[i + 1] === 5) { const n = codes[i + 2]; const name = n < 16 ? ANSI[n % 8] : null; if (c === 38) st.fg = name ? `a-${name}` : null; else st.bg = name ? `ab-${name}` : null; i += 2; }
      else if ((c === 38 || c === 48) && codes[i + 1] === 2) i += 4;
    }
    if (open) { out += '</span>'; open = false; }
    const cls = [st.fg, st.bg, st.b ? 'a-bold' : '', st.u ? 'a-ul' : ''].filter(Boolean).join(' ');
    if (cls) { out += `<span class="${cls}">`; open = true; }
  }
  return out + (open ? '</span>' : '');
}
/** Interpret carriage returns and backspaces the way a terminal would (progress bars). */
export function termText(s) {
  return String(s).split('\n').map((line) => { const segs = line.split('\r'); let cur = ''; for (const sg of segs) cur = sg + cur.slice(sg.length); let prev; do { prev = cur; cur = cur.replace(/[^\x08]\x08/g, ''); } while (cur !== prev); return cur.replace(/\x08/g, ''); }).join('\n');
}

/* ---------------- Markdown + math ---------------- */
let libs;
async function loadLibs() {
  if (libs) return libs;
  const [{ marked }, { default: katex }, { default: hljs }] = await Promise.all([import('marked'), import('katex'), import('highlight.js/lib/core'), import('katex/dist/katex.min.css')]);
  const L = await Promise.all([
    ['python', import('highlight.js/lib/languages/python')], ['r', import('highlight.js/lib/languages/r')], ['julia', import('highlight.js/lib/languages/julia')],
    ['javascript', import('highlight.js/lib/languages/javascript')], ['typescript', import('highlight.js/lib/languages/typescript')], ['bash', import('highlight.js/lib/languages/bash')],
    ['sql', import('highlight.js/lib/languages/sql')], ['scala', import('highlight.js/lib/languages/scala')], ['java', import('highlight.js/lib/languages/java')],
    ['cpp', import('highlight.js/lib/languages/cpp')], ['json', import('highlight.js/lib/languages/json')], ['markdown', import('highlight.js/lib/languages/markdown')],
    ['go', import('highlight.js/lib/languages/go')], ['rust', import('highlight.js/lib/languages/rust')], ['ruby', import('highlight.js/lib/languages/ruby')],
    ['csharp', import('highlight.js/lib/languages/csharp')], ['kotlin', import('highlight.js/lib/languages/kotlin')], ['matlab', import('highlight.js/lib/languages/matlab')],
    ['haskell', import('highlight.js/lib/languages/haskell')], ['powershell', import('highlight.js/lib/languages/powershell')], ['yaml', import('highlight.js/lib/languages/yaml')],
    ['xml', import('highlight.js/lib/languages/xml')], ['css', import('highlight.js/lib/languages/css')], ['plaintext', import('highlight.js/lib/languages/plaintext')],
  ].map(async ([n, p]) => [n, (await p).default]));
  for (const [n, def] of L) if (!hljs.getLanguage(n)) hljs.registerLanguage(n, def);
  hljs.registerAliases(['py', 'ipython', 'python3', 'ipython3'], { languageName: 'python' }); hljs.registerAliases(['sh', 'shell', 'zsh'], { languageName: 'bash' }); hljs.registerAliases(['c++', 'c'], { languageName: 'cpp' }); hljs.registerAliases(['c#'], { languageName: 'csharp' }); hljs.registerAliases(['octave'], { languageName: 'matlab' });
  libs = { marked, katex, hljs };
  return libs;
}
export const ensureLibs = loadLibs;

export function highlight(code, lang) {
  const { hljs } = libs;
  try { if (lang && hljs.getLanguage(lang)) return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value; } catch { /* fall through */ }
  return esc(code);
}

/** Render math with KaTeX. mode 'screen' = HTML+MathML (needs the KaTeX stylesheet), 'mathml' = MathML only (portable). */
function tex(src, display, mode) {
  try { return libs.katex.renderToString(src, { displayMode: display, throwOnError: false, output: mode === 'mathml' ? 'mathml' : 'htmlAndMathml', trust: false, strict: 'ignore', maxExpand: 2000, maxSize: 50 }); } catch { return `<code>${esc(src)}</code>`; }
}

/** Markdown (with $...$, $$...$$, \(...\), \[...\] and LaTeX environments) → sanitised HTML. */
export function renderMarkdown(src, { attachments, mode = 'screen', stats } = {}) {
  const { marked } = libs;
  const keep = [];
  const ph = (html) => `OFAPH${keep.push(html) - 1}X`;
  let s = String(src);
  // embedded images ("attachment:name") become data URLs here: the sanitiser would drop the unknown scheme
  if (attachments) s = s.replace(/attachment:([^\s)"'>]+)/g, (m, name) => { const a = attachments[decodeURIComponent(name)]; if (!a) return m; const [mime, b64] = Object.entries(a)[0] || []; return /^image\/(png|jpeg|gif|webp)$/.test(mime) ? `data:${mime};base64,${join(b64).replace(/\s+/g, '')}` : m; });
  // protect code first so dollar signs in code are left alone
  const code = [];
  s = s.replace(/(^|\n)(```|~~~)[^\n]*\n[\s\S]*?\n\2[ \t]*(?=\n|$)/g, (m) => `${m.startsWith('\n') ? '\n' : ''}OFACODE${code.push(m.replace(/^\n/, '')) - 1}X`);
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m) => `OFACODE${code.push(m) - 1}X`);
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => `\n\nOFAPH${keep.push(`<div class="fx-math">${tex(t.trim(), true, mode)}</div>`) - 1}X\n\n`);
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (m, t) => `\n\nOFAPH${keep.push(`<div class="fx-math">${tex(t.trim(), true, mode)}</div>`) - 1}X\n\n`);
  s = s.replace(/\\begin\{(equation|align|gather|multline|eqnarray|alignat|flalign)(\*?)\}([\s\S]+?)\\end\{\1\2\}/g, (m) => `\n\nOFAPH${keep.push(`<div class="fx-math">${tex(m.replace(/\{eqnarray(\*?)\}/g, '{align$1}'), true, mode)}</div>`) - 1}X\n\n`);
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (m, t) => ph(tex(t, false, mode)));
  s = s.replace(/(^|[^\\$])\$(?!\s)((?:\\\$|[^$\n])+?)(?<!\s)\$(?!\d)/g, (m, pre, t) => pre + ph(tex(t, false, mode)));
  s = s.replace(/OFACODE(\d+)X/g, (m, i) => code[+i]);
  let html = marked.parse(s, { async: false, gfm: true, breaks: false });
  html = html.replace(/<p>\s*OFAPH(\d+)X\s*<\/p>/g, (m, i) => keep[+i]).replace(/OFAPH(\d+)X/g, (m, i) => keep[+i]);
  return cleanHtml(html, { attachments, stats, highlightCode: true });
}

/**
 * Sanitise HTML from markdown cells or outputs. Scripts, frames, forms and event handlers go; <style> is removed so a
 * notebook cannot restyle the page; remote images are blocked (counted in stats.blocked) unless stats.allowRemote.
 */
export function cleanHtml(html, { attachments, stats = {}, highlightCode = false } = {}) {
  const clean = DOMPurify.sanitize(html, { USE_PROFILES: { html: true, svg: true, svgFilters: true, mathMl: true }, FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input', 'button', 'textarea', 'select', 'object', 'embed', 'link', 'meta', 'base', 'video', 'audio'], FORBID_ATTR: ['srcset', 'ping', 'formaction', 'action', 'id'], ADD_ATTR: ['target'] });
  const tpl = document.createElement('template'); tpl.innerHTML = clean;
  for (const img of tpl.content.querySelectorAll('img')) {
    const src = img.getAttribute('src') || '';
    if (/^attachment:/i.test(src)) {
      const name = decodeURIComponent(src.slice(11)); const a = attachments && attachments[name];
      const [mime, b64] = a ? Object.entries(a)[0] : [];
      if (b64) img.setAttribute('src', `data:${mime};base64,${join(b64).replace(/\s+/g, '')}`); else img.removeAttribute('src');
    } else if (/^\s*(https?:)?\/\//i.test(src)) {
      if (stats.allowRemote) img.setAttribute('referrerpolicy', 'no-referrer'); else { stats.blocked = (stats.blocked || 0) + 1; img.removeAttribute('src'); img.setAttribute('data-blocked', src.slice(0, 200)); if (!img.alt) img.alt = '[remote image]'; }
    } else if (!/^data:image\//i.test(src)) img.removeAttribute('src');
  }
  for (const a of tpl.content.querySelectorAll('a[href]')) { if (/^\s*(javascript|vbscript|data):/i.test(a.getAttribute('href'))) a.removeAttribute('href'); else if (!a.getAttribute('href').startsWith('#')) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); } }
  for (const el of tpl.content.querySelectorAll('[style]')) if (/url\s*\(/i.test(el.getAttribute('style'))) el.setAttribute('style', el.getAttribute('style').replace(/url\s*\([^)]*\)/gi, 'none'));
  if (highlightCode && libs) for (const c of tpl.content.querySelectorAll('pre > code')) { const lang = ((c.className || '').match(/language-([\w+#-]+)/) || [])[1]; c.innerHTML = highlight(c.textContent, lang); c.classList.add('hljs'); }
  return tpl.innerHTML;
}

/* ---------------- Cells and outputs ---------------- */
const IMG = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
/** Pick the best representation of an output bundle and render it. */
export function renderOutput(o, { mode = 'screen', stats = {} } = {}) {
  if (o.output_type === 'stream') return `<pre class="fx-out-stream${o.name === 'stderr' ? ' stderr' : ''}">${ansiToHtml(termText(join(o.text)))}</pre>`;
  if (o.output_type === 'error') return `<pre class="fx-out-error">${ansiToHtml((o.traceback && o.traceback.length ? o.traceback : [`${o.ename}: ${o.evalue}`]).map(join).join('\n'))}</pre>`;
  const d = o.data || {}; const md = o.metadata || {};
  for (const m of IMG) if (d[m]) { const size = md[m] || {}; return `<img class="fx-out-img" alt="output image" src="data:${m};base64,${join(d[m]).replace(/\s+/g, '')}"${size.width ? ` width="${+size.width}"` : ''}${size.height ? ` height="${+size.height}"` : ''}>`; }
  if (d['image/svg+xml']) return `<div class="fx-out-svg">${DOMPurify.sanitize(join(d['image/svg+xml']), { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['style', 'script', 'foreignObject'] })}</div>`;
  if (d['text/html']) return `<div class="fx-out-html">${cleanHtml(join(d['text/html']), { stats })}</div>`;
  if (d['text/markdown']) return `<div class="fx-out-md">${renderMarkdown(join(d['text/markdown']), { mode, stats })}</div>`;
  if (d['text/latex']) { const t = join(d['text/latex']).trim().replace(/^\$\$?|\$\$?$/g, ''); return `<div class="fx-math">${tex(t, true, mode)}</div>`; }
  if (d['application/json']) return `<pre class="fx-out-text">${esc(JSON.stringify(d['application/json'], null, 2))}</pre>`;
  if (d['text/plain']) return `<pre class="fx-out-text">${ansiToHtml(join(d['text/plain']))}</pre>`;
  const kinds = Object.keys(d);
  if (kinds.some((k) => /widget|javascript|vnd\.plotly|vnd\.bokeh|vegalite|vega/.test(k))) return '<p class="fx-out-note">[Interactive output (widget or script), shown only in a running notebook]</p>';
  return kinds.length ? `<p class="fx-out-note">[Output of type ${esc(kinds.join(', '))} not shown]</p>` : '';
}

/** Whole notebook → HTML fragment. opts: { code: true, outputs: true, mode, stats, prompts: true } */
export function renderNotebook(nb, { code = true, outputs = true, mode = 'screen', stats = {}, prompts = true } = {}) {
  const parts = [];
  for (const [i, c] of nb.cells.entries()) {
    if (c.type === 'markdown') { parts.push(`<section class="fx-cell md" data-i="${i}">${renderMarkdown(c.source, { attachments: c.attachments, mode, stats })}</section>`); continue; }
    if (c.type === 'raw') { if (c.source.trim()) parts.push(`<section class="fx-cell raw" data-i="${i}"><pre>${esc(c.source)}</pre></section>`); continue; }
    const hidden = c.meta && ((c.meta.jupyter && c.meta.jupyter.source_hidden) || (c.meta.tags || []).includes('remove_input') || (c.meta.tags || []).includes('hide-input'));
    const inHtml = code && !hidden && c.source.trim() ? `<div class="fx-in">${prompts ? `<div class="fx-prompt">[${c.count ?? ' '}]:</div>` : ''}<pre class="fx-code"><code class="hljs language-${esc(nb.lang)}">${highlight(c.source, nb.lang)}</code></pre></div>` : '';
    const outHtml = outputs && !(c.meta.tags || []).includes('remove_output') ? c.outputs.map((o) => renderOutput(o, { mode, stats })).filter(Boolean).join('') : '';
    if (inHtml || outHtml) parts.push(`<section class="fx-cell code" data-i="${i}">${inHtml}${outHtml ? `<div class="fx-outs">${outHtml}</div>` : ''}</section>`);
  }
  return parts.join('\n');
}

/** CSS for exported HTML (self-contained; MathML needs no fonts). */
export const EXPORT_CSS = `body{margin:0;background:#fff;color:#1b1b1f;font:15px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:980px;margin:0 auto;padding:32px 20px}.fx-cell{margin:0 0 14px}.fx-in{display:flex;gap:8px;align-items:flex-start}.fx-prompt{color:#3a5ccc;font:12px/2 ui-monospace,Menlo,Consolas,monospace;min-width:52px;text-align:right}
pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.45 ui-monospace,Menlo,Consolas,monospace}.fx-code{flex:1;min-width:0;background:#f6f7f9;border:1px solid #e2e4e8;border-radius:6px;padding:10px 12px}
.fx-outs{margin:6px 0 0 60px}.fx-outs>*{margin:4px 0}.fx-out-error{background:#fdf0f0;padding:8px 10px;border-radius:6px}.fx-out-stream.stderr{background:#fff6e5;padding:6px 10px;border-radius:6px}
.fx-out-img,.fx-out-svg svg{max-width:100%;height:auto}.fx-out-html table,.md table{border-collapse:collapse;font-size:13px}.fx-out-html th,.fx-out-html td,.md th,.md td{border:1px solid #d9dce1;padding:4px 8px;text-align:right}
.fx-out-html thead th{background:#f3f4f6}.fx-out-note{color:#666;font-style:italic}.fx-math{overflow-x:auto;margin:10px 0}math[display=block]{margin:6px 0}.md img{max-width:100%}.md pre{background:#f6f7f9;padding:10px 12px;border-radius:6px}
.md code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em}.md blockquote{margin:0;padding-left:12px;border-left:3px solid #d9dce1;color:#555}
.hljs-keyword,.hljs-built_in,.hljs-literal{color:#8a2bb3}.hljs-string,.hljs-regexp{color:#1b7f3b}.hljs-number{color:#b35c00}.hljs-comment{color:#6b7280;font-style:italic}.hljs-title,.hljs-title.function_{color:#1f5fbf}.hljs-meta,.hljs-attr,.hljs-params{color:#9a5b13}
.a-red{color:#c4262e}.a-green{color:#1b7f3b}.a-yellow{color:#9a6a00}.a-blue{color:#1f5fbf}.a-magenta{color:#a1339d}.a-cyan{color:#0e7c86}.a-white{color:#888}.a-black{color:#222}.a-bold{font-weight:700}.a-ul{text-decoration:underline}.ab-red{background:#fbd5d5}.ab-green{background:#d4f2dc}.ab-yellow{background:#fbf0c4}.ab-blue{background:#d6e4fb}.ab-magenta{background:#f1d6f0}.ab-cyan{background:#d0f0f2}
@media print{.fx-cell{break-inside:avoid-page}}`;

export function notebookHtml(nb, title, opts = {}) {
  const stats = {};
  const body = renderNotebook(nb, { ...opts, mode: 'mathml', stats });
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="generator" content="OneForAll notebook viewer"><title>${esc(title)}</title><style>${EXPORT_CSS}</style></head><body><main>\n${body}\n</main></body></html>\n`;
}

/* ---------------- Text formats ---------------- */
const COMMENT = { '.py': '#', '.r': '#', '.jl': '#', '.sh': '#', '.rb': '#', '.ps1': '#', '.js': '//', '.ts': '//', '.scala': '//', '.java': '//', '.cpp': '//', '.go': '//', '.rs': '//', '.cs': '//', '.kt': '//', '.sql': '--', '.hs': '--', '.m': '%' };
/** Script in the "percent" format understood by VS Code, Spyder, PyCharm and Jupytext. */
export function notebookScript(nb) {
  const cm = COMMENT[nb.ext] || '#';
  const out = [];
  if (nb.ext === '.py') out.push(`${cm} ---\n${cm} jupyter:\n${cm}   kernelspec:\n${cm}     display_name: ${nb.kernel}\n${cm}     language: ${nb.lang}\n${cm} ---\n`);
  for (const c of nb.cells) {
    if (c.type === 'code') {
      // IPython magics and shell escapes are not valid Python: keep them as comments
      const src = nb.ext === '.py' ? c.source.split('\n').map((l) => (/^\s*[%!]/.test(l) ? `${cm} ${l}` : l)).join('\n') : c.source;
      out.push(`${cm} %%\n${src.replace(/\s+$/, '')}\n`);
    } else if (c.source.trim()) out.push(`${cm} %% [${c.type === 'markdown' ? 'markdown' : 'raw'}]\n${c.source.replace(/\s+$/, '').split('\n').map((l) => (l ? `${cm} ${l}` : cm)).join('\n')}\n`);
  }
  return out.join('\n');
}

/** Markdown document: markdown cells as they are, code as fenced blocks, outputs as text / images / tables. */
export async function notebookMarkdown(nb, { outputs = true, code = true } = {}) {
  const { htmlToMarkdown } = await import('./_docs-md.js');
  const out = [];
  const fence = (s, lang = '') => { const n = Math.max(3, ...(s.match(/`{3,}/g) || []).map((x) => x.length + 1)); return `${'`'.repeat(n)}${lang}\n${s.replace(/\n$/, '')}\n${'`'.repeat(n)}`; };
  for (const c of nb.cells) {
    if (c.type === 'markdown') {
      let s = c.source;
      if (c.attachments) s = s.replace(/\(attachment:([^)\s]+)\)/g, (m, name) => { const a = c.attachments[decodeURIComponent(name)]; if (!a) return m; const [mime, b64] = Object.entries(a)[0]; return `(data:${mime};base64,${join(b64).replace(/\s+/g, '')})`; });
      out.push(s.trim()); continue;
    }
    if (c.type === 'raw') { if (c.source.trim()) out.push(fence(c.source)); continue; }
    if (code && c.source.trim()) out.push(fence(c.source, nb.lang));
    if (!outputs) continue;
    for (const o of c.outputs) {
      if (o.output_type === 'stream') { const t = stripAnsi(termText(join(o.text))); if (t.trim()) out.push(fence(t)); continue; }
      if (o.output_type === 'error') { out.push(fence(stripAnsi((o.traceback || [`${o.ename}: ${o.evalue}`]).map(join).join('\n')))); continue; }
      const d = o.data || {};
      const img = IMG.find((m) => d[m]);
      if (img) out.push(`![output](data:${img};base64,${join(d[img]).replace(/\s+/g, '')})`);
      else if (d['image/svg+xml']) out.push(`![output](data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(join(d['image/svg+xml']))))})`);
      else if (d['text/markdown']) out.push(join(d['text/markdown']).trim());
      else if (d['text/latex']) out.push(`$$\n${join(d['text/latex']).trim().replace(/^\$\$?|\$\$?$/g, '')}\n$$`);
      else if (d['text/html']) out.push(htmlToMarkdown(cleanHtml(join(d['text/html']))).trim());
      else if (d['text/plain']) out.push(fence(stripAnsi(join(d['text/plain']))));
    }
  }
  return `${out.filter(Boolean).join('\n\n')}\n`;
}

/** The notebook as .ipynb (nbformat 4) without outputs and execution counts; metadata is kept. */
export function stripOutputs(nb) {
  const src = nb.raw;
  const lines = (s) => { const a = s.split('\n'); return a.map((l, i) => (i < a.length - 1 ? `${l}\n` : l)).filter((l, i) => l !== '' || i < a.length - 1); };
  if (nb.major >= 4) {
    const copy = JSON.parse(JSON.stringify(src));
    for (const c of copy.cells) if (c.cell_type === 'code') { c.outputs = []; c.execution_count = null; }
    return `${JSON.stringify(copy, null, 1)}\n`;
  }
  const cells = nb.cells.map((c, i) => (c.type === 'code' ? { cell_type: 'code', execution_count: null, id: `cell-${i}`, metadata: c.meta || {}, outputs: [], source: lines(c.source) } : { cell_type: c.type, id: `cell-${i}`, metadata: c.meta || {}, source: lines(c.source) }));
  const meta = { ...(nb.meta || {}) }; delete meta.name; delete meta.signature;
  if (!meta.kernelspec) meta.kernelspec = { display_name: nb.kernel, language: nb.lang, name: nb.lang === 'python' ? 'python3' : nb.lang };
  return `${JSON.stringify({ cells, metadata: meta, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`;
}
