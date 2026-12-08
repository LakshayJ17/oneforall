// LaTeX → HTML rendering with latex.js, plus the document CSS, standalone HTML export and printing.
import { preprocess, PAPERS, lengthToMm } from './_latex-pre.js';
import { inlineFonts, usedFontKeys } from './_latex-fonts.js';
// latex.js stylesheets, processed by Vite: @imports are inlined and font files become bundled assets.
import katexCss from '../../../node_modules/latex.js/dist/css/katex.css?inline';
import articleCss from '../../../node_modules/latex.js/dist/css/article.css?inline';

let latexMod = null;
export async function loadLatexJs() {
  latexMod ||= await import('latex.js');
  return latexMod;
}
let bookCssText = null;
async function classCss(cssClass) {
  if (cssClass !== 'book') return articleCss;
  bookCssText ||= (await import('../../../node_modules/latex.js/dist/css/book.css?inline')).default;
  return bookCssText;
}

/* ------------------------------------------------------------------ */
/* Colours                                                             */
/* ------------------------------------------------------------------ */

const NAMED = {
  red: [255, 0, 0], green: [0, 255, 0], blue: [0, 0, 255], cyan: [0, 255, 255], magenta: [255, 0, 255], yellow: [255, 255, 0], black: [0, 0, 0], white: [255, 255, 255],
  gray: [128, 128, 128], darkgray: [64, 64, 64], lightgray: [191, 191, 191], brown: [191, 128, 64], lime: [191, 255, 0], olive: [128, 128, 0], orange: [255, 128, 0],
  pink: [255, 191, 191], purple: [191, 0, 64], teal: [0, 128, 128], violet: [128, 0, 128],
  NavyBlue: [0, 110, 184], RoyalBlue: [0, 113, 188], MidnightBlue: [0, 103, 149], ForestGreen: [0, 155, 85], OliveGreen: [60, 128, 49], Maroon: [175, 50, 53], BrickRed: [182, 50, 28],
  Emerald: [0, 169, 157], Gray: [148, 150, 152], Orange: [247, 148, 29], Red: [237, 27, 35], Blue: [45, 47, 146], Green: [0, 166, 79], Black: [0, 0, 0], Purple: [153, 71, 155],
  Cerulean: [0, 162, 227], Plum: [146, 38, 143], Mahogany: [169, 52, 31], Sepia: [103, 24, 0], Tan: [218, 157, 118], Goldenrod: [255, 223, 66], Aquamarine: [0, 181, 190],
};

function modelColor(model, spec) {
  const n = spec.split(/[,\s]+/).filter(Boolean).map(Number);
  switch (model) {
    case 'rgb': return n.length === 3 ? n.map((v) => Math.round(v * 255)) : null;
    case 'RGB': return n.length === 3 ? n : null;
    case 'HTML': return /^[0-9a-f]{6}$/i.test(spec.trim()) ? [0, 2, 4].map((i) => parseInt(spec.trim().slice(i, i + 2), 16)) : null;
    case 'gray': return n.length === 1 ? [n[0], n[0], n[0]].map((v) => Math.round(v * 255)) : null;
    case 'cmyk': return n.length === 4 ? [0, 1, 2].map((i) => Math.round(255 * (1 - Math.min(1, n[i] + n[3])))) : null;
    case 'cmy': return n.length === 3 ? n.map((v) => Math.round(255 * (1 - v))) : null;
    default: return null;
  }
}

/** xcolor expression → [r,g,b] or null. Supports names, \definecolor names, model:spec, and red!30!blue mixes. */
export function parseColor(expr, userColors = new Map(), depth = 0) {
  expr = String(expr || '').trim();
  if (!expr || depth > 6) return null;
  const mm = /^(rgb|RGB|HTML|gray|cmyk|cmy):(.*)$/.exec(expr);
  if (mm) return modelColor(mm[1], mm[2]);
  if (expr.includes('!')) {
    const parts = expr.split('!');
    let cur = parseColor(parts[0], userColors, depth + 1);
    if (!cur) return null;
    for (let i = 1; i < parts.length; i += 2) {
      const pct = Math.max(0, Math.min(100, parseFloat(parts[i]))) / 100;
      const other = parts[i + 1] ? parseColor(parts[i + 1], userColors, depth + 1) : [255, 255, 255];
      if (!other || !Number.isFinite(pct)) return null;
      cur = cur.map((v, k) => Math.round(v * pct + other[k] * (1 - pct)));
    }
    return cur;
  }
  if (userColors.has(expr)) {
    const d = userColors.get(expr);
    for (const [model, spec] of zip(d.model.split('/'), d.spec.split('/'))) { const c = modelColor(model.trim(), spec.trim()); if (c) return c; }
    return null;
  }
  return NAMED[expr] || NAMED[expr.toLowerCase()] || null;
}
function zip(a, b) { return a.map((x, i) => [x, b[i] ?? b[0]]); }
const rgb = (c) => `rgb(${c.join(',')})`;

/* ------------------------------------------------------------------ */
/* Lengths                                                             */
/* ------------------------------------------------------------------ */

/** LaTeX length → CSS length. Relative widths use the text width in mm. */
function cssLength(v, textMm) {
  const s = String(v || '').trim();
  const rel = /^(-?[\d.]*)\s*\\(textwidth|linewidth|columnwidth|hsize|paperwidth)$/.exec(s);
  if (rel) return `${((parseFloat(rel[1] || '1') || 1) * textMm).toFixed(2)}mm`;
  const relH = /^(-?[\d.]*)\s*\\(textheight|paperheight)$/.exec(s);
  if (relH) return `${((parseFloat(relH[1] || '1') || 1) * 200).toFixed(2)}mm`;
  const em = /^(-?[\d.]+)\s*(em|ex)$/.exec(s);
  if (em) return `${em[1]}${em[2]}`;
  const mm = lengthToMm(s);
  return mm == null ? null : `${mm.toFixed(2)}mm`;
}

/* ------------------------------------------------------------------ */
/* Custom macros implementing the preprocessor's \lx... commands         */
/* ------------------------------------------------------------------ */

function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k != null) e.append(k);
  return e;
}
const txt = (n) => (n == null ? '' : typeof n === 'string' ? n : n.textContent || '');

function makeMacros(ctx, st) {
  class LxMacros { constructor(g) { this.g = g; } }
  const args = {};
  const def = (name, a, fn) => { args[name] = a; LxMacros.prototype[name] = fn; };

  def('lxverb', ['V', 'k'], (k) => {
    const v = ctx.verbs[+k];
    return [el('pre', 'lx-verb', v ? v.raw : '')];
  });
  def('lxverbi', ['H', 'k'], (k) => [el('code', 'lx-code', ctx.verbs[+k]?.raw ?? '')]);
  def('lxcell', ['H', 'k', 'g'], (k, content) => { const s = el('span', null, content); s.dataset.lxc = k; return [s]; });
  def('lxtab', ['V', 'k', 'g'], (k, content) => [buildTable(ctx, st, +k, content)]);
  def('lxcaption', ['V', 'k', 'g'], (label, content) => [el('div', 'lx-caption', el('span', 'lx-caption-label', `${label}: `), content)]);
  def('lxunsup', ['V', 'k'], (what) => [el('div', 'lx-unsup', `${what}: not supported in this preview`)]);
  def('lxnewpage', ['V', 'k'], () => [el('div', 'lx-newpage')]);
  def('lxqed', ['H'], () => ['\u25A1']);
  def('hfill', ['H'], () => [el('span', 'lx-hfill')]);
  def('dotfill', ['H'], () => [el('span', 'lx-hfill lx-dotfill')]);
  def('hrulefill', ['H'], () => [el('span', 'lx-hfill lx-rulefill')]);
  def('hrule', ['HV'], () => [el('hr', 'lx-hrule')]);
  def('rule', ['H', 'o?', 'k', 'k'], (raise, w, hgt) => {
    const s = el('span', 'lx-rule');
    s.style.width = cssLength(w, st.textMm) || '0';
    s.style.height = cssLength(hgt, st.textMm) || '0.4pt';
    const r = raise && cssLength(txt(raise), st.textMm);
    if (r) s.style.verticalAlign = r;
    return [s];
  });
  const colorSpan = (model, spec, content, prop = 'color') => {
    const expr = model ? `${txt(model)}:${spec}` : spec;
    const c = parseColor(expr, ctx.colors);
    const s = el('span', prop === 'color' ? 'lx-color' : 'lx-colorbox', content);
    if (c) s.style[prop] = rgb(c); else st.badColors.add(expr);
    return s;
  };
  def('textcolor', ['H', 'o?', 'k', 'g'], (model, spec, content) => {
    // passColor() writes "model:spec" itself.
    return [colorSpan(model, spec, content)];
  });
  def('color', ['HV', 'o?', 'k'], () => []);
  def('colorbox', ['H', 'o?', 'k', 'g'], (model, spec, content) => [colorSpan(model, spec, content, 'background')]);
  def('fcolorbox', ['H', 'o?', 'k', 'k', 'g'], (model, frame, spec, content) => {
    const s = colorSpan(model, spec, content, 'background');
    const f = parseColor(model ? `${txt(model)}:${frame}` : frame, ctx.colors);
    s.style.border = `0.4pt solid ${f ? rgb(f) : '#000'}`;
    return [s];
  });
  def('textsuperscript', ['H', 'g'], (c) => [el('sup', null, c)]);
  def('textsubscript', ['H', 'g'], (c) => [el('sub', null, c)]);
  def('footnote', ['H', 'o?', 'g'], (mark, content) => {
    const n = mark ? txt(mark) : String(++st.footnoteNo);
    st.footnotes.push({ n, content });
    const a = el('a', 'lx-fnref', n);
    a.href = `#lx-fn-${n}`;
    a.id = `lx-fnref-${n}`;
    return [el('sup', null, a)];
  });
  def('footnotemark', ['H', 'o?'], (mark) => [el('sup', 'lx-fnref', mark ? txt(mark) : String(++st.footnoteNo))]);
  def('footnotetext', ['H', 'o?', 'g'], (mark, content) => { st.footnotes.push({ n: mark ? txt(mark) : String(st.footnoteNo), content }); return []; });
  def('thanks', ['H', 'g'], (content) => { st.footnotes.push({ n: '*', content }); return [el('sup', null, '*')]; });
  def('includegraphics', ['H', 'o?', 'k'], (opts, file) => {
    const box = el('span', 'lx-img', el('span', 'lx-img-name', file.trim() || 'image'), el('span', 'lx-img-note', 'Image files are not loaded in this preview'));
    const o = txt(opts);
    const w = /(?:^|,)\s*width\s*=\s*([^,]+)/.exec(o);
    const sc = /(?:^|,)\s*scale\s*=\s*([\d.]+)/.exec(o);
    const css = w ? cssLength(w[1], st.textMm) : sc ? `${(parseFloat(sc[1]) * 80).toFixed(1)}mm` : null;
    box.style.width = css || '60mm';
    st.images.add(file.trim());
    return [box];
  });
  def('euro', ['H'], () => ['€']);
  def('texteuro', ['H'], () => ['€']);
  def('textbar', ['H'], () => ['|']);
  def('textless', ['H'], () => ['<']);
  def('textgreater', ['H'], () => ['>']);
  def('textasciitilde', ['H'], () => ['~']);
  def('checkmark', ['H'], () => ['✓']);
  def('LaTeXe', ['H'], () => ['LaTeX2ε']);
  def('sout', ['H', 'g'], (c) => [el('s', null, c)]);
  def('st', ['H', 'g'], (c) => [el('s', null, c)]);
  def('hl', ['H', 'g'], (c) => [el('mark', null, c)]);
  def('uline', ['H', 'g'], (c) => [el('u', null, c)]);
  def('lowercase', ['H', 'g'], (c) => [txt(c).toLowerCase()]);
  def('uppercase', ['H', 'g'], (c) => [txt(c).toUpperCase()]);
  def('MakeUppercase', ['H', 'g'], (c) => [txt(c).toUpperCase()]);
  def('MakeLowercase', ['H', 'g'], (c) => [txt(c).toLowerCase()]);
  def('makecell', ['H', 'o?', 'g'], (o, c) => [el('span', 'lx-makecell', c)]);
  // Commands latex.js doesn't know: rendered as nothing (their {arguments} still show as text), reported as warnings.
  for (const name of st.unknownMacros.keys()) if (!args[name]) def(name, ['HV'], () => []);
  LxMacros.args = args;
  return LxMacros;
}

function border(n) { return n >= 2 ? '2.5px double #000' : n === 1 ? '0.6pt solid #000' : ''; }
const RULE_W = { hline: '0.6pt', midrule: '0.5pt', toprule: '1pt', bottomrule: '1pt' };

function buildTable(ctx, st, k, content) {
  const t = ctx.tables[k];
  const box = document.createElement('div');
  if (content) box.append(content);
  const cellNodes = new Map();
  for (const s of box.querySelectorAll('span[data-lxc]')) if (!cellNodes.has(s.dataset.lxc)) cellNodes.set(s.dataset.lxc, s);
  const wrap = el('div', 'lx-tabwrap');
  const table = el('table', 'lx-table');
  if (!t) return wrap;
  if (t.caption) {
    const cap = el('caption', 'lx-caption', el('span', 'lx-caption-label', `${t.caption.label}: `), t.caption.text);
    table.append(cap);
  }
  const tbody = el('tbody');
  const ncols = t.cols.length;
  let pendingRules = [...(t.pre || [])];
  const applyRules = (cells, rules, side) => {
    for (const r of rules) {
      for (const { td, from, to } of cells) {
        if (to < r.from || from > r.to) continue;
        if (r.kind === 'space') { td.style.paddingTop = '0.6em'; continue; }
        const w = RULE_W[r.kind] || '0.6pt';
        const prop = side === 'top' ? 'borderTop' : 'borderBottom';
        const existing = td.style[prop];
        td.style[prop] = existing && r.kind === 'hline' ? '2.5px double #000' : `${w} solid #000`;
        if (/rule$/.test(r.kind) && side === 'top') td.classList.add('lx-afterrule');
      }
    }
  };
  t.rows.forEach((row, rIdx) => {
    const tr = el('tr');
    if (row.color) { const c = parseColor(row.color, ctx.colors); if (c) tr.style.background = rgb(c); }
    const placed = [];
    for (const cell of row.cells) {
      if (cell.skip || cell.col >= ncols) continue;
      const colDef = t.cols[cell.col];
      const td = el('td');
      if (cell.span > 1) td.colSpan = Math.min(cell.span, ncols - cell.col);
      if (cell.rowspan > 1) { td.rowSpan = cell.rowspan; td.style.verticalAlign = 'middle'; }
      const align = cell.align || colDef.align;
      td.style.textAlign = { l: 'left', c: 'center', r: 'right', j: 'left' }[align] || 'left';
      if (colDef.width && cell.span === 1 && !cell.align) {
        const w = cssLength(colDef.width, st.textMm);
        if (w) td.style.width = w;
        td.classList.add('lx-wrap');
        if (colDef.valign) td.style.verticalAlign = colDef.valign;
      } else if (colDef.wrap && cell.span === 1) td.classList.add('lx-wrap');
      const lastCol = t.cols[Math.min(cell.col + cell.span - 1, ncols - 1)];
      const lb = cell.lb != null ? cell.lb : cell.col === 0 ? colDef.lb : 0;
      const rb = cell.rb != null ? cell.rb : lastCol.rb;
      if (lb) td.style.borderLeft = border(lb);
      if (rb) td.style.borderRight = border(rb);
      if (cell.col === 0 && (colDef.noPadL)) td.style.paddingLeft = '0';
      if (lastCol.noPadR) td.style.paddingRight = '0';
      if (cell.bg) { const c = parseColor(cell.bg, ctx.colors); if (c) td.style.background = rgb(c); }
      const node = cellNodes.get(String(cell.i));
      if (node) td.append(...node.childNodes);
      tr.append(td);
      placed.push({ td, from: cell.col, to: cell.col + cell.span - 1 });
    }
    applyRules(placed, [...pendingRules, ...row.rules], 'top');
    pendingRules = row.after ? [...row.after] : [];
    if (rIdx === t.rows.length - 1) applyRules(placed, [...pendingRules, ...t.trailing], 'bottom');
    tbody.append(tr);
  });
  table.append(tbody);
  wrap.append(table);
  return wrap;
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

function quietly(fn) {
  const { error, warn, log, info } = console;
  console.error = console.warn = console.log = console.info = () => {};
  try { return fn(); } finally { Object.assign(console, { error, warn, log, info }); }
}

function friendly(msg) {
  return String(msg || 'Unknown error')
    .replace(/^SyntaxError:\s*/, '')
    .replace(/^Expected (.*) but (.*) found\.?$/, (_, a, b) => `Unexpected ${b.replace(/"/g, '')}${a.length < 80 ? ` (expected ${a.replace(/"/g, '')})` : ''}.`);
}

/**
 * Render LaTeX source. Resolves to
 *  { ok: true, body: HTMLElement (the .body div), htmlStyle, cssClass, paper, landscape, geometry, notices: [{kind,text}], title }
 *  { ok: false, error: { line, column, message }, notices }
 */
export async function renderLatex(src) {
  const L = await loadLatexJs();
  const unknownEnvs = new Map();
  const unknownMacros = new Map();
  for (let attempt = 0; attempt < 60; attempt++) {
    const { text, ctx } = preprocess(src, { unknownEnvs: new Set(unknownEnvs.keys()) });
    const notices = buildNotices(ctx, unknownMacros, unknownEnvs);
    if (ctx.errors.length) return { ok: false, error: ctx.errors[0], notices };
    const paper = PAPERS[ctx.paper || 'a4paper'];
    const textMm = textWidthMm(ctx, paper);
    const st = { footnotes: [], footnoteNo: 0, images: new Set(), badColors: new Set(), unknownMacros, textMm };
    const gen = new L.HtmlGenerator({ hyphenate: false, CustomMacros: makeMacros(ctx, st) });
    try {
      quietly(() => L.parse(text, { generator: gen }));
    } catch (e) {
      const loc = e && e.location && e.location.start;
      const msg = String((e && e.message) || e);
      let m;
      if ((m = /^unknown macro: \\([a-zA-Z@]+)$/.exec(msg)) && !unknownMacros.has(m[1])) { unknownMacros.set(m[1], loc?.line); continue; }
      if ((m = /^unknown environment: ([a-zA-Z@*0-9]+)$/.exec(msg)) && !unknownEnvs.has(m[1])) { unknownEnvs.set(m[1], loc?.line); continue; }
      return { ok: false, error: { line: loc?.line ?? null, column: loc?.column ?? null, message: friendly(msg) }, notices };
    }
    const holder = document.createElement('div');
    holder.append(quietly(() => gen.domFragment()));
    const body = holder.querySelector('.body') || holder;
    // Footnotes at the end of the document.
    if (st.footnotes.length) {
      const ol = el('div', 'lx-footnotes');
      for (const f of st.footnotes) {
        const p = el('p', 'lx-footnote', el('sup', null, f.n), ' ', f.content);
        p.id = `lx-fn-${f.n}`;
        ol.append(p);
      }
      body.append(ol);
    }
    // latex.js emits typographic ligature characters and U+2010 hyphens; plain letters copy, search and
    // extract from PDFs better, and the fonts still draw ligatures themselves.
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && n.parentElement.closest('.katex, .lx-verb, .lx-code') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const LIG = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', '‐': '-', '​': '' };
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (/[ﬀ-ﬄ‐​]/.test(n.data)) n.data = n.data.replace(/[ﬀ-ﬄ‐​]/g, (c) => LIG[c]);
    }
    for (const a of body.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href');
      if (/^\s*(javascript|data|vbscript):/i.test(href)) a.removeAttribute('href');
      else if (!href.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    }
    // KaTeX marks unknown math commands in red instead of failing.
    const mathErrors = new Set();
    for (const n of body.querySelectorAll('.katex-error, .katex-html [style*="color:#cc0000"], .katex-html [style*="color: rgb(204, 0, 0)"]')) {
      const t = (n.getAttribute('title') || n.textContent || '').trim();
      if (t) mathErrors.add(t.slice(0, 80));
    }
    if (mathErrors.size) notices.push({ kind: 'warn', text: `Math the renderer couldn't understand (shown in red): ${[...mathErrors].slice(0, 6).join(', ')}.` });
    if (st.images.size) notices.push({ kind: 'info', text: `Images are shown as placeholders (${[...st.images].slice(0, 4).join(', ')}${st.images.size > 4 ? '...' : ''}).` });
    if (st.badColors.size) notices.push({ kind: 'warn', text: `Unknown colours were ignored: ${[...st.badColors].slice(0, 5).join(', ')}.` });
    if (ctx.missingCites) notices.push({ kind: 'warn', text: 'Some \\cite keys have no matching \\bibitem and show as [?].' });
    const lenHost = document.createElement('div');
    try { gen.applyLengthsAndGeometryToDom(lenHost); } catch { /* optional */ }
    const titleEl = body.querySelector('.title');
    return {
      ok: true, body, htmlStyle: lenHost.getAttribute('style') || '', cssClass: ctx.cssClass, paperName: ctx.paper, landscape: ctx.landscape,
      geometry: ctx.geometry, notices, title: titleEl ? titleEl.textContent.trim() : '',
    };
  }
  return { ok: false, error: { line: null, message: 'Too many unknown commands. Check that this is a LaTeX document.' }, notices: [] };
}

function textWidthMm(ctx, paper) {
  const w = ctx.landscape ? paper[1] : paper[0];
  const g = ctx.geometry;
  if (g.left != null || g.right != null) return w - (g.left ?? g.right) - (g.right ?? g.left);
  return w * 0.56;
}

function buildNotices(ctx, unknownMacros, unknownEnvs) {
  const out = [...ctx.notices];
  const fmt = (list) => list.map((p) => `${p.name} (line ${p.line})`).join(', ');
  if (ctx.unsupportedPkgs.length) out.push({ kind: 'warn', text: `Packages not available in the preview: ${fmt(ctx.unsupportedPkgs)}. Their commands are skipped or reported below.` });
  if (ctx.ignoredPkgs.length) out.push({ kind: 'info', text: `Packages with no effect on the preview (fonts, spacing, headers, language): ${ctx.ignoredPkgs.map((p) => p.name).join(', ')}.` });
  if (ctx.unsupportedEnvs.length) out.push({ kind: 'warn', text: `Shown as placeholders: ${ctx.unsupportedEnvs.map((e) => `${e.name} (line ${e.line})`).join(', ')}. Drawings like TikZ need a full TeX engine.` });
  if (unknownEnvs.size) out.push({ kind: 'warn', text: `Unknown environments, content shown without formatting: ${[...unknownEnvs].map(([n, l]) => `${n}${l ? ` (line ${l})` : ''}`).join(', ')}.` });
  if (unknownMacros.size) out.push({ kind: 'warn', text: `Unknown commands were skipped: ${[...unknownMacros].map(([n, l]) => `\\${n}${l ? ` (line ${l})` : ''}`).join(', ')}.` });
  return out;
}

/* ------------------------------------------------------------------ */
/* Document HTML                                                       */
/* ------------------------------------------------------------------ */

export const PAGE_CHOICES = [['auto', 'Page: from document'], ['a4paper', 'A4'], ['letterpaper', 'US Letter'], ['a5paper', 'A5'], ['legalpaper', 'Legal']];

/** Resolve page geometry in mm. */
export function pageGeometry(res, choice = 'auto') {
  const name = choice !== 'auto' ? choice : (res.paperName || 'a4paper');
  let [w, h] = PAPERS[name] || PAPERS.a4paper;
  if (res.landscape) [w, h] = [h, w];
  const g = res.geometry || {};
  const top = g.top ?? 25, bottom = g.bottom ?? 25;
  let side = null;
  if (g.left != null || g.right != null) {
    const l = g.left ?? g.right, r = g.right ?? g.left;
    side = { left: (l / w) * 100, right: (r / w) * 100, text: ((w - l - r) / w) * 100 };
  }
  return { w, h, top, bottom, side, name };
}

const LX_DOC_CSS = `
.lx-tabwrap { margin: .6em 0; text-align: inherit; }
.lx-table { display: inline-table; border-collapse: collapse; text-align: left; font-size: inherit; line-height: 1.25; }
.lx-table td { padding: .2em .5em; white-space: nowrap; vertical-align: baseline; }
.lx-table td.lx-wrap { white-space: normal; }
.lx-table td.lx-afterrule { padding-top: .35em; }
.lx-table caption { caption-side: top; margin-bottom: .5em; }
.lx-caption { text-align: center; margin: .5em 0; }
.lx-caption-label { }
.lx-verb { font-family: "Computer Modern Typewriter", monospace; font-size: .9em; white-space: pre-wrap; margin: .6em 0; line-height: 1.3; }
.lx-code { font-family: "Computer Modern Typewriter", monospace; }
.lx-unsup { border: 1px dashed #999; color: #555; padding: 1.2em 1em; margin: .8em 0; text-align: center; font-size: .9em; }
.lx-img { display: inline-flex; flex-direction: column; justify-content: center; align-items: center; gap: .2em; max-width: 100%; aspect-ratio: 4 / 3; border: 1px solid #bbb; background: #f4f4f6; color: #555; font-size: .8em; vertical-align: bottom; box-sizing: border-box; padding: .5em; text-align: center; overflow: hidden; }
.lx-img-name { font-weight: bold; word-break: break-all; }
.lx-img-note { font-size: .85em; }
p:has(> .lx-hfill) { display: flex; align-items: baseline; flex-wrap: wrap; }
.lx-hfill { flex: 1 1 0; min-width: .5em; display: inline-block; }
.lx-rulefill { border-bottom: 0.4pt solid currentColor; align-self: center; }
.lx-dotfill { border-bottom: 1px dotted currentColor; align-self: center; }
.lx-rule { display: inline-block; background: currentColor; vertical-align: baseline; }
.lx-hrule { border: 0; border-top: 0.4pt solid #000; margin: .3em 0; }
.lx-colorbox { padding: 0 .2em; }
.lx-fnref { text-decoration: none; color: inherit; }
.lx-footnotes { margin-top: 2em; border-top: 0.4pt solid #000; width: 40%; padding-top: .3em; }
.lx-footnotes .lx-footnote { width: 250%; font-size: .85em; margin: .2em 0; text-indent: 0; }
.lx-makecell { display: inline-block; }
.lx-newpage { height: 0; border-top: 1px dashed #c4c4cc; margin: 2em -20%; }
a { color: inherit; }
`;

function docCss(geo, { mode }) {
  const pxW = (geo.w * 96) / 25.4;
  const side = geo.side ? `--marginleftwidth: ${geo.side.left.toFixed(3)}%; --marginrightwidth: ${geo.side.right.toFixed(3)}%; --textwidth: ${geo.side.text.toFixed(3)}%;` : '';
  if (mode === 'snippet') {
    return `${LX_DOC_CSS}
html { background: #fff; }
body { --paperwidth: 100%; --marginleftwidth: 4%; --marginrightwidth: 4%; --textwidth: 92%; background: #fff; color: #000; margin: 0; padding: 14px 0; }`;
  }
  const screen = mode === 'print' ? '' : `
html { background: #e7e8ec; }
body { --paperwidth: ${pxW.toFixed(1)}px; ${side} background: #fff; color: #000; margin: 24px auto; padding: ${geo.top}mm 0 ${geo.bottom}mm; min-height: ${geo.h}mm; box-sizing: border-box; box-shadow: 0 1px 3px rgba(0,0,0,.14), 0 6px 24px rgba(0,0,0,.06); }`;
  return `${LX_DOC_CSS}${screen}
@page { size: ${geo.w}mm ${geo.h}mm; margin: ${geo.top}mm 0 ${geo.bottom}mm; }
@media print {
  html { background: none; }
  body { --paperwidth: ${geo.w}mm; ${side} margin: 0; padding: 0; min-height: 0; box-shadow: none; background: #fff; zoom: 1 !important; }
  .lx-newpage { break-after: page; border: 0; margin: 0; }
  h1, h2, h3, h4, h5 { break-after: avoid; }
  .lx-tabwrap, .katex-display, .lx-verb, .lx-img, .lx-unsup { break-inside: avoid; }
}`;
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * Full HTML document for a render result.
 * mode: 'preview' (screen), 'export' (standalone file), 'print' (for the print dialog).
 * fontCss: replaces the stylesheets (used for export, where fonts are inlined as data URIs).
 */
export async function documentHtml(res, { mode = 'preview', page = 'auto', title, css } = {}) {
  const geo = pageGeometry(res, page);
  const sheets = css || { katex: katexCss, cls: await classCss(res.cssClass) };
  const bodyHtml = res.body.innerHTML;
  return `<!DOCTYPE html>
<html lang="en" style="${escHtml(res.htmlStyle)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(title || res.title || 'Document')}</title>
<style>${sheets.katex}</style>
<style>${sheets.cls}</style>
<style>${docCss(geo, { mode })}</style>
</head>
<body><div class="body">${bodyHtml}</div></body>
</html>
`;
}

/** Stylesheets of a render result (for font inlining). */
export async function rawSheets(res) {
  return { katex: katexCss, cls: await classCss(res.cssClass) };
}

export { inlineFonts, usedFontKeys };

/** Print an HTML document through a hidden same-origin iframe (the browser's "Save as PDF" keeps text selectable). */
export function printHtml(html, title) {
  document.querySelectorAll('iframe.lx-print-frame').forEach((f) => f.remove());
  const f = document.createElement('iframe');
  f.className = 'lx-print-frame';
  f.setAttribute('aria-hidden', 'true');
  f.setAttribute('sandbox', 'allow-same-origin allow-modals');
  Object.assign(f.style, { position: 'fixed', right: '0', bottom: '0', width: '1px', height: '1px', border: '0', opacity: '0', pointerEvents: 'none' });
  return new Promise((resolve, reject) => {
    f.onload = async () => {
      try {
        const d = f.contentDocument;
        try { await d.fonts.ready; } catch { /* ignore */ }
        const oldTitle = document.title;
        if (title) document.title = title;
        f.contentWindow.focus();
        f.contentWindow.print();
        document.title = oldTitle;
        resolve();
      } catch (e) { reject(e); } finally { setTimeout(() => f.remove(), 120_000); }
    };
    f.srcdoc = html;
    document.body.append(f);
  });
}
