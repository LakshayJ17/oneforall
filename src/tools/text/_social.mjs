// Pure logic for the social media text tools (no DOM): platform character counting, SMS segments,
// thread splitting and caption formatting. Unit tested in Node.

const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const sentSeg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'sentence' }) : null;

/** Grapheme clusters with their offsets: [{ s, i }]. */
export function graphemes(text) {
  if (seg) return [...seg.segment(text)].map((g) => ({ s: g.segment, i: g.index }));
  const out = []; let i = 0;
  for (const ch of text) { out.push({ s: ch, i }); i += ch.length; }
  return out;
}
export const graphemeCount = (text) => { if (!seg) return [...text].length; let n = 0; for (const _ of seg.segment(text)) n++; return n; };

/* ------------------------------ URLs ------------------------------ */

const GTLD = 'com|net|org|io|co|dev|app|ai|me|info|biz|edu|gov|xyz|tv|ly|gg|so|sh|to|tech|blog|site|online|store|shop|news|page|link|live|life|world|club|design|studio|cloud|social';
// With a scheme: anything up to whitespace. Without: domain with a common TLD, or a two-letter country TLD followed by a path.
const URL_RE = new RegExp(String.raw`(?<![\p{L}\p{N}@._/-])(?:https?:\/\/[^\s<>"]+|(?:www\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:(?:${GTLD})(?![\p{L}\p{N}-])(?:[/?#][^\s<>"]*)?|[a-z]{2}(?![\p{L}\p{N}-])[/?#][^\s<>"]*))`, 'giu');

/** URL ranges in text: [{ start, end, url }]. Trailing punctuation is not part of the URL; brackets are kept when balanced. */
export function findUrls(text) {
  const out = [];
  URL_RE.lastIndex = 0;
  let m;
  while ((m = URL_RE.exec(text))) {
    let u = m[0];
    for (;;) {
      const last = u[u.length - 1];
      if (/[.,;:!?'"*]/.test(last)) { u = u.slice(0, -1); continue; }
      if (last === ')' && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) { u = u.slice(0, -1); continue; }
      if (last === ']' && (u.match(/\[/g) || []).length < (u.match(/\]/g) || []).length) { u = u.slice(0, -1); continue; }
      break;
    }
    if (/^https?:\/\/$/i.test(u) || u.length < 4) continue;
    out.push({ start: m.index, end: m.index + u.length, url: u });
  }
  return out;
}
export const isUrl = (word) => { const u = findUrls(word); return u.length === 1 && u[0].start === 0 && u[0].end >= word.replace(/[.,;:!?)'"\]]+$/, '').length; };

/* ------------------------------ counting units ------------------------------ */
// Each counter turns text into units [{ start, end, w }]; the count is the sum of w. Units make it easy to find
// where a limit cuts the text.

const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
const isEmoji = (g) => EMOJI_RE.test(g) && (/[\u{1F000}-\u{1FFFF}]|\uFE0F|\u20E3/u.test(g) || [...g].some((c) => c.codePointAt(0) > 0x2000));
function xWeight(cp) {
  return (cp <= 0x10FF || (cp >= 0x2000 && cp <= 0x200D) || (cp >= 0x2010 && cp <= 0x201F) || (cp >= 0x2032 && cp <= 0x2037)) ? 1 : 2;
}

function walk(text, specials, unitOf) {
  // specials: sorted [{ start, end, w }] taken as single units; everything else is split into graphemes.
  const units = []; let pos = 0;
  const plain = (a, b) => { for (const g of graphemes(text.slice(a, b))) units.push({ start: a + g.i, end: a + g.i + g.s.length, w: unitOf(g.s) }); };
  for (const s of specials) { plain(pos, s.start); units.push(s); pos = s.end; }
  plain(pos, text.length);
  return units;
}

const COUNTERS = {
  // X (Twitter): twitter-text v3 weights; URLs count 23; an emoji sequence counts 2.
  x: (text) => walk(text, findUrls(text).map((u) => ({ start: u.start, end: u.end, w: 23, url: true })),
    (g) => (isEmoji(g) ? 2 : [...g].reduce((a, c) => a + xWeight(c.codePointAt(0)), 0))),
  // Mastodon: graphemes, every URL counts 23, a remote mention counts only its @username part.
  mastodon: (text) => {
    const sp = findUrls(text).map((u) => ({ start: u.start, end: u.end, w: 23, url: true }));
    const re = /(?<![\p{L}\p{N}_@])(@[A-Za-z0-9_]+)(@[a-z0-9.-]+\.[a-z]{2,})/giu; let m;
    while ((m = re.exec(text))) { const s = m.index; const e = s + m[0].length; if (!sp.some((u) => s < u.end && u.start < e)) sp.push({ start: s, end: e, w: graphemeCount(m[1]) }); }
    sp.sort((a, b) => a.start - b.start);
    return walk(text, sp, () => 1);
  },
  graphemes: (text) => walk(text, [], () => 1),
};
export function units(text, counter = 'graphemes') { return (COUNTERS[counter] || COUNTERS.graphemes)(counter === 'x' ? text.normalize('NFC') : text); }
export function countText(text, counter = 'graphemes') {
  if (counter === 'graphemes') return graphemeCount(text);
  let n = 0; for (const u of units(text, counter)) n += u.w; return n;
}
/** X weighted length (280 is the limit for a standard post). */
export const xLength = (text) => countText(text, 'x');
/** String index where the text stops fitting in `limit` (text.length when it all fits). */
export function cutIndex(text, limit, counter = 'graphemes') {
  const t = counter === 'x' ? text.normalize('NFC') : text;
  let n = 0;
  for (const u of units(t, counter)) { if (n + u.w > limit) return u.start; n += u.w; }
  return t.length;
}

/* ------------------------------ SMS ------------------------------ */

const GSM_BASIC = '@\u00A3$\u00A5\u00E8\u00E9\u00F9\u00EC\u00F2\u00C7\n\u00D8\u00F8\r\u00C5\u00E5\u0394_\u03A6\u0393\u039B\u03A9\u03A0\u03A8\u03A3\u0398\u039E\u00C6\u00E6\u00DF\u00C9 !"#\u00A4%&\'()*+,-./0123456789:;<=>?\u00A1ABCDEFGHIJKLMNOPQRSTUVWXYZ\u00C4\u00D6\u00D1\u00DC\u00A7\u00BFabcdefghijklmnopqrstuvwxyz\u00E4\u00F6\u00F1\u00FC\u00E0';
const GSM_EXT = '^{}\\[~]|\u20AC\f';
const BASIC = new Set(GSM_BASIC); const EXT = new Set(GSM_EXT);

/**
 * SMS length: GSM-7 when every character is in the GSM 03.38 alphabet (extension characters such as { } [ ] ~ \ | ^ and the euro sign take 2),
 * otherwise UCS-2 (UTF-16 code units). Long messages are split into parts of 153 / 67, never splitting an escape pair or a surrogate pair.
 */
export function smsInfo(text) {
  const chars = [...text];
  const nonGsm = chars.filter((c) => !BASIC.has(c) && !EXT.has(c));
  const gsm = nonGsm.length === 0;
  const sizes = gsm ? chars.map((c) => (EXT.has(c) ? 2 : 1)) : chars.map((c) => c.length);
  const total = sizes.reduce((a, b) => a + b, 0);
  const single = gsm ? 160 : 70; const part = gsm ? 153 : 67;
  let segments = 0; const cuts = [];
  if (total === 0) segments = 0;
  else if (total <= single) segments = 1;
  else {
    let used = 0; segments = 1; let idx = 0;
    for (let i = 0; i < chars.length; i++) {
      if (used + sizes[i] > part) { segments++; used = 0; cuts.push(idx); }
      used += sizes[i]; idx += chars[i].length;
    }
  }
  const perPart = segments > 1 ? part : single;
  const remaining = segments ? (segments > 1 ? null : single - total) : single;
  return { encoding: gsm ? 'GSM-7' : 'UCS-2', units: total, segments, perPart, single, part, remaining, nonGsm: [...new Set(nonGsm)], cuts };
}

/* ------------------------------ platforms ------------------------------ */

export const PLATFORMS = {
  x: { name: 'X', limit: 280, counter: 'x' },
  threads: { name: 'Threads', limit: 500, counter: 'graphemes' },
  bluesky: { name: 'Bluesky', limit: 300, counter: 'graphemes' },
  mastodon: { name: 'Mastodon', limit: 500, counter: 'mastodon' },
};

/* ------------------------------ thread splitter ------------------------------ */

const MARKER = /^[ \t]*(?:-{3,}|={3,})[ \t]*$/;

function splitParas(text) {
  return text.split(/\n[ \t]*\n\s*/).map((t) => t.trim()).filter(Boolean).map((t) => ({ t, sep: '\n\n' }));
}
function splitSentences(text) {
  const raw = sentSeg ? [...sentSeg.segment(text)].map((s) => s.segment) : text.split(/(?<=[.!?])\s+/);
  const out = [];
  let carry = '';
  for (const s of raw) {
    const cur = carry + s;
    const trail = cur.match(/\s*$/)[0];
    if (!trail) { carry = cur; continue; } // no space after: the segmenter split inside a word or URL, keep together
    const t = cur.trim();
    if (t) out.push({ t, sep: trail.includes('\n') ? '\n' : ' ' });
    carry = '';
  }
  if (carry.trim()) out.push({ t: carry.trim(), sep: ' ' });
  // Never split inside a URL even if a sentence boundary was found there.
  return out;
}
function splitWords(text) {
  const parts = text.split(/(\s+)/); const out = [];
  for (let i = 0; i < parts.length; i += 2) if (parts[i]) out.push({ t: parts[i], sep: (parts[i + 1] || ' ').includes('\n') ? '\n' : ' ' });
  return out;
}

function numberLabel(i, n, style) {
  if (style === 'paren') return `(${i}/${n})`;
  if (style === 'slash') return `${i}/`;
  if (style === 'emoji') return `\u{1F9F5} ${i}/${n}`;
  return `${i}/${n}`;
}

function packAll(chunks, fits, keepParas, count, limit) {
  const posts = [];
  let cur = ''; let sep = '';
  const flush = () => { if (cur.trim()) posts.push(cur.trim()); cur = ''; sep = ''; };
  const add = (t, nextSep) => { cur = cur ? cur + sep + t : t; sep = nextSep; };
  const place = (u, level) => {
    const cand = cur ? cur + sep + u.t : u.t;
    if (fits(cand)) { add(u.t, u.sep); return; }
    if (fits(u.t)) { flush(); add(u.t, u.sep); return; }
    if (level < 2) {
      const subs = level === 0 ? splitSentences(u.t) : splitWords(u.t);
      if (subs.length > 1 || level === 0) {
        if (subs.length) subs[subs.length - 1] = { ...subs[subs.length - 1], sep: u.sep };
        for (const s of subs) place(s, level + 1);
        return;
      }
      return place(u, 2);
    }
    // A single word longer than a whole post.
    if (isUrl(u.t)) { flush(); add(u.t, u.sep); flush(); return; } // URLs are never cut; the post is flagged as too long
    flush();
    let piece = '';
    for (const g of graphemes(u.t)) { if (piece && !fits(piece + g.s)) { posts.push(piece); piece = ''; } piece += g.s; }
    add(piece, u.sep);
  };
  for (const chunk of chunks) {
    for (const p of splitParas(chunk)) { if (keepParas) flush(); place(p, 0); }
    flush();
  }
  return posts;
}

/**
 * Split text into a thread.
 * opts: { platform ('x' | 'threads' | 'bluesky' | 'mastodon') or limit + counter, numbering: 'none' | 'start' | 'end',
 *         numberStyle: 'total' | 'paren' | 'slash' | 'emoji', keepParagraphs, markers (default true) }
 * Returns { posts: [{ text, body, count, over }], limit, counter }.
 */
export function splitThread(text, opts = {}) {
  const pf = PLATFORMS[opts.platform] || PLATFORMS.x;
  const limit = opts.limit || pf.limit; const counter = opts.counter || pf.counter;
  const numbering = opts.numbering || 'none'; const style = opts.numberStyle || 'total';
  const src = String(text || '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');
  const chunks = []; let buf = [];
  for (const l of lines) { if (opts.markers !== false && MARKER.test(l)) { chunks.push(buf.join('\n')); buf = []; } else buf.push(l); }
  chunks.push(buf.join('\n'));
  const count = (t) => countText(t, counter);
  let digits = 1; let posts = [];
  for (let iter = 0; iter < 6; iter++) {
    const big = 10 ** digits - 1;
    const reserve = numbering === 'none' ? 0 : count(numberLabel(big, big, style)) + 1;
    posts = packAll(chunks, (t) => count(t) + reserve <= limit, !!opts.keepParagraphs, count, limit);
    const need = String(posts.length).length;
    if (numbering === 'none' || need <= digits) break;
    digits = need;
  }
  const n = posts.length;
  const out = posts.map((body, i) => {
    const label = numberLabel(i + 1, n, style);
    const t = numbering === 'start' ? `${label} ${body}` : numbering === 'end' ? `${body} ${label}` : body;
    const c = count(t);
    return { text: t, body, count: c, over: c > limit };
  });
  return { posts: out, limit, counter };
}

/* ------------------------------ hashtags and mentions ------------------------------ */

const TAG_RE = /(?<![\p{L}\p{N}_&/#])#([\p{L}\p{M}\p{N}_]+)/gu;
const MENTION_RE = /(?<![\p{L}\p{N}_.@])@([A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?)/gu;
export function hashtags(text) { const out = []; let m; TAG_RE.lastIndex = 0; while ((m = TAG_RE.exec(text))) if (!/^\p{N}+$/u.test(m[1])) out.push({ tag: m[0], start: m.index, end: m.index + m[0].length }); return out; }
export function mentions(text) { const out = []; let m; MENTION_RE.lastIndex = 0; while ((m = MENTION_RE.exec(text))) out.push({ name: m[0], start: m.index, end: m.index + m[0].length }); return out; }
export const wordCount = (text) => (text.match(/[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu) || []).length;

/* ------------------------------ caption formatter ------------------------------ */

export const BLANKS = { braille: '\u2800', lrm: '\u200E', none: '' };
export const BULLETS = { none: '', dot: '\u2022', square: '\u25AA\uFE0F', arrow: '\u27A1\uFE0F', check: '\u2705', dash: '-' };
const INVISIBLE_LINE = /^[\s\u2800\u200B\u200C\u200D\u200E\u200F\u3164\uFEFF]*$/;
const TAG_LINE = /^(?:\s*(?:#[\p{L}\p{M}\p{N}_]+|[.,;\u2022\u2800]))+\s*$/u;

/**
 * Format a caption so its line breaks survive Instagram / LinkedIn.
 * opts: { blank: 'braille' | 'lrm' | 'none', trimTrailing (true), bullets: key of BULLETS, hashtags: 'keep' | 'end' | 'comment',
 *         dedupe (true), lowercase (false), dots (0-5 spacer lines before the hashtag block) }
 * Returns { caption, comment, tags: { caption, comment }, moved }
 */
export function formatCaption(text, opts = {}) {
  const o = { blank: 'braille', trimTrailing: true, bullets: 'none', hashtags: 'keep', dedupe: true, lowercase: false, dots: 0, ...opts };
  let lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  if (o.trimTrailing) lines = lines.map((l) => l.replace(/[ \t\u00A0]+$/, ''));
  lines = lines.map((l) => (INVISIBLE_LINE.test(l) ? '' : l));
  const bullet = BULLETS[o.bullets];
  if (bullet) lines = lines.map((l) => l.replace(/^([ \t]*)(?:[-*+]|\u2022|\u25AA\uFE0F?|\u27A1\uFE0F?|\u2705)[ \t]+/u, `$1${bullet} `));
  const fixTag = (t) => (o.lowercase ? t.toLowerCase() : t);
  const block = []; const seen = new Set();
  const inline = new Set();
  const take = (t) => { const k = t.toLowerCase(); if (o.dedupe && seen.has(k)) return; seen.add(k); block.push(fixTag(t)); };

  if (o.hashtags === 'keep') {
    // Lowercase in place; drop repeated tags from hashtag-only lines.
    lines = lines.map((l) => {
      if (TAG_LINE.test(l) && /#/.test(l)) {
        const tags = hashtags(l).map((x) => x.tag);
        const kept = tags.filter((t) => { const k = t.toLowerCase(); if (o.dedupe && seen.has(k)) return false; seen.add(k); return true; });
        return kept.map(fixTag).join(' ');
      }
      for (const x of hashtags(l)) seen.add(x.tag.toLowerCase());
      return o.lowercase ? l.replace(TAG_RE, (m) => m.toLowerCase()) : l;
    });
  } else {
    lines = lines.map((l) => {
      if (TAG_LINE.test(l) && /#/.test(l)) { for (const x of hashtags(l)) take(x.tag); return null; }
      // Trailing run of hashtags at the end of a text line.
      const m = l.match(/(?:[ \t]+#[\p{L}\p{M}\p{N}_]+)+[ \t]*$/u);
      let body = l;
      if (m && m.index > 0) { for (const x of hashtags(m[0])) take(x.tag); body = l.slice(0, m.index); }
      for (const x of hashtags(body)) inline.add(x.tag.toLowerCase());
      return o.lowercase ? body.replace(TAG_RE, (s) => s.toLowerCase()) : body;
    }).filter((l) => l !== null);
    // Old spacer dots left at the end.
    while (lines.length && /^\s*[.\u2022]?\s*$/.test(lines[lines.length - 1])) lines.pop();
  }
  const moved = block.length;
  const finalBlock = o.dedupe ? block.filter((t) => !inline.has(t.toLowerCase())) : block;
  while (lines.length && lines[0] === '') lines.shift();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const inv = BLANKS[o.blank] ?? '';
  const fill = (ls) => ls.map((l) => (l === '' ? inv : l));
  let comment = '';
  if (o.hashtags === 'end' && finalBlock.length) {
    const dots = Math.max(0, Math.min(10, o.dots | 0));
    lines.push(...(dots ? Array(dots).fill('.') : lines.length ? [''] : []), finalBlock.join(' '));
  } else if (o.hashtags === 'comment') comment = finalBlock.join(' ');
  const caption = fill(lines).join('\n');
  return { caption, comment, tags: { caption: hashtags(caption).length, comment: hashtags(comment).length }, moved };
}
