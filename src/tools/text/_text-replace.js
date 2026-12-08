// Find & replace engine (pure). Rules run in sequence; each rule: { find, replace, regex, matchCase, wholeWord, dotAll, enabled }.

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Turn \n \t \r \\ \xHH \u{...} in a replacement into real characters ($1, $<name>, $& stay for regex mode). */
export function unescapeReplacement(s) {
  return String(s ?? '').replace(/\\(n|t|r|\\|x[0-9a-fA-F]{2}|u\{[0-9a-fA-F]{1,6}\}|u[0-9a-fA-F]{4})/g, (m, c) => {
    if (c === 'n') return '\n'; if (c === 't') return '\t'; if (c === 'r') return '\r'; if (c === '\\') return '\\';
    const hex = c.replace(/^[xu]\{?|\}$/g, '');
    return String.fromCodePoint(parseInt(hex, 16));
  });
}

/** Build the RegExp for a rule. Throws a readable error for invalid patterns. */
export function buildRegex(rule) {
  if (!rule.find) return null;
  let src = rule.regex ? rule.find : escapeRe(unescapeReplacement(rule.find));
  if (rule.wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  const flags = `gm${rule.matchCase ? '' : 'i'}${rule.dotAll ? 's' : ''}`;
  try { return new RegExp(src, `${flags}u`); } catch (e1) {
    // Some everyday patterns (e.g. "\-") are only valid without the Unicode flag.
    if (rule.wholeWord) throw new Error(`Invalid pattern: ${e1.message.replace(/^Invalid regular expression: /, '')}`);
    try { return new RegExp(src, flags); } catch (e2) { throw new Error(`Invalid pattern: ${e2.message.replace(/^Invalid regular expression: /, '')}`); }
  }
}

/** Apply all enabled rules in order. Returns { text, counts: number[] (per rule), total }. */
export function applyRules(text, rules) {
  const counts = [];
  let total = 0;
  let out = text;
  for (const r of rules) {
    if (r.enabled === false || !r.find) { counts.push(0); continue; }
    const re = buildRegex(r);
    let n = 0;
    if (r.regex) {
      const repl = unescapeReplacement(r.replace);
      // Count first (cheap), then let the engine expand $1 / $<name> / $& itself.
      out = out.replace(re, (...a) => { n++; return a[0]; });
      re.lastIndex = 0;
      if (n) out = out.replace(re, repl);
    } else {
      const repl = unescapeReplacement(r.replace);
      out = out.replace(re, () => { n++; return repl; });
    }
    counts.push(n); total += n;
  }
  return { text: out, counts, total };
}

/** Match positions of one rule for the preview. Returns { ranges: [[start,end]...] (≤ limit), count }. */
export function findMatches(text, rule, limit = 2000) {
  const re = buildRegex(rule);
  const ranges = []; let count = 0;
  if (!re) return { ranges, count };
  let m;
  while ((m = re.exec(text))) {
    if (m[0] === '') { re.lastIndex += text.codePointAt(re.lastIndex) > 0xffff ? 2 : 1; if (re.lastIndex > text.length) break; continue; }
    count++;
    if (ranges.length < limit) ranges.push([m.index, m.index + m[0].length]);
  }
  return { ranges, count };
}
