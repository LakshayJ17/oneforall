// Small, careful minifiers for CSS, HTML and JSON (string/comment aware).

/** Minify CSS: removes comments (keeps /*! ... *\/), collapses whitespace, never touches strings or url(...) contents. */
export function minifyCSS(css) {
  let out = '';
  let i = 0;
  const n = css.length;
  let pendingSpace = false;
  let parenDepth = 0;
  const noSpaceAround = new Set(['{', '}', ';', ',']);
  const noSpaceBefore = new Set([')']);
  const noSpaceAfter = new Set(['(', ':']);
  const push = (s) => {
    if (pendingSpace && out.length) {
      const prev = out[out.length - 1];
      const first = s[0];
      const drop = noSpaceAround.has(prev) || noSpaceAround.has(first) || noSpaceAfter.has(prev) || noSpaceBefore.has(first)
        || (first === '!' && false);
      if (!drop) out += ' ';
    }
    pendingSpace = false;
    out += s;
  };
  while (i < n) {
    const c = css[i];
    // Comments
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      if (css[i + 2] === '!') push(css.slice(i, stop));
      else pendingSpace = pendingSpace || out.length > 0;
      i = stop;
      continue;
    }
    // Strings
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && css[j] !== c) { if (css[j] === '\\') j++; else if (css[j] === '\n') break; j++; }
      push(css.slice(i, Math.min(n, j + 1)));
      i = j + 1;
      continue;
    }
    // url( unquoted ) - copy verbatim
    if ((c === 'u' || c === 'U') && /^url\(/i.test(css.slice(i, i + 4))) {
      let j = i + 4;
      while (j < n && /\s/.test(css[j])) j++;
      if (css[j] !== '"' && css[j] !== "'") {
        const end = css.indexOf(')', j);
        const stop = end === -1 ? n : end + 1;
        push(`url(${css.slice(j, stop - 1).trim()})`);
        i = stop;
        continue;
      }
    }
    if (/\s/.test(c)) { pendingSpace = true; i++; continue; }
    if (c === ':' && pendingSpace) {
      // "margin : 0" → "margin:0", but keep "a :hover" (a selector, followed by '{' before any ';' or '}').
      const rest = css.slice(i);
      const k = rest.search(/[{;}]/);
      if (k === -1 || rest[k] !== '{') pendingSpace = false;
    }
    if (c === '(') parenDepth++;
    if (c === ')') parenDepth = Math.max(0, parenDepth - 1);
    if (c === '}' && out.endsWith(';')) out = out.slice(0, -1);
    // Inside selectors a space before ':' is meaningful ("a :hover"), so only strip after ':' - handled by noSpaceAfter.
    push(c);
    i++;
  }
  return out.replace(/;}/g, '}').trim();
}

const RAW_TAGS = ['pre', 'textarea', 'script', 'style'];
const BLOCK = new Set('html head body title meta link base style script noscript div p ul ol li dl dt dd table thead tbody tfoot tr td th caption colgroup col section article aside header footer nav main figure figcaption form fieldset legend h1 h2 h3 h4 h5 h6 hr br blockquote address details summary option optgroup select iframe video audio source track canvas svg template'.split(' '));

/**
 * Minify HTML: removes comments (keeps IE conditionals), collapses whitespace in text,
 * trims whitespace next to block-level tags. <pre>/<textarea> are kept verbatim; <style> is CSS-minified;
 * <script> is passed to minifyScript (async) if given, else kept.
 */
export async function minifyHTML(html, { minifyScript } = {}) {
  const parts = [];
  const re = /<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
  let last = 0;
  let m;
  while ((m = re.exec(html))) {
    parts.push({ text: html.slice(last, m.index) });
    parts.push({ raw: m[0], tag: m[1].toLowerCase() });
    last = re.lastIndex;
  }
  parts.push({ text: html.slice(last) });
  let out = '';
  const isRawBlock = (q) => q && q.tag && q.tag !== 'textarea';
  for (let pi = 0; pi < parts.length; pi++) {
    const p = parts[pi];
    if (p.text != null) {
      if (isRawBlock(parts[pi - 1])) p.text = p.text.replace(/^\s+/, '');
      if (isRawBlock(parts[pi + 1])) p.text = p.text.replace(/\s+$/, '');
      let t = p.text.replace(/<!--(?!\[if|<!|\s*\[endif)[\s\S]*?-->/g, '');
      // Collapse whitespace in text and between attributes, but keep quoted attribute values exactly as written
      // (title="a  b", data-* JSON, srcset with newlines, inline handlers).
      t = t.replace(/<[a-zA-Z!\/][^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>|[^<]+|</g, (seg) => (seg[0] === '<' && seg.length > 1 ? collapseTag(seg) : seg.replace(/\s+/g, ' ')));
      // Drop whitespace on both sides of block-level tags (lookahead, so a neighbouring inline tag can't swallow it).
      t = t.replace(/\s+(?=<\/?([a-zA-Z][\w:-]*))/g, (sp, name) => (BLOCK.has(name.toLowerCase()) ? '' : sp));
      t = t.replace(/(<\/?([a-zA-Z][\w:-]*)(?:[^>"']|"[^"]*"|'[^']*')*>)\s+/g, (all, tag, name) => (BLOCK.has(name.toLowerCase()) ? tag : all));
      t = t.replace(/\s*(<!DOCTYPE[^>]*>)\s*/i, '$1');
      out += t;
    } else if (p.tag === 'style') {
      const mm = /^(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)$/i.exec(p.raw);
      out += mm ? mm[1] + minifyCSS(mm[2]) + mm[3] : p.raw;
    } else if (p.tag === 'script' && minifyScript) {
      const mm = /^(<script\b([^>]*)>)([\s\S]*?)(<\/script\s*>)$/i.exec(p.raw);
      const type = mm && /type\s*=\s*["']?([^"'\s>]+)/i.exec(mm[2]);
      const isJs = mm && !/\bsrc\s*=/i.test(mm[2]) && (!type || /^(text|application)\/(javascript|ecmascript)$|^module$/i.test(type[1]));
      if (isJs && mm[3].trim()) {
        try { out += mm[1] + (await minifyScript(mm[3], type && /module/i.test(type[1]))) + mm[4]; } catch { out += p.raw; }
      } else out += p.raw;
    } else out += p.raw;
  }
  return out.trim();
}

/** Collapse runs of whitespace inside a tag, outside quoted attribute values. */
function collapseTag(tag) {
  let out = '';
  let q = '';
  for (let i = 0; i < tag.length; i++) {
    const c = tag[i];
    if (q) { out += c; if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") { q = c; out += c; continue; }
    if (/\s/.test(c)) { if (!/\s$/.test(out)) out += ' '; continue; }
    out += c;
  }
  return out.replace(/\s+(\/?>)$/, '$1');
}

/** Remove insignificant whitespace from JSON without re-parsing numbers (keeps big numbers exact). Throws if invalid. */
export function minifyJSON(text) {
  JSON.parse(text); // validate
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') { if (text[j] === '\\') j++; j++; }
      out += text.slice(i, j + 1);
      i = j;
    } else if (c !== ' ' && c !== '\n' && c !== '\r' && c !== '\t') out += c;
  }
  return out;
}
