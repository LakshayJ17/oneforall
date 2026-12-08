// LaTeX source preprocessor for the latex.js preview.
//
// latex.js 0.13 understands a fairly small LaTeX subset (no tabular, equation/align, floats, footnotes,
// \newcommand, verbatim...). This module rewrites the source into something latex.js can parse, while keeping
// every line on the same line number so parser errors still point at the user's own source.
// Rewritten constructs are emitted as private \lx... macros that _latex-render.js implements.

export const NATIVE_PACKAGES = new Set(['color', 'xcolor', 'echo', 'gensymb', 'graphics', 'graphicx', 'hyperref', 'latexsym', 'multicol', 'stix', 'textcomp', 'textgreek']);
/** Packages whose features the preview provides itself (math via KaTeX, tables, theorems...). */
export const BUILTIN_PACKAGES = new Set(['amsmath', 'amssymb', 'amsfonts', 'amsthm', 'mathtools', 'bm', 'mathrsfs', 'booktabs', 'array', 'multirow', 'tabularx', 'tabulary', 'longtable', 'float', 'geometry', 'url', 'enumitem', 'colortbl', 'verbatim', 'listings', 'fancyvrb', 'ulem', 'soul', 'makecell', 'graphicx', 'wrapfig', 'cite', 'footmisc', 'adjustbox', 'siunitx', 'upgreek', 'esint', 'cancel', 'physics']);
/** Packages that only change fonts, spacing, headers or language: no visible effect in the preview. */
export const IGNORED_PACKAGES = new Set(['inputenc', 'fontenc', 'lmodern', 'babel', 'polyglossia', 'microtype', 'parskip', 'setspace', 'fancyhdr', 'titlesec', 'titling', 'csquotes', 'xspace', 'caption', 'subcaption', 'subfig', 'times', 'mathptmx', 'helvet', 'courier', 'palatino', 'mathpazo', 'charter', 'libertine', 'fontspec', 'unicode-math', 'lastpage', 'datetime', 'etoolbox', 'xparse', 'ifthen', 'calc', 'indentfirst', 'tocloft', 'appendix', 'placeins', 'afterpage', 'needspace', 'marginnote', 'sectsty', 'lipsum', 'blindtext', 'nameref', 'cleveref', 'varioref', 'hyphenat', 'ragged2e', 'anyfontsize', 'textpos', 'eso-pic', 'background', 'draftwatermark', 'bookmark', 'hypcap', 'epstopdf', 'pdfpages', 'tcolorbox', 'framed', 'mdframed', 'enumerate', 'paralist', 'multicolrule', 'fontawesome', 'fontawesome5', 'academicons', 'marvosym', 'pifont', 'wasysym', 'dsfont', 'stmaryrd', 'mathabx', 'nicefrac', 'xfrac', 'units', 'environ', 'kvoptions', 'keyval', 'pgfkeys']);

export const PAPERS = {
  a4paper: [210, 297], letterpaper: [215.9, 279.4], a5paper: [148, 210], b5paper: [176, 250], legalpaper: [215.9, 355.6], executivepaper: [184.15, 266.7],
};

const MATH_ENVS = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'flalign', 'flalign*', 'alignat', 'alignat*', 'eqnarray', 'eqnarray*', 'displaymath', 'math', 'dmath', 'dmath*']);
const TABLE_ENVS = new Set(['tabular', 'tabular*', 'tabularx', 'tabulary', 'longtable', 'longtable*', 'supertabular', 'tabu']);
const FLOAT_ENVS = new Set(['figure', 'figure*', 'table', 'table*', 'wrapfigure', 'wraptable', 'sidewaystable', 'sidewaysfigure']);
const UNSUPPORTED_ENVS = { tikzpicture: 'TikZ picture', pgfpicture: 'PGF picture', circuitikz: 'Circuit diagram', forest: 'Tree diagram', axis: 'Plot', algorithm: 'Algorithm', algorithmic: 'Algorithm', 'algorithm2e': 'Algorithm', tikzcd: 'Commutative diagram', pspicture: 'PSTricks picture', overpic: 'Picture', 'subfigure': 'Subfigure' };
const VERB_ENVS = /^\\begin\{(verbatim\*?|Verbatim\*?|BVerbatim|lstlisting|minted|comment|alltt)\}/;

/** Commands removed with their arguments: name → [mandatory arg count]. Optional [..] arguments are skipped too. */
const STRIP_CMDS = {
  geometry: 1, hypersetup: 1, setlength: 2, addtolength: 2, settowidth: 2, graphicspath: 1, bibliographystyle: 1, pagenumbering: 1, numberwithin: 2,
  theoremstyle: 1, colorlet: 2, linespread: 1, onehalfspacing: 0, doublespacing: 0, singlespacing: 0, fancyhf: 1, fancyhead: 1, fancyfoot: 1, lhead: 1, chead: 1, rhead: 1,
  lfoot: 1, cfoot: 1, rfoot: 1, titleformat: 5, titlespacing: 4, setlist: 1, sisetup: 1, usetikzlibrary: 1, pgfplotsset: 1, tikzset: 1, lstset: 1, captionsetup: 1,
  raggedbottom: 0, flushbottom: 0, frenchspacing: 0, nonfrenchspacing: 0, sloppy: 0, fussy: 0, protect: 0, nocite: 1, makeatletter: 0, makeatother: 0, allowdisplaybreaks: 0,
  tightlist: 0, urlstyle: 1, renewrobustcmd: 0, newlength: 1, newcounter: 1, stepcounter: 1, refstepcounter: 1, addcontentsline: 3, phantomsection: 0, hyphenation: 1,
  vfil: 0, vfill: 0, null: 0, nopagebreak: 0, nolinebreak: 0, enlargethispage: 1, centerline: 0, strut: 0, smallbreak: 0, medbreak: 0, bigbreak: 0, FloatBarrier: 0,
  newgeometry: 1, restoregeometry: 0, selectlanguage: 1, defaultfontfeatures: 1, setmainfont: 1, setsansfont: 1, setmonofont: 1, setcounter: 0, input: 1, include: 1, includeonly: 1,
  tableofcontentsdepth: 0, listoffigures: 0, listoftables: 0, printindex: 0, makeindex: 0, index: 1, glossary: 1, pagestyle: 1, thispagestyle: 1, marginpar: 1, endhead: 0,
  endfirsthead: 0, endfoot: 0, endlastfoot: 0, noalign: 1, arraybackslash: 0, abovedisplayskip: 0, relax: 0, ignorespaces: 0, unskip: 0, leavevmode: 0, hss: 0, hfuzz: 0,
};
const STRIP_RE = new RegExp(String.raw`\\(${Object.keys(STRIP_CMDS).sort((a, b) => b.length - a.length).join('|')})(?![a-zA-Z@])\*?`, 'g');

const nl = (s) => (s.match(/\n/g) || []).length;
/** `%\n` repeated: keeps line numbers without adding spaces or paragraph breaks. */
const pad = (n) => '%\n'.repeat(Math.max(0, n));
/** Replace `orig` (which spans some lines) by `repl`, padding so the newline count stays equal. */
export const keepLines = (orig, repl) => {
  const d = nl(orig) - nl(repl);
  if (d >= 0) return repl + pad(d);
  return repl.replace(/\n/g, ' ') + pad(nl(orig));
};

/* ------------------------------------------------------------------ */
/* Small parsing helpers                                               */
/* ------------------------------------------------------------------ */

/** Index after the group starting at s[i] === '{' (or -1). */
export function groupEnd(s, i) {
  if (s[i] !== '{') return -1;
  let d = 0;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '{') d++;
    else if (c === '}') { d--; if (!d) return k + 1; }
  }
  return -1;
}
function optEnd(s, i) {
  if (s[i] !== '[') return -1;
  let d = 0;
  for (let k = i + 1; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '{') d++;
    else if (c === '}') d--;
    else if (c === ']' && d <= 0) return k + 1;
  }
  return -1;
}
function skipSp(s, i) {
  let seenNl = false;
  while (i < s.length) {
    if (s[i] === ' ' || s[i] === '\t') i++;
    else if (s[i] === '\n' && !seenNl) { seenNl = true; i++; } else if (s[i] === '%' && s[i + 1] === '\n') { i += 2; } else break;
  }
  return i;
}
/** Read one mandatory argument at i: {group} or a single token. Returns { text, end } or null. */
export function readArg(s, i) {
  i = skipSp(s, i);
  if (i >= s.length) return null;
  if (s[i] === '{') { const e = groupEnd(s, i); if (e < 0) return null; return { text: s.slice(i + 1, e - 1), end: e }; }
  if (s[i] === '\\') { const m = /^\\([a-zA-Z@]+|.)/.exec(s.slice(i)); return { text: m[0], end: i + m[0].length }; }
  if (s[i] === '}') return null;
  return { text: s[i], end: i + 1 };
}
/** Read [optional] at i (after spaces). Returns { text, end } or null. */
export function readOpt(s, i) {
  const j = skipSp(s, i);
  if (s[j] !== '[') return null;
  const e = optEnd(s, j);
  if (e < 0) return null;
  return { text: s.slice(j + 1, e - 1), end: e };
}

/**
 * Split at top level (not inside braces or nested environments) by a separator regex that must match at
 * the current position, e.g. /^\\\\/ or /^&/. Returns the pieces (separators dropped, but the regex match
 * is returned in `seps` so callers can inspect it).
 */
export function splitTop(s, sepRe) {
  const parts = []; const seps = [];
  let d = 0, env = 0, last = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') {
      if (s.startsWith('\\begin{', k)) env++;
      else if (s.startsWith('\\end{', k)) env--;
      else if (!d && !env) {
        const m = sepRe.exec(s.slice(k, k + 40));
        if (m) { parts.push(s.slice(last, k)); seps.push(m[0]); k += m[0].length - 1; last = k + 1; continue; }
      }
      k++;
      continue;
    }
    if (c === '{') d++;
    else if (c === '}') d--;
    else if (!d && !env) {
      const m = sepRe.exec(s.slice(k, k + 40));
      if (m && m[0][0] !== '\\') { parts.push(s.slice(last, k)); seps.push(m[0]); k += m[0].length - 1; last = k + 1; }
    }
  }
  parts.push(s.slice(last));
  return { parts, seps };
}

/**
 * Walk the text, calling fn(textSegment) for non-math parts and leaving math ($...$, $$...$$, \[...\], \(...\)) intact.
 */
export function mapOutsideMath(s, fn) {
  let out = '', buf = '', i = 0;
  const flush = () => { if (buf) { out += fn(buf); buf = ''; } };
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      const n = s[i + 1];
      if (n === '[' || n === '(') {
        const close = n === '[' ? '\\]' : '\\)';
        const e = s.indexOf(close, i + 2);
        if (e >= 0) { flush(); out += s.slice(i, e + 2); i = e + 2; continue; }
      }
      buf += s.slice(i, i + 2); i += 2; continue;
    }
    if (c === '$') {
      const dbl = s[i + 1] === '$';
      const close = dbl ? '$$' : '$';
      let e = i + close.length;
      while (e < s.length) {
        if (s[e] === '\\') { e += 2; continue; }
        if (s.startsWith(close, e)) break;
        e++;
      }
      if (e < s.length) { flush(); out += s.slice(i, e + close.length); i = e + close.length; continue; }
    }
    buf += c; i++;
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------ */
/* Pass 1: comments, verbatim                                          */
/* ------------------------------------------------------------------ */

function passComments(src, ctx) {
  let out = '', i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      const head = src.slice(i, i + 40);
      const m = VERB_ENVS.exec(head);
      if (m) {
        const env = m[1];
        let j = i + m[0].length;
        let lang = '';
        const o = readOpt(src, j); if (o && !src.slice(j, o.end).includes('\n')) j = o.end;
        if (env === 'minted') { const a = readArg(src, j); if (a) { lang = a.text; j = a.end; } }
        const endTok = `\\end{${env}}`;
        let e = src.indexOf(endTok, j);
        if (e < 0) { ctx.errors.push({ line: lineAt(src, i), message: `\\begin{${env}} has no matching \\end{${env}}.` }); e = src.length; }
        const raw = src.slice(j, e).replace(/^[ \t]*\n/, '').replace(/\n[ \t]*$/, '');
        const whole = src.slice(i, Math.min(src.length, e + endTok.length));
        if (env === 'comment') out += pad(nl(whole));
        else { ctx.verbs.push({ raw, block: true, lang }); out += keepLines(whole, `\\lxverb{${ctx.verbs.length - 1}}`); }
        i = e + endTok.length;
        continue;
      }
      const v = /^\\(verb|lstinline)\*?(?:\[[^\]]*\])?([^a-zA-Z\s*{])/.exec(head) || /^\\(lstinline|mintinline\{[^}]*\})(\{)/.exec(head);
      if (v) {
        const s0 = i + v[0].length;
        const d = v[2] === '{' ? '}' : v[2];
        const e = src.indexOf(d, s0);
        if (e >= 0 && !src.slice(s0, e).includes('\n')) {
          ctx.verbs.push({ raw: src.slice(s0, e), block: false });
          out += `\\lxverbi{${ctx.verbs.length - 1}}`;
          i = e + 1;
          continue;
        }
      }
      out += src.slice(i, i + 2); i += 2; continue;
    }
    if (c === '%') {
      const e = src.indexOf('\n', i);
      out += '%';
      i = e < 0 ? src.length : e;
      continue;
    }
    out += c; i++;
  }
  return out;
}

export function lineAt(s, idx) { return nl(s.slice(0, idx)) + 1; }

/* ------------------------------------------------------------------ */
/* Pass 2: \newcommand, \def, \DeclareMathOperator, \newenvironment, \newtheorem */
/* ------------------------------------------------------------------ */

function passDefinitions(s, ctx) {
  const re = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|def|gdef|edef|let|DeclareMathOperator|newenvironment|renewenvironment|newtheorem|definecolor)(\*?)(?![a-zA-Z@])/g;
  let out = '', last = 0, m;
  while ((m = re.exec(s))) {
    const kind = m[1], star = m[2];
    let i = m.index + m[0].length;
    let def = null;
    try {
      if (kind === 'def' || kind === 'gdef' || kind === 'edef') {
        const nm = /^\s*\\([a-zA-Z@]+)((?:#\d)*)\s*/.exec(s.slice(i));
        if (!nm) continue;
        i += nm[0].length;
        const b = readArg(s, i); if (!b) continue;
        def = { type: 'cmd', name: nm[1], n: (nm[2].match(/#/g) || []).length, body: b.text, end: b.end };
      } else if (kind === 'let') {
        const nm = /^\s*\\([a-zA-Z@]+)\s*=?\s*(\\[a-zA-Z@]+|.)/.exec(s.slice(i));
        if (!nm) continue;
        def = { type: 'cmd', name: nm[1], n: 0, body: nm[2], end: i + nm[0].length };
      } else if (kind === 'newcommand' || kind === 'renewcommand' || kind === 'providecommand' || kind === 'DeclareRobustCommand') {
        const a = readArg(s, i); if (!a) continue;
        const name = a.text.trim().replace(/^\\/, '');
        if (!/^[a-zA-Z@]+$/.test(name)) continue;
        i = a.end;
        let n = 0, dflt = null;
        const o1 = readOpt(s, i); if (o1) { n = parseInt(o1.text, 10) || 0; i = o1.end; const o2 = readOpt(s, i); if (o2) { dflt = o2.text; i = o2.end; } }
        const b = readArg(s, i); if (!b) continue;
        def = { type: 'cmd', name, n, dflt, body: b.text, end: b.end };
      } else if (kind === 'DeclareMathOperator') {
        const a = readArg(s, i); if (!a) continue;
        const b = readArg(s, a.end); if (!b) continue;
        def = { type: 'cmd', name: a.text.trim().replace(/^\\/, ''), n: 0, body: `\\operatorname${star}{${b.text}}`, end: b.end };
      } else if (kind === 'newenvironment' || kind === 'renewenvironment') {
        const a = readArg(s, i); if (!a) continue;
        i = a.end;
        let n = 0, dflt = null;
        const o1 = readOpt(s, i); if (o1) { n = parseInt(o1.text, 10) || 0; i = o1.end; const o2 = readOpt(s, i); if (o2) { dflt = o2.text; i = o2.end; } }
        const b = readArg(s, i); if (!b) continue;
        const e = readArg(s, b.end); if (!e) continue;
        def = { type: 'env', name: a.text.trim(), n, dflt, begin: b.text, endCode: e.text, end: e.end };
      } else if (kind === 'newtheorem') {
        const a = readArg(s, i); if (!a) continue;
        i = a.end;
        let shared = null;
        const o1 = readOpt(s, i); if (o1) { shared = o1.text.trim(); i = o1.end; }
        const b = readArg(s, i); if (!b) continue;
        i = b.end;
        const o2 = readOpt(s, i); if (o2) i = o2.end;
        def = { type: 'thm', name: a.text.trim(), title: b.text, counter: star ? null : (shared || a.text.trim()), end: i };
      } else if (kind === 'definecolor') {
        const a = readArg(s, i); const b = a && readArg(s, a.end); const c = b && readArg(s, b.end);
        if (!c) continue;
        def = { type: 'color', name: a.text.trim(), model: b.text.trim(), spec: c.text.trim(), end: c.end };
      }
    } catch { def = null; }
    if (!def) continue;
    const whole = s.slice(m.index, def.end);
    out += s.slice(last, m.index) + pad(nl(whole));
    last = def.end;
    re.lastIndex = def.end;
    if (def.type === 'cmd') {
      if (kind === 'providecommand' && ctx.macros.has(def.name)) continue;
      def.body = def.body.replace(/\n\s*\n/g, ' \\par ').replace(/\n/g, ' ');
      ctx.macros.set(def.name, def);
    } else if (def.type === 'env') {
      def.begin = def.begin.replace(/\n\s*\n/g, ' \\par ').replace(/\n/g, ' ');
      def.endCode = def.endCode.replace(/\n\s*\n/g, ' \\par ').replace(/\n/g, ' ');
      ctx.envs.set(def.name, def);
    } else if (def.type === 'thm') {
      ctx.theorems.set(def.name, def);
    } else if (def.type === 'color') {
      ctx.colors.set(def.name, def);
    }
  }
  return out + s.slice(last);
}

function substArgs(body, args) {
  return body.replace(/#(\d)/g, (_, d) => args[+d - 1] ?? '');
}

function expandMacros(s, ctx) {
  if (!ctx.macros.size) return s;
  const names = [...ctx.macros.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/@/g, '@'));
  const re = new RegExp(String.raw`\\(${names.join('|')})(?![a-zA-Z@])`, 'g');
  for (let pass = 0; pass < 12; pass++) {
    let changed = false, out = '', last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      const def = ctx.macros.get(m[1]);
      let i = m.index + m[0].length;
      const args = [];
      let ok = true;
      for (let k = 0; k < def.n; k++) {
        if (k === 0 && def.dflt != null) {
          const o = readOpt(s, i);
          if (o) { args.push(o.text); i = o.end; } else args.push(def.dflt);
          continue;
        }
        const a = readArg(s, i);
        if (!a) { ok = false; break; }
        args.push(a.text); i = a.end;
      }
      if (!ok) continue;
      const orig = s.slice(m.index, i);
      let rep = substArgs(def.body, args);
      // A control word followed by a letter would merge: \foo bar → keep a space.
      if (def.n === 0 && /^[a-zA-Z]/.test(s[i] || '') && /\\[a-zA-Z@]+$/.test(rep)) rep += ' ';
      out += s.slice(last, m.index) + keepLines(orig, rep);
      last = i;
      re.lastIndex = i;
      changed = true;
    }
    s = out + s.slice(last);
    if (!changed) break;
    if (s.length > 2_000_000) throw new Error('Macro expansion is too deep (a \\newcommand may call itself).');
  }
  return s;
}

/* ------------------------------------------------------------------ */
/* Pass 3: preamble                                                    */
/* ------------------------------------------------------------------ */

function parseGeometryOpts(text, ctx) {
  for (const part of text.split(',')) {
    const [k, v] = part.split('=').map((x) => x && x.trim());
    if (!k) continue;
    if (PAPERS[k]) ctx.paper = k;
    else if (k === 'landscape') ctx.landscape = true;
    else if (v && ['margin', 'left', 'right', 'top', 'bottom', 'hmargin', 'vmargin', 'lmargin', 'rmargin', 'tmargin', 'bmargin', 'inner', 'outer'].includes(k)) {
      const mm = lengthToMm(v);
      if (mm == null) continue;
      const g = ctx.geometry;
      if (k === 'margin') { g.left = g.right = g.top = g.bottom = mm; }
      else if (k === 'hmargin') { g.left = g.right = mm; }
      else if (k === 'vmargin') { g.top = g.bottom = mm; }
      else if (k === 'left' || k === 'lmargin' || k === 'inner') g.left = mm;
      else if (k === 'right' || k === 'rmargin' || k === 'outer') g.right = mm;
      else if (k === 'top' || k === 'tmargin') g.top = mm;
      else if (k === 'bottom' || k === 'bmargin') g.bottom = mm;
    }
  }
}

export function lengthToMm(v) {
  const m = /^(-?[\d.]+)\s*(mm|cm|in|pt|bp|pc|em|ex)?$/.exec(String(v).trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  const f = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72.27, bp: 25.4 / 72, pc: 12 * 25.4 / 72.27, em: 3.5, ex: 1.6 }[m[2] || 'pt'];
  return Number.isFinite(n) ? n * f : null;
}

function passPreamble(s, ctx) {
  // \documentclass
  s = s.replace(/\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/, (whole, opts = '', cls) => {
    cls = cls.trim();
    const keep = [];
    for (const o of opts.split(',').map((x) => x.trim()).filter(Boolean)) {
      if (PAPERS[o]) ctx.paper = o;
      else if (o === 'landscape') ctx.landscape = true;
      if (/^(10|11|12)pt$/.test(o) || PAPERS[o] || o === 'twocolumn' || o === 'onecolumn') keep.push(o);
    }
    ctx.docClass = cls;
    let use = cls;
    if (!['article', 'book', 'report'].includes(cls)) {
      use = 'article';
      ctx.notices.push({ kind: 'info', text: `Document class "${cls}" is not available, so the article layout is used.` });
    }
    ctx.cssClass = use === 'article' ? 'article' : 'book';
    return keepLines(whole, `\\documentclass${keep.length ? `[${keep.join(',')}]` : ''}{${use}}`);
  });
  // \usepackage / \RequirePackage
  s = s.replace(/\\(?:usepackage|RequirePackage)\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}(?:\s*\[[^\]]*\])?/g, (whole, opts = '', list, offset) => {
    const line = lineAt(s, offset);
    const keep = [];
    for (const name of list.split(',').map((x) => x.trim()).filter(Boolean)) {
      if (name === 'geometry') parseGeometryOpts(opts, ctx);
      if (NATIVE_PACKAGES.has(name)) { keep.push(name); continue; }
      if (BUILTIN_PACKAGES.has(name)) continue;
      if (IGNORED_PACKAGES.has(name)) { ctx.ignoredPkgs.push({ name, line }); continue; }
      ctx.unsupportedPkgs.push({ name, line });
    }
    return keepLines(whole, keep.map((n) => `\\usepackage{${n}}`).join(''));
  });
  // \geometry{...}
  s = s.replace(/\\(?:geometry|newgeometry)\s*\{([^}]*)\}/g, (whole, opts) => { parseGeometryOpts(opts, ctx); return keepLines(whole, ''); });
  return s;
}

/* ------------------------------------------------------------------ */
/* Pass 4: environments                                                */
/* ------------------------------------------------------------------ */

/** Find the matching \end{name} for a \begin{name} that ended at index `from`. Returns index of "\end{name}" or -1. */
function findEnd(s, name, from) {
  const b = `\\begin{${name}}`, e = `\\end{${name}}`;
  let d = 1, i = from;
  while (i < s.length) {
    const nb = s.indexOf(b, i), ne = s.indexOf(e, i);
    if (ne < 0) return -1;
    if (nb >= 0 && nb < ne) { d++; i = nb + b.length; continue; }
    d--;
    if (!d) return ne;
    i = ne + e.length;
  }
  return -1;
}

function stripLabels(body, ctx, value) {
  return body.replace(/\\label\s*\{([^}]*)\}/g, (_, k) => { ctx.labels.set(k.trim(), value); return ''; });
}

function mathEnv(name, inner, ctx) {
  const star = name.endsWith('*');
  const base = name.replace('*', '');
  if (base === 'math') return `\\(${inner}\\)`;
  if (base === 'displaymath') return `\\[${inner}\\]`;
  if (base === 'equation' || base === 'dmath') {
    const hasTag = /\\tag\s*\{/.test(inner);
    const numbered = !star && !/\\(nonumber|notag)\b/.test(inner) && !hasTag;
    let body = inner.replace(/\\(nonumber|notag)\b/g, '');
    const n = numbered ? String(++ctx.counters.equation) : null;
    body = stripLabels(body, ctx, n || '??');
    // equation may contain \begin{split}/aligned; KaTeX supports those inside display math.
    return `\\[${body}${n ? `\\tag{${n}}` : ''}\\]`;
  }
  let argPrefix = '';
  let body = inner;
  if (base === 'alignat') { const a = readArg(body, 0); if (a) { argPrefix = `{${a.text}}`; body = body.slice(a.end); } }
  const { parts, seps } = splitTop(body, /^\\\\(\*)?(\[[^\]]*\])?/);
  const rows = parts.map((row, idx) => {
    if (base === 'eqnarray') row = row.replace(/&\s*([^&]*?)\s*&/, '&$1 ');
    const empty = !row.replace(/\\label\s*\{[^}]*\}/g, '').trim();
    const hasTag = /\\tag\s*\{/.test(row);
    const isLast = idx === parts.length - 1;
    let numbered = !star && !empty && !hasTag && !/\\(nonumber|notag)\b/.test(row);
    if (base === 'multline' && !isLast) numbered = false;
    if (base === 'multline' && isLast && star) numbered = false;
    row = row.replace(/\\(nonumber|notag)\b/g, '');
    const n = numbered ? String(++ctx.counters.equation) : null;
    row = stripLabels(row, ctx, n || '??');
    return n ? `${row}\\tag{${n}}` : row;
  });
  const katexEnv = { align: 'align*', flalign: 'align*', eqnarray: 'align*', gather: 'gather*', multline: 'multline*', alignat: 'alignat*' }[base] || 'align*';
  // Rebuild, keeping each separator's line breaks.
  let joined = '';
  rows.forEach((r, k) => { joined += r; if (k < seps.length) joined += '\\\\'; });
  return `\\[\\begin{${katexEnv}}${argPrefix}${joined}\\end{${katexEnv}}\\]`;
}

/* ----- tables ----- */

function parseColSpec(spec) {
  // Expand *{n}{x}
  for (let guard = 0; guard < 20 && /\*\s*\{/.test(spec); guard++) {
    spec = spec.replace(/\*\s*\{(\d+)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/, (_, n, x) => x.repeat(Math.min(64, +n)));
  }
  const cols = [];
  let pendingLeft = 0, pre = '';
  let i = 0;
  const leading = { border: 0 };
  while (i < spec.length) {
    const c = spec[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '|') {
      if (cols.length) cols[cols.length - 1].rb++; else leading.border++;
      i++; continue;
    }
    if (c === '!' || c === '@') {
      const a = readArg(spec, i + 1);
      if (c === '@') { if (cols.length) cols[cols.length - 1].noPadR = true; else leading.noPadL = true; }
      i = a ? a.end : i + 1; continue;
    }
    if (c === '>' || c === '<') {
      const a = readArg(spec, i + 1);
      if (c === '>' && a) pre += a.text;
      i = a ? a.end : i + 1; continue;
    }
    if ('lcrLCRSX'.includes(c)) {
      const al = c === 'X' ? 'j' : c.toLowerCase() === 's' ? 'r' : c.toLowerCase();
      cols.push({ align: preAlign(pre) || al, width: null, lb: 0, rb: 0, wrap: c === 'X' });
      pre = ''; i++;
      if (c === 'S') { const o = readOpt(spec, i); if (o) i = o.end; }
      continue;
    }
    if ('pmbPMB'.includes(c)) {
      const a = readArg(spec, i + 1);
      cols.push({ align: preAlign(pre) || 'j', width: a ? a.text : null, lb: 0, rb: 0, wrap: true, valign: { p: 'top', m: 'middle', b: 'bottom' }[c.toLowerCase()] });
      pre = ''; i = a ? a.end : i + 1; continue;
    }
    i++;
  }
  if (cols.length) { cols[0].lb = leading.border; if (leading.noPadL) cols[0].noPadL = true; }
  void pendingLeft;
  return cols;
}
function preAlign(pre) {
  if (/\\centering/.test(pre)) return 'c';
  if (/\\raggedleft/.test(pre)) return 'r';
  if (/\\raggedright/.test(pre)) return 'l';
  return null;
}

const RULE_RE = /^\s*(?:\\(hline|toprule|midrule|bottomrule|specialrule|cline|cmidrule|addlinespace|hhline|morecmidrules|endhead|endfirsthead|endfoot|endlastfoot|rowcolor|noalign|Xhline)\b\*?)/;

function parseRules(row, ncols) {
  const rules = [];
  let rowColor = null;
  let i = 0;
  for (;;) {
    const m = RULE_RE.exec(row.slice(i));
    if (!m) break;
    const kind = m[1];
    i += m[0].length;
    if (kind === 'cline' || kind === 'cmidrule') {
      if (kind === 'cmidrule') { const t = /^\s*\([^)]*\)/.exec(row.slice(i)); if (t) i += t[0].length; const o = readOpt(row, i); if (o) i = o.end; }
      const a = readArg(row, i);
      if (a) {
        i = a.end;
        const r = /(\d+)\s*-\s*(\d+)/.exec(a.text);
        if (r) rules.push({ kind: kind === 'cline' ? 'hline' : 'midrule', from: +r[1] - 1, to: +r[2] - 1 });
      }
      continue;
    }
    if (kind === 'specialrule') { for (let k = 0; k < 3; k++) { const a = readArg(row, i); if (a) i = a.end; } rules.push({ kind: 'toprule', from: 0, to: ncols - 1 }); continue; }
    if (kind === 'rowcolor') { const o = readOpt(row, i); if (o) i = o.end; const a = readArg(row, i); if (a) { rowColor = a.text; i = a.end; } const o2 = readOpt(row, i); if (o2) i = o2.end; continue; }
    if (kind === 'noalign' || kind === 'hhline') { const a = readArg(row, i); if (a) i = a.end; if (kind === 'hhline') rules.push({ kind: 'hline', from: 0, to: ncols - 1 }); continue; }
    if (kind === 'Xhline') { const a = readArg(row, i); if (a) i = a.end; rules.push({ kind: 'toprule', from: 0, to: ncols - 1 }); continue; }
    if (/^(toprule|midrule|bottomrule)$/.test(kind)) { const o = readOpt(row, i); if (o) i = o.end; }
    if (kind === 'addlinespace') { const o = readOpt(row, i); if (o) i = o.end; rules.push({ kind: 'space', from: 0, to: ncols - 1 }); continue; }
    if (/^(endhead|endfirsthead|endfoot|endlastfoot|morecmidrules)$/.test(kind)) continue;
    rules.push({ kind: kind === 'hline' ? 'hline' : kind, from: 0, to: ncols - 1 });
  }
  return { rules, rest: row.slice(i), rowColor };
}

function tableEnv(name, inner, ctx, whole) {
  let i = 0;
  const base = name.replace('*', '');
  if (base === 'tabular*' || name === 'tabular*' || base === 'tabularx' || base === 'tabulary' || name === 'longtable*') {
    if (name !== 'longtable*') { const w = readArg(inner, i); if (w) i = w.end; }
  }
  const o = readOpt(inner, i); if (o) i = o.end;
  if (base === 'tabu') { const t = /^\s*(to|spread)\s*[^{]*/.exec(inner.slice(i)); if (t) i += t[0].length; }
  const sp = readArg(inner, i);
  if (!sp) return keepLines(whole, `\\lxunsup{Table with a missing column specification}`);
  i = sp.end;
  const cols = parseColSpec(sp.text);
  if (!cols.length) return keepLines(whole, `\\lxunsup{Table with an empty column specification}`);
  const body = inner.slice(i);
  const headNl = nl(inner.slice(0, i));
  const tdef = { cols, rows: [], trailing: [], longtable: base === 'longtable', caption: null };
  const tIndex = ctx.tables.length;
  ctx.tables.push(tdef);
  let out = `\\lxtab{${tIndex}}{` + pad(headNl);
  const { parts } = splitTop(body, /^(\\\\(\*)?(\s*\[[^\]]*\])?|\\tabularnewline\b|\\endhead\b|\\endfirsthead\b|\\endfoot\b|\\endlastfoot\b)/);
  const occupied = new Array(cols.length).fill(0);
  parts.forEach((chunk, rIdx) => {
    // longtable captions live in a row of their own.
    let capText = null;
    chunk = chunk.replace(/\\caption\s*(\[[^\]]*\])?\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/, (_, __, t) => { capText = t; return ''; });
    if (capText != null && tdef.longtable) {
      const n = ++ctx.counters.table;
      tdef.caption = { label: `Table ${n}`, text: capText };
      chunk = stripLabels(chunk, ctx, String(n));
    }
    const { rules, rest, rowColor } = parseRules(chunk, cols.length);
    const isLast = rIdx === parts.length - 1;
    if (!rest.trim()) {
      if (isLast || capText != null) { (isLast ? tdef.trailing : (tdef.rows.length ? tdef.rows[tdef.rows.length - 1].after ||= [] : tdef.pre ||= [])).push(...rules); out += pad(nl(chunk)); return; }
      // A row with no content (e.g. "\\ \\") is still a row.
    }
    const cells = splitTop(rest, /^&/).parts;
    const row = { rules, cells: [], color: rowColor };
    let col = 0;
    let cellOut = '';
    for (const raw of cells) {
      let text = raw.trim();
      let span = 1, align = null, lb = null, rb = null, rowspan = 1, bg = null;
      const mc = /^\\multicolumn\s*/.exec(text);
      if (mc) {
        const a = readArg(text, mc[0].length); const b = a && readArg(text, a.end); const c = b && readArg(text, b.end);
        if (c) {
          span = Math.max(1, parseInt(a.text, 10) || 1);
          const sc = parseColSpec(b.text)[0];
          if (sc) { align = sc.align; lb = sc.lb; rb = sc.rb; }
          text = (c.text + text.slice(c.end)).trim();
        }
      }
      const mr = /^\\multirow\s*/.exec(text);
      if (mr) {
        let j = mr[0].length;
        const a = readArg(text, j); if (a) j = a.end;
        const o1 = readOpt(text, j); if (o1) j = o1.end;
        const w = readArg(text, j); if (w) j = w.end;
        const o2 = readOpt(text, j); if (o2) j = o2.end;
        const c = readArg(text, j);
        if (a && c) { rowspan = Math.max(1, parseInt(a.text, 10) || 1); text = (c.text + text.slice(c.end)).trim(); }
      }
      text = text.replace(/\\cellcolor\s*(\[[^\]]*\])?\s*\{([^}]*)\}/, (_, __, c) => { bg = c; return ''; });
      const skip = occupied[col] > 0;
      if (rowspan > 1) for (let k = col; k < col + span && k < cols.length; k++) occupied[k] = rowspan;
      const cell = { i: ctx.cellCount++, span, align, lb, rb, rowspan, col, skip, bg };
      row.cells.push(cell);
      // Blank lines inside a cell would end the paragraph: turn them into line breaks.
      const safe = text.replace(/\n\s*\n/g, ' \\newline ').replace(/\n/g, ' ');
      cellOut += `\\lxcell{${cell.i}}{${safe}}`;
      col += span;
    }
    for (let k = 0; k < cols.length; k++) if (occupied[k] > 0) occupied[k]--;
    tdef.rows.push(row);
    out += pad(nl(chunk.slice(0, chunk.length - rest.length))) + cellOut + pad(nl(rest));
  });
  out += '}';
  return keepLines(whole, out);
}

function floatEnv(name, inner, ctx, whole, rewrite) {
  let i = 0;
  const base = name.replace('*', '');
  if (base === 'wrapfigure' || base === 'wraptable') { const o = readOpt(inner, i); if (o) i = o.end; const a = readArg(inner, i); if (a) i = a.end; const o2 = readOpt(inner, i); if (o2) i = o2.end; const w = readArg(inner, i); if (w) i = w.end; }
  else { const o = readOpt(inner, i); if (o) i = o.end; }
  let body = inner.slice(i);
  const kind = /table/.test(base) ? 'table' : 'figure';
  const centered = /\\centering\b|\\begin\{center\}/.test(body);
  body = body.replace(/\\centering\b/g, '');
  // Number the caption and attach labels in this float to it.
  let num = null;
  body = body.replace(/\\caption\s*(?:\[[^\]]*\])?\s*\{/g, (m) => {
    num = String(++ctx.counters[kind]);
    return `\\lxcaption{${kind === 'table' ? 'Table' : 'Figure'} ${num}}{`;
  });
  body = stripLabels(body, ctx, num || '??');
  const env = centered ? 'center' : 'flushleft';
  return keepLines(whole, `\\begin{${env}}${rewrite(body)}\\end{${env}}`);
}

function bibEnv(inner, ctx, whole) {
  let i = 0;
  const a = readArg(inner, 0); if (a) i = a.end;
  let n = 0;
  const body = inner.slice(i).replace(/\\bibitem\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g, (_, lab, key) => {
    n++;
    const label = lab || String(n);
    ctx.bib.set(key.trim(), label);
    return `\\item[{[${label}]}]`;
  });
  return keepLines(whole, `\\section*{References}\\begin{itemize}${body}\\end{itemize}`);
}

function thmEnv(def, inner, ctx, whole) {
  const o = readOpt(inner, 0);
  const body = o ? inner.slice(o.end) : inner;
  let label = def.title;
  if (def.counter) {
    const c = def.counter;
    ctx.counters[`thm:${c}`] = (ctx.counters[`thm:${c}`] || 0) + 1;
    label += ` ${ctx.counters[`thm:${c}`]}`;
    const lm = /\\label\s*\{([^}]*)\}/.exec(body);
    if (lm) ctx.labels.set(lm[1].trim(), String(ctx.counters[`thm:${c}`]));
  }
  const clean = body.replace(/\\label\s*\{[^}]*\}/g, '');
  return keepLines(whole, `\\par\\noindent\\textbf{${label}${o ? ` (${o.text})` : ''}.} {\\itshape ${clean}\\par}`);
}

function userEnv(def, inner, whole) {
  let i = 0;
  const args = [];
  for (let k = 0; k < def.n; k++) {
    if (k === 0 && def.dflt != null) { const o = readOpt(inner, i); if (o) { args.push(o.text); i = o.end; } else args.push(def.dflt); continue; }
    const a = readArg(inner, i); if (!a) break;
    args.push(a.text); i = a.end;
  }
  return keepLines(whole, `${substArgs(def.begin, args)} ${inner.slice(i)} ${def.endCode}`);
}

function passEnvs(s, ctx) {
  const rewrite = (text) => {
    let out = '', i = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '\\') {
        if (text[i + 1] === '[' || text[i + 1] === '(') {
          const close = text[i + 1] === '[' ? '\\]' : '\\)';
          const e = text.indexOf(close, i + 2);
          if (e >= 0) { out += text.slice(i, e + 2); i = e + 2; continue; }
        }
        const m = /^\\begin\s*\{([a-zA-Z*@0-9]+)\}/.exec(text.slice(i, i + 60));
        if (m) {
          const name = m[1];
          const handled = MATH_ENVS.has(name) || TABLE_ENVS.has(name) || FLOAT_ENVS.has(name) || UNSUPPORTED_ENVS[name] || name === 'thebibliography' || name === 'minipage' || name === 'proof'
            || ctx.envs.has(name) || ctx.theorems.has(name) || ctx.unknownEnvs.has(name) || name === 'subequations' || name === 'landscape' || name === 'spacing' || name === 'singlespace' || name === 'onehalfspace' || name === 'doublespace' || name === 'adjustbox' || name === 'samepage' || name === 'list';
          if (handled) {
            const start = i + m[0].length;
            const e = findEnd(text, name, start);
            if (e < 0) { out += text.slice(i, start); i = start; continue; } // latex.js reports the missing \end
            const endTok = `\\end{${name}}`;
            const inner = text.slice(start, e);
            const whole = text.slice(i, e + endTok.length);
            let rep;
            if (MATH_ENVS.has(name)) rep = keepLines(whole, mathEnv(name, inner, ctx));
            else if (TABLE_ENVS.has(name)) rep = tableEnv(name, rewrite(inner), ctx, whole);
            else if (FLOAT_ENVS.has(name)) rep = floatEnv(name, inner, ctx, whole, rewrite);
            else if (UNSUPPORTED_ENVS[name]) { ctx.unsupportedEnvs.push({ name, line: lineAt(text, i) }); rep = keepLines(whole, `\\lxunsup{${UNSUPPORTED_ENVS[name]}}`); }
            else if (name === 'thebibliography') rep = bibEnv(rewrite(inner), ctx, whole);
            else if (ctx.theorems.has(name)) rep = thmEnv(ctx.theorems.get(name), rewrite(inner), ctx, whole);
            else if (ctx.envs.has(name)) rep = rewrite(userEnv(ctx.envs.get(name), inner, whole));
            else if (name === 'proof') { const o = readOpt(inner, 0); rep = keepLines(whole, `\\par\\noindent\\textit{${o ? o.text : 'Proof'}.} ${rewrite(o ? inner.slice(o.end) : inner)} \\hfill\\lxqed\\par`); }
            else if (name === 'minipage') {
              let j = 0; for (let k = 0; k < 3; k++) { const o = readOpt(inner, j); if (o) j = o.end; else break; }
              const w = readArg(inner, j); if (w) j = w.end;
              rep = keepLines(whole, `\\par ${rewrite(inner.slice(j))}\\par `);
            } else if (name === 'adjustbox' || name === 'list') { const a = readArg(inner, 0); const b = name === 'list' && a ? readArg(inner, a.end) : null; rep = keepLines(whole, rewrite(inner.slice((b || a)?.end || 0))); }
            else rep = keepLines(whole, rewrite(inner)); // subequations, landscape, spacing, unknown envs: keep content
            out += rep;
            i = e + endTok.length;
            continue;
          }
          // Lists: drop enumitem-style options that latex.js can't parse.
          if (/^(itemize|enumerate|description)$/.test(name)) {
            const o = readOpt(text, i + m[0].length);
            if (o && !text.slice(i + m[0].length, o.end).includes('\n')) { out += m[0]; i = o.end; continue; }
          }
        }
        out += text.slice(i, i + 2); i += 2; continue;
      }
      if (c === '$') {
        const dbl = text[i + 1] === '$';
        const close = dbl ? '$$' : '$';
        let e = i + close.length;
        while (e < text.length) { if (text[e] === '\\') { e += 2; continue; } if (text.startsWith(close, e)) break; e++; }
        if (e < text.length) { out += text.slice(i, e + close.length); i = e + close.length; continue; }
      }
      out += c; i++;
    }
    return out;
  };
  return rewrite(s);
}

/* ------------------------------------------------------------------ */
/* Pass 5: inline commands                                             */
/* ------------------------------------------------------------------ */

const OLD_FONTS = { bf: 'bfseries', it: 'itshape', tt: 'ttfamily', sc: 'scshape', sf: 'sffamily', rm: 'rmfamily', sl: 'slshape' };

function stripCommands(t, ctx) {
  STRIP_RE.lastIndex = 0;
  let out = '', last = 0, m;
  while ((m = STRIP_RE.exec(t))) {
    const name = m[1];
    let i = m.index + m[0].length;
    const n = STRIP_CMDS[name];
    for (let k = 0; k < n; k++) {
      const o = readOpt(t, i); if (o) i = o.end;
      const a = readArg(t, i); if (!a) break; i = a.end;
    }
    if (name === 'geometry' || name === 'newgeometry') parseGeometryOpts(t.slice(m.index + m[0].length).replace(/^\s*\{([^}]*)\}[\s\S]*$/, '$1'), ctx);
    if (name === 'input' || name === 'include') ctx.notices.push({ kind: 'warn', text: `\\${name} on line ${lineAt(t, m.index)} was skipped: other files can't be read. Paste their content into this document instead.` });
    if (name === 'setcounter') { STRIP_RE.lastIndex = i; continue; } // latex.js handles \setcounter itself
    const whole = t.slice(m.index, i);
    out += t.slice(last, m.index) + keepLines(whole, '');
    last = i;
    STRIP_RE.lastIndex = i;
  }
  return out + t.slice(last);
}

function passInline(s, ctx) {
  return mapOutsideMath(s, (t) => {
    t = stripCommands(t, ctx);
    t = t.replace(/\\(bf|it|tt|sc|sf|rm|sl)(?![a-zA-Z@])/g, (_, f) => `\\${OLD_FONTS[f]}`);
    t = t.replace(/\\,/g, ' ').replace(/\\[;:>]/g, ' ').replace(/\\!/g, '').replace(/\\\//g, '');
    t = t.replace(/\\(?:cite|citep|citet|parencite|textcite|autocite)\s*(?:\[([^\]]*)\])?\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g, (_, o1, o2, keys) => {
      const labels = keys.split(',').map((k) => ctx.bib.get(k.trim()) || '?');
      if (labels.includes('?')) ctx.missingCites = true;
      const post = o2 != null ? o2 : o1;
      return `[${labels.join(', ')}${post ? `, ${post}` : ''}]`;
    });
    t = t.replace(/\\(bibliography|addbibresource|printbibliography)\s*(?:\[[^\]]*\])?\s*(\{[^}]*\})?/g, (whole, cmd) => {
      ctx.notices.push({ kind: 'warn', text: `\\${cmd} needs BibTeX/biblatex, which can't run in the browser. List references with \\begin{thebibliography} instead.` });
      return keepLines(whole, '');
    });
    t = t.replace(/\\eqref\s*\{([^}]*)\}/g, (_, k) => `(${ctx.labels.get(k.trim()) ?? '??'})`);
    t = t.replace(/\\(ref|autoref|cref|Cref|pageref|nameref)\s*\{([^}]*)\}/g, (whole, cmd, k) => {
      const key = k.trim();
      if (cmd === 'pageref') return '??';
      if (ctx.labels.has(key)) return ctx.labels.get(key);
      return cmd === 'ref' ? whole : `\\ref{${key}}`;
    });
    t = t.replace(/\\\\\*/g, '\\\\');
    t = t.replace(/\\(hspace|vspace)\*/g, '\\$1');
    t = t.replace(/\\(hfil|hss)(?![a-zA-Z@])/g, '\\hfill');
    t = t.replace(/\\(clearpage|cleardoublepage|newpage|pagebreak)(?![a-zA-Z@])(\[\d\])?/g, '\\lxnewpage{}');
    return t;
  });
}

/** \resizebox{w}{h}{X}, \scalebox{s}{X}, \rotatebox{a}{X}, \adjustbox{k}{X}: keep only X. */
function passUnwrap(s) {
  const re = /\\(resizebox|scalebox|rotatebox|adjustbox|reflectbox)\*?(?![a-zA-Z@])/g;
  let out = '', last = 0, m;
  while ((m = re.exec(s))) {
    let i = m.index + m[0].length;
    const n = { resizebox: 2, scalebox: 1, rotatebox: 1, adjustbox: 1, reflectbox: 0 }[m[1]];
    let ok = true;
    for (let k = 0; k < n; k++) { const o = readOpt(s, i); if (o) i = o.end; const a = readArg(s, i); if (!a) { ok = false; break; } i = a.end; }
    const o = readOpt(s, i); if (o) i = o.end;
    const c = ok && readArg(s, i);
    if (!c) continue;
    const whole = s.slice(m.index, c.end);
    out += s.slice(last, m.index) + keepLines(whole, c.text);
    last = c.end;
    re.lastIndex = c.end;
  }
  return out + s.slice(last);
}

/** Apply \color{c} declarations to the rest of their group. */
function passColor(s) {
  return mapOutsideMath(s, (t) => {
    let guard = 0;
    for (;;) {
      const m = /\\color\s*(\[[^\]]*\])?\s*\{([^}]*)\}/.exec(t);
      if (!m || guard++ > 200) break;
      const start = m.index + m[0].length;
      // Find the end of the enclosing group.
      let d = 0, k = start;
      for (; k < t.length; k++) {
        const c = t[k];
        if (c === '\\') { if (t.startsWith('\\end{', k) && d === 0) break; k++; continue; }
        if (c === '{') d++;
        else if (c === '}') { if (d === 0) break; d--; }
      }
      const rest = t.slice(start, k);
      const model = m[1] ? m[1].slice(1, -1) : '';
      const col = model ? `${model}:${m[2]}` : m[2];
      if (/\n\s*\n|\\par\b|\\begin\{|\\section|\\item/.test(rest)) {
        // Spans paragraphs: apply per paragraph is too complex; colour until the end of this paragraph.
        const p = rest.search(/\n\s*\n|\\par\b|\\begin\{|\\end\{|\\section|\\item/);
        t = t.slice(0, m.index) + `\\textcolor{${col}}{${rest.slice(0, p)}}` + rest.slice(p) + t.slice(k);
      } else {
        t = t.slice(0, m.index) + `\\textcolor{${col}}{${rest}}` + t.slice(k);
      }
    }
    return t;
  });
}

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

export function newContext() {
  return {
    verbs: [], tables: [], cellCount: 0, macros: new Map(), envs: new Map(), theorems: new Map(), colors: new Map(), labels: new Map(), bib: new Map(),
    counters: { equation: 0, table: 0, figure: 0 }, notices: [], errors: [], unsupportedPkgs: [], ignoredPkgs: [], unsupportedEnvs: [],
    unknownEnvs: new Set(), paper: null, landscape: false, geometry: {}, docClass: 'article', cssClass: 'article', missingCites: false,
  };
}

/**
 * Rewrite LaTeX source for latex.js. Returns { text, ctx }. Line numbers are preserved.
 * `unknownEnvs` (Set) lists environments to unwrap (found unknown on a previous attempt).
 */
export function preprocess(src, { unknownEnvs } = {}) {
  const ctx = newContext();
  if (unknownEnvs) ctx.unknownEnvs = new Set(unknownEnvs);
  let s = String(src).replace(/\r\n?/g, '\n').replace(/^﻿/, '').replace(/\t/g, '  ');
  s = passComments(s, ctx);
  s = passDefinitions(s, ctx);
  s = expandMacros(s, ctx);
  // Pre-scan the bibliography so \cite works before thebibliography appears.
  for (const m of s.matchAll(/\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}/g)) {
    let n = 0;
    for (const b of m[0].matchAll(/\\bibitem\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g)) { n++; ctx.bib.set(b[2].trim(), b[1] || String(n)); }
  }
  s = passPreamble(s, ctx);
  // Make fragments (no \documentclass / \begin{document}) render too, without shifting lines.
  const hasClass = /\\documentclass/.test(s);
  const hasBegin = /\\begin\{document\}/.test(s);
  if (!hasBegin) {
    s = `${hasClass ? '' : '\\documentclass{article}'}${hasClass ? s.replace(/(\\documentclass[^\n]*)/, '$1\\begin{document}') : `\\begin{document}${s}`}\n\\end{document}`;
  } else if (!hasClass) {
    s = `\\documentclass{article}${s}`;
  }
  // Pre-number labels in floats/equations in a first pass so forward \ref works: run envs, then inline.
  s = passUnwrap(s);
  s = passEnvs(s, ctx);
  s = passInline(s, ctx);
  s = passColor(s);
  // Content after \end{document} is ignored by LaTeX.
  const endDoc = s.indexOf('\\end{document}');
  if (endDoc >= 0) s = s.slice(0, endDoc + '\\end{document}'.length) + pad(nl(s.slice(endDoc)));
  return { text: s, ctx };
}
