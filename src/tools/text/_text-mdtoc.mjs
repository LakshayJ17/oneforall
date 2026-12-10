// Markdown table of contents and link extraction (no DOM). Unit tested in Node.

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** Mark which lines are inside fenced code blocks (fence lines included). */
export function codeLines(lines) {
  const inCode = new Array(lines.length).fill(false);
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(FENCE);
    if (open) {
      inCode[i] = true;
      if (m && m[1][0] === open[0] && m[1].length >= open.length && !m[2].trim()) open = null;
    } else if (m && !(m[1][0] === '`' && m[2].includes('`'))) { open = m[1]; inCode[i] = true; }
  }
  return inCode;
}

/** Heading text as GitHub shows it: links, images, emphasis, inline code ticks and HTML tags reduced to text. */
export function plainHeading(s) {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(\*|_)(.+?)\1/g, '$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1')
    .trim();
}

/** github-slugger rules: lowercase, drop punctuation and symbols (keep letters, marks, numbers, _ and -), each space becomes -. */
export function slugBase(text) {
  return plainHeading(text).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-');
}
export function slugger() {
  const seen = new Map();
  return (text) => {
    const base = slugBase(text);
    let slug = base;
    if (seen.has(base)) { let n = seen.get(base); do { n++; slug = `${base}-${n}`; } while (seen.has(slug)); seen.set(base, n); }
    seen.set(slug, seen.get(slug) || 0);
    return slug;
  };
}

/** Find ATX and setext headings outside code blocks. Returns [{ level, text, line, slug }]. */
export function headings(md) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const code = codeLines(lines);
  const slug = slugger();
  const out = [];
  let para = []; let paraStart = -1; let inComment = false;
  const endPara = () => { para = []; paraStart = -1; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (code[i]) { endPara(); continue; }
    if (inComment) { if (l.includes('-->')) inComment = false; endPara(); continue; }
    if (/^ {0,3}<!--/.test(l) && !l.includes('-->')) { inComment = true; endPara(); continue; }
    if (!l.trim()) { endPara(); continue; }
    const atx = l.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/);
    if (atx) { const t = (atx[2] || '').replace(/^#+$/, '').trim(); if (t) out.push({ level: atx[1].length, text: t, line: i + 1 }); endPara(); continue; }
    const st = l.match(/^ {0,3}(=+|-+)[ \t]*$/);
    if (st && para.length) { out.push({ level: st[1][0] === '=' ? 1 : 2, text: para.join(' ').trim(), line: paraStart + 1 }); endPara(); continue; }
    if (/^ {0,3}(?:[-*_][ \t]*){3,}$/.test(l)) { endPara(); continue; } // thematic break
    if (/^ {0,3}(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)|^ {0,3}>|^ {0,3}\|/.test(l) || (!para.length && /^( {4}|\t)/.test(l))) { endPara(); continue; }
    if (!para.length) paraStart = i;
    para.push(l.trim());
  }
  for (const hd of out) hd.slug = slug(hd.text);
  return out;
}

/**
 * Build the TOC list. opts: { minLevel (1), maxLevel (6), includeH1 (false), bullet ('-' | '*' | '1.'), indent (2 | 4) }
 */
export function buildToc(md, opts = {}) {
  const o = { minLevel: 1, maxLevel: 6, includeH1: false, bullet: '-', indent: 2, ...opts };
  const all = headings(md);
  const list = all.filter((x) => x.level >= o.minLevel && x.level <= o.maxLevel && (o.includeH1 || x.level > 1));
  if (!list.length) return { toc: '', items: [], headings: all };
  const top = Math.min(...list.map((x) => x.level));
  const ordered = o.bullet === '1.';
  const step = ordered ? Math.max(3, o.indent) : o.indent; // ordered items need at least 3 spaces to nest
  const counters = [];
  let prev = -1;
  const items = list.map((x) => {
    let depth = x.level - top;
    if (depth > prev + 1) depth = prev + 1; // a skipped level (H2 then H4) nests one step only
    prev = depth;
    counters.length = depth + 1; counters[depth] = (counters[depth] || 0) + 1;
    const marker = ordered ? `${counters[depth]}.` : o.bullet;
    const label = plainHeading(x.text).replace(/([[\]])/g, '\\$1');
    return { ...x, depth, md: `${' '.repeat(step * depth)}${marker} [${label}](#${x.slug})` };
  });
  return { toc: items.map((x) => x.md).join('\n'), items, headings: all };
}

const START = /^[ \t]*<!--\s*toc\s*-->[ \t]*$/i;
const STOP = /^[ \t]*<!--\s*(?:tocstop|\/toc)\s*-->[ \t]*$/i;

/**
 * Insert the TOC. where: 'markers' (between <!-- toc --> and <!-- tocstop --> or <!-- /toc -->) or 'top' (after a leading H1 title).
 * Returns { doc, placed: 'markers' | 'marker-open' | 'top' | 'top-fallback' }
 */
export function insertToc(md, toc, where = 'markers') {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const code = codeLines(lines);
  const s = lines.findIndex((l, i) => !code[i] && START.test(l));
  if (s >= 0) {
    const e = lines.findIndex((l, i) => i > s && !code[i] && STOP.test(l));
    const block = ['', toc, ''];
    if (e >= 0) { lines.splice(s + 1, e - s - 1, ...block); return { doc: lines.join('\n'), placed: 'markers' }; }
    lines.splice(s + 1, 0, ...block, '<!-- tocstop -->');
    return { doc: lines.join('\n'), placed: 'marker-open' };
  }
  const blockLines = ['<!-- toc -->', '', toc, '', '<!-- tocstop -->'];
  let at = 0;
  while (at < lines.length && !lines[at].trim()) at++;
  if (at < lines.length && /^ {0,3}#[ \t]/.test(lines[at])) at++;
  else if (at + 1 < lines.length && lines[at].trim() && /^ {0,3}=+[ \t]*$/.test(lines[at + 1])) at += 2;
  else at = 0;
  const ins = at === 0 ? [...blockLines, ''] : ['', ...blockLines];
  lines.splice(at, 0, ...ins);
  return { doc: lines.join('\n').replace(/\n{3,}(<!-- toc -->)/, '\n\n$1').replace(/(<!-- tocstop -->)\n{3,}/, '$1\n\n'), placed: where === 'markers' ? 'top-fallback' : 'top' };
}

/** All links: inline [text](url), images, <autolinks>, reference-style and bare URLs. Skips code. Returns [{ type, text, url, line }]. */
export function extractLinks(md) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const code = codeLines(lines);
  const defs = new Map(); const out = [];
  lines.forEach((l, i) => {
    if (code[i]) return;
    const d = l.match(/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?(?:\s+["'(](.*)["')])?\s*$/);
    if (d) defs.set(d[1].toLowerCase().replace(/\s+/g, ' '), { url: d[2], line: i + 1, label: d[1] });
  });
  const used = new Set();
  lines.forEach((raw, i) => {
    if (code[i] || /^ {0,3}\[[^\]]+\]:\s*\S/.test(raw)) return;
    const l = raw.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length)); // ignore inline code
    const taken = [];
    const add = (type, text, url, start, end) => { taken.push([start, end]); out.push({ type, text, url, line: i + 1 }); };
    const free = (a, b) => !taken.some(([s, e]) => a < e && s < b);
    let m;
    const inl = /(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^\s)>]*(?:\([^)\s]*\)[^\s)>]*)*)>?(?:\s+["'(][^)]*["')])?\s*\)/g;
    while ((m = inl.exec(l))) add(m[1] ? 'image' : 'inline', m[2].replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').trim(), m[3], m.index, m.index + m[0].length);
    const ref = /(!?)\[([^\]]+)\](?:\[([^\]]*)\])?/g;
    while ((m = ref.exec(l))) {
      if (!free(m.index, m.index + m[0].length) || l[m.index + m[0].length] === '(' || l[m.index + m[0].length] === ':') continue;
      const key = (m[3] || m[2]).toLowerCase().replace(/\s+/g, ' ');
      const d = defs.get(key);
      if (d) { used.add(key); add(m[1] ? 'image' : 'reference', m[2], d.url, m.index, m.index + m[0].length); }
    }
    const auto = /<((?:https?|ftp):\/\/[^\s>]+|mailto:[^\s>]+|[^\s@<>]+@[^\s@<>]+\.[a-z]{2,})>/gi;
    while ((m = auto.exec(l))) if (free(m.index, m.index + m[0].length)) add('autolink', m[1], m[1], m.index, m.index + m[0].length);
    const bare = /(?<![\w/(<"'=])https?:\/\/[^\s<>()[\]]+/gi;
    while ((m = bare.exec(l))) if (free(m.index, m.index + m[0].length)) { const u = m[0].replace(/[.,;:!?'"*]+$/, ''); add('bare', u, u, m.index, m.index + u.length); }
  });
  for (const [k, d] of defs) if (!used.has(k)) out.push({ type: 'definition', text: d.label, url: d.url, line: d.line });
  return out.sort((a, b) => a.line - b.line);
}
