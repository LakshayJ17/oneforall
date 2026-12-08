// Unicode inspection: per-code-point facts, hidden/suspicious character detection and cleaning (pure, apart from loadNames()).

const hex = (c) => c.toString(16).toUpperCase().padStart(4, '0');
export const uplus = (c) => `U+${hex(c)}`;

/* ------------------------------ names ------------------------------ */

const RANGES = [[0x3400, 0x4dbf, 'CJK UNIFIED IDEOGRAPH-'], [0x4e00, 0x9fff, 'CJK UNIFIED IDEOGRAPH-'], [0x17000, 0x187f7, 'TANGUT IDEOGRAPH-'], [0x18d00, 0x18d08, 'TANGUT IDEOGRAPH-'],
  [0x20000, 0x2a6df, 'CJK UNIFIED IDEOGRAPH-'], [0x2a700, 0x2ee5d, 'CJK UNIFIED IDEOGRAPH-'], [0x30000, 0x323af, 'CJK UNIFIED IDEOGRAPH-']];
const JL = ['G', 'GG', 'N', 'D', 'DD', 'R', 'M', 'B', 'BB', 'S', 'SS', '', 'J', 'JJ', 'C', 'K', 'T', 'P', 'H'];
const JV = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WEO', 'WE', 'WI', 'YU', 'EU', 'YI', 'I'];
const JT = ['', 'G', 'GG', 'GS', 'N', 'NJ', 'NH', 'D', 'L', 'LG', 'LM', 'LB', 'LS', 'LT', 'LP', 'LH', 'M', 'B', 'BS', 'S', 'SS', 'NG', 'J', 'C', 'K', 'T', 'P', 'H'];

/** Parse the decompressed names table ("<delta base36> <NAME>" per line) into a Map. */
export function parseNames(text) {
  const map = new Map(); let cp = 0; let i = 0;
  while (i < text.length) {
    let j = text.indexOf('\n', i); if (j < 0) j = text.length;
    const sp = text.indexOf(' ', i);
    cp += parseInt(text.slice(i, sp), 36);
    map.set(cp, text.slice(sp + 1, j));
    i = j + 1;
  }
  return map;
}

let namesPromise = null;
/** Fetch + gunzip the self-hosted names table (≈160 KB, from the Unicode Character Database). */
export function loadNames(url) {
  namesPromise ||= (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`names table: HTTP ${res.status}`);
    const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
    return parseNames(await new Response(stream).text());
  })().catch((e) => { namesPromise = null; throw e; });
  return namesPromise;
}

export function nameOf(cp, names) {
  if (cp >= 0xac00 && cp <= 0xd7a3) { const s = cp - 0xac00; return `HANGUL SYLLABLE ${JL[Math.floor(s / 588)]}${JV[Math.floor((s % 588) / 28)]}${JT[s % 28]}`; }
  for (const [a, b, p] of RANGES) if (cp >= a && cp <= b) return p + hex(cp);
  if (cp >= 0xd800 && cp <= 0xdfff) return cp < 0xdc00 ? 'HIGH SURROGATE (unpaired)' : 'LOW SURROGATE (unpaired)';
  if ((cp >= 0xe000 && cp <= 0xf8ff) || (cp >= 0xf0000 && cp <= 0xffffd) || (cp >= 0x100000 && cp <= 0x10fffd)) return 'PRIVATE USE CHARACTER';
  if ((cp & 0xfffe) === 0xfffe || (cp >= 0xfdd0 && cp <= 0xfdef)) return 'NONCHARACTER';
  const n = names && names.get(cp);
  if (n) return n;
  return names ? 'UNASSIGNED / unknown to this table' : '';
}

/* ------------------------------ category & script ------------------------------ */

const CATS = [['Lu', 'Uppercase letter'], ['Ll', 'Lowercase letter'], ['Lt', 'Titlecase letter'], ['Lm', 'Modifier letter'], ['Lo', 'Other letter'], ['Mn', 'Non-spacing mark'], ['Mc', 'Spacing mark'], ['Me', 'Enclosing mark'],
  ['Nd', 'Decimal digit'], ['Nl', 'Letter number'], ['No', 'Other number'], ['Pc', 'Connector punctuation'], ['Pd', 'Dash'], ['Ps', 'Open bracket'], ['Pe', 'Close bracket'], ['Pi', 'Opening quote'], ['Pf', 'Closing quote'], ['Po', 'Punctuation'],
  ['Sm', 'Math symbol'], ['Sc', 'Currency symbol'], ['Sk', 'Modifier symbol'], ['So', 'Symbol'], ['Zs', 'Space'], ['Zl', 'Line separator'], ['Zp', 'Paragraph separator'], ['Cc', 'Control'], ['Cf', 'Format (invisible)'], ['Cs', 'Surrogate'], ['Co', 'Private use'], ['Cn', 'Unassigned']]
  .map(([k, label]) => ({ k, label, re: new RegExp(`^\\p{gc=${k}}$`, 'u') }));
const SCRIPTS = ['Latin', 'Common', 'Inherited', 'Cyrillic', 'Greek', 'Arabic', 'Hebrew', 'Devanagari', 'Han', 'Hiragana', 'Katakana', 'Hangul', 'Thai', 'Bengali', 'Tamil', 'Telugu', 'Gujarati', 'Gurmukhi', 'Kannada', 'Malayalam', 'Oriya', 'Sinhala', 'Armenian', 'Georgian', 'Ethiopic', 'Khmer', 'Lao', 'Myanmar', 'Tibetan', 'Mongolian', 'Cherokee', 'Syriac', 'Thaana', 'Bopomofo', 'Braille', 'Coptic', 'Gothic', 'Runic', 'Ogham', 'Canadian_Aboriginal', 'Yi', 'Tifinagh', 'Javanese', 'Balinese', 'Sundanese', 'Tagalog', 'Vai', 'Nko', 'Adlam', 'Deseret', 'Glagolitic', 'Phoenician', 'Egyptian_Hieroglyphs', 'Cuneiform', 'Linear_B', 'Old_Italic', 'Lisu', 'Cham', 'Tai_Le', 'New_Tai_Lue', 'Limbu', 'Meetei_Mayek', 'Ol_Chiki', 'Osage', 'Hanifi_Rohingya', 'Chakma', 'Tangut']
  .flatMap((s) => { try { return [{ s, re: new RegExp(`^\\p{Script=${s}}$`, 'u') }]; } catch { return []; } });
const catCache = new Map(), scriptCache = new Map();
export function categoryOf(ch) {
  let v = catCache.get(ch);
  if (!v) { v = CATS.find((c) => c.re.test(ch)) || CATS[CATS.length - 1]; if (catCache.size < 20000) catCache.set(ch, v); }
  return v;
}
export function scriptOf(ch) {
  let v = scriptCache.get(ch);
  if (v == null) { v = (SCRIPTS.find((s) => s.re.test(ch)) || { s: 'Other' }).s.replace(/_/g, ' '); if (scriptCache.size < 20000) scriptCache.set(ch, v); }
  return v;
}

/* ------------------------------ hidden / suspicious characters ------------------------------ */

/** kind → { label, why, severity: 'high' | 'medium' | 'low' } */
export const KINDS = {
  'zero-width': { label: 'Zero-width character', why: 'Takes no space. Often left by copy-paste from web pages, chat apps and text generators, and used for hidden markers.', severity: 'high' },
  bidi: { label: 'Bidirectional control', why: 'Changes the display order of text. Can make text or code read differently from what it contains.', severity: 'high' },
  tag: { label: 'Tag character', why: 'Invisible copies of ASCII letters. Can hide a message inside normal-looking text.', severity: 'high' },
  'variation-selector': { label: 'Stray variation selector', why: 'Invisible; normally follows an emoji or CJK character. Here it does not, so it may carry hidden data.', severity: 'high' },
  control: { label: 'Control character', why: 'Non-printing control code. Can break parsers and file formats.', severity: 'medium' },
  'invisible-format': { label: 'Invisible format character', why: 'Has no visible glyph.', severity: 'medium' },
  'soft-hyphen': { label: 'Soft hyphen', why: 'Invisible unless a line breaks at it. Breaks search and matching.', severity: 'medium' },
  'special-space': { label: 'Non-standard space', why: 'Looks like a normal space but is a different character (no-break, narrow, thin...). Breaks search, splitting and code.', severity: 'medium' },
  filler: { label: 'Blank filler character', why: 'Renders as empty space although it counts as a letter.', severity: 'medium' },
  'line-separator': { label: 'Unicode line/paragraph separator', why: 'An unusual line break that many programs do not treat as one.', severity: 'medium' },
  bom: { label: 'Byte order mark', why: 'Invisible marker; harmless at the very start of a file, a stray character anywhere else.', severity: 'medium' },
  confusable: { label: 'Look-alike letter', why: 'A letter from another alphabet that looks like a Latin letter, inside a Latin word.', severity: 'high' },
  styled: { label: 'Styled look-alike', why: 'A mathematical, fullwidth or enclosed form of a normal letter or digit. Screen readers and search may not read it as that letter.', severity: 'low' },
  'private-use': { label: 'Private-use character', why: 'Has no standard meaning; shows only with a specific font.', severity: 'low' },
  noncharacter: { label: 'Noncharacter / unpaired surrogate', why: 'Not valid in interchanged text.', severity: 'medium' },
  replacement: { label: 'Replacement character', why: 'Marks text that was damaged by a wrong encoding earlier.', severity: 'low' },
};

const SPECIAL_SPACES = new Set([0x00a0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000]);
const ZERO_WIDTH = new Set([0x200b, 0x2060, 0x180e, 0x034f]);
const BIDI = new Set([0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x061c]);
const FILLERS = new Set([0x3164, 0x115f, 0x1160, 0xffa0, 0x2800, 0x17b4, 0x17b5]);
const INVISIBLE_FORMAT = new Set([0x2061, 0x2062, 0x2063, 0x2064, 0x206a, 0x206b, 0x206c, 0x206d, 0x206e, 0x206f, 0xfff9, 0xfffa, 0xfffb, 0x1d173, 0x1d174, 0x1d175, 0x1d176, 0x1d177, 0x1d178, 0x1d179, 0x1d17a]);

const CONFUSABLE = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', ԁ: 'd', ԛ: 'q', ԝ: 'w', ѵ: 'v', ӏ: 'l', ո: 'n', ս: 'u', օ: 'o', ց: 'g',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S', Ү: 'Y', Ԛ: 'Q', Ԝ: 'W', Ӏ: 'I',
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X', ο: 'o', ν: 'v', ι: 'i', ϲ: 'c', ϳ: 'j', ρ: 'p', α: 'a',
  ı: 'i', ǀ: 'l', ɑ: 'a', ɡ: 'g',
};
export const confusableOf = (ch) => CONFUSABLE[ch] ?? null;

const isPict = (ch) => ch != null && /^\p{Extended_Pictographic}$/u.test(ch);
const isEmojiBase = (ch) => ch != null && /^[\p{Emoji}⃣]$/u.test(ch);
const JOINER_SCRIPTS = new Set(['Arabic', 'Devanagari', 'Bengali', 'Tamil', 'Telugu', 'Gujarati', 'Gurmukhi', 'Kannada', 'Malayalam', 'Oriya', 'Sinhala', 'Khmer', 'Myanmar', 'Mongolian', 'Syriac', 'Thaana', 'Nko', 'Tibetan', 'Balinese', 'Javanese']);

/**
 * Scan text. Returns { chars: [{ i (code point index), ch, cp, kind|null }], issues: [{ index, cp, kind }], counts: { kind: n }, mixedWords: [{ word, index, scripts }] , total }.
 * `withChars = false` skips building the per-character array (for large inputs).
 */
export function scan(text, { withChars = true, maxIssues = 5000 } = {}) {
  const cps = Array.from(text);
  const kinds = new Array(cps.length).fill(null);
  const prevVisible = (i) => { for (let k = i - 1; k >= 0; k--) { const c = cps[k].codePointAt(0); if (!((c >= 0xfe00 && c <= 0xfe0f) || (c >= 0x1f3fb && c <= 0x1f3ff) || (c >= 0xe0020 && c <= 0xe007f))) return cps[k]; } return null; };
  // Tag characters are valid only in emoji flag sequences: 🏴 + tag letters + CANCEL TAG (e.g. the flag of Scotland).
  const validTags = new Set();
  for (let i = 0; i < cps.length; i++) {
    if (cps[i].codePointAt(0) !== 0x1f3f4) continue;
    let e = i + 1;
    while (e < cps.length) { const t = cps[e].codePointAt(0); if (t >= 0xe0020 && t <= 0xe007e) e++; else break; }
    if (e > i + 1 && e < cps.length && cps[e].codePointAt(0) === 0xe007f) for (let k = i + 1; k <= e; k++) validTags.add(k);
  }
  for (let i = 0; i < cps.length; i++) {
    const ch = cps[i]; const c = ch.codePointAt(0);
    if (c < 0x7f && c >= 0x20) continue; // fast path: printable ASCII
    let kind = null;
    if (c === 9 || c === 10 || c === 13) kind = null;
    else if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) kind = 'control';
    else if (c === 0x00ad) kind = 'soft-hyphen';
    else if (SPECIAL_SPACES.has(c)) kind = 'special-space';
    else if (ZERO_WIDTH.has(c)) kind = 'zero-width';
    else if (c === 0x200c || c === 0x200d) {
      // Joiners are legitimate inside emoji sequences and in scripts that need them (Persian, Hindi...).
      const prev = prevVisible(i), next = cps[i + 1];
      const emoji = c === 0x200d && isPict(prev) && isPict(next);
      const script = prev != null && JOINER_SCRIPTS.has(scriptOf(prev));
      kind = emoji || script ? null : 'zero-width';
    } else if (c === 0xfeff) kind = 'bom';
    else if (BIDI.has(c)) kind = 'bidi';
    else if (c === 0x2028 || c === 0x2029) kind = 'line-separator';
    else if (FILLERS.has(c)) kind = 'filler';
    else if (INVISIBLE_FORMAT.has(c)) kind = 'invisible-format';
    else if (c >= 0xfe00 && c <= 0xfe0f) {
      const prev = cps[i - 1]; const pc = prev ? prev.codePointAt(0) : 0;
      const afterVs = pc >= 0xfe00 && pc <= 0xfe0f;
      const okEmoji = (c === 0xfe0f || c === 0xfe0e) && isEmojiBase(prev) && !afterVs;
      const okOther = c < 0xfe0e && prev != null && !afterVs && /^[\p{Script=Han}\p{Sm}\p{Script=Mongolian}\p{Script=Myanmar}\p{Script=Phags_Pa}]$/u.test(prev);
      kind = okEmoji || okOther ? null : 'variation-selector';
    } else if (c >= 0xe0100 && c <= 0xe01ef) { const prev = cps[i - 1]; kind = prev != null && /^\p{Script=Han}$/u.test(prev) ? null : 'variation-selector'; }
    else if (c >= 0xe0000 && c <= 0xe007f) kind = validTags.has(i) ? null : 'tag';
    else if (c === 0xfffd) kind = 'replacement';
    else if (c === 0xfffc) kind = 'invisible-format';
    else if ((c >= 0xd800 && c <= 0xdfff) || (c & 0xfffe) === 0xfffe || (c >= 0xfdd0 && c <= 0xfdef)) kind = 'noncharacter';
    else if ((c >= 0xe000 && c <= 0xf8ff) || c >= 0xf0000) kind = 'private-use';
    else if ((c >= 0x1d400 && c <= 0x1d7ff) || (c >= 0xff01 && c <= 0xff5e) || (c >= 0x24b6 && c <= 0x24e9) || (c >= 0x1f110 && c <= 0x1f189) || (c >= 0x2460 && c <= 0x249b)) kind = 'styled';
    kinds[i] = kind;
  }

  // Mixed-script words: letters from another alphabet that look Latin, inside a word that also has Latin letters.
  const mixedWords = [];
  {
    let i = 0;
    while (i < cps.length) {
      if (!/^[\p{L}\p{M}]$/u.test(cps[i]) || cps[i] < '\u0080' && !/[A-Za-z]/.test(cps[i])) { i++; continue; }
      let j = i; let ascii = true;
      while (j < cps.length && /^[\p{L}\p{M}\p{N}'’_-]$/u.test(cps[j])) { if (cps[j] >= '\u0080') ascii = false; j++; }
      if (!ascii) {
        const scripts = new Set(); const conf = [];
        for (let k = i; k < j; k++) { if (!/^\p{L}$/u.test(cps[k])) continue; const s = scriptOf(cps[k]); if (s !== 'Common' && s !== 'Inherited') scripts.add(s); if (CONFUSABLE[cps[k]]) conf.push(k); }
        if (scripts.size > 1 && scripts.has('Latin') && conf.length) {
          for (const k of conf) if (!kinds[k]) kinds[k] = 'confusable';
          mixedWords.push({ word: cps.slice(i, j).join(''), index: i, scripts: [...scripts] });
        } else if (scripts.size === 1 && !scripts.has('Latin') && conf.length === [...cps.slice(i, j)].filter((x) => /^\p{L}$/u.test(x)).length && conf.length >= 2) {
          // A whole "word" written only with look-alike letters (e.g. Cyrillic "раураl" style spoofing): report, but softer.
          const latin = cps.slice(i, j).map((x) => CONFUSABLE[x] ?? x).join('');
          mixedWords.push({ word: cps.slice(i, j).join(''), index: i, scripts: [...scripts], allLookalike: true, latin });
        }
      }
      i = Math.max(j, i + 1);
    }
  }

  const counts = {}; const issues = [];
  for (let i = 0; i < cps.length; i++) if (kinds[i]) { counts[kinds[i]] = (counts[kinds[i]] || 0) + 1; if (issues.length < maxIssues) issues.push({ index: i, cp: cps[i].codePointAt(0), kind: kinds[i] }); }
  const res = { issues, counts, mixedWords, total: cps.length, flagged: Object.values(counts).reduce((a, b) => a + b, 0) };
  if (withChars) res.chars = cps.map((ch, i) => ({ i, ch, cp: ch.codePointAt(0), kind: kinds[i] }));
  res._cps = cps; res._kinds = kinds;
  return res;
}

/** Text hidden in tag characters or runs of variation selectors, if any (best-effort decode). */
export function hiddenPayload(text) {
  const { _cps: cps, _kinds: kinds } = scan(text, { withChars: false });
  let tags = ''; const vs = [];
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i].codePointAt(0);
    if (kinds[i] === 'tag' && c >= 0xe0020 && c <= 0xe007e) tags += String.fromCharCode(c - 0xe0000);
    else if (kinds[i] === 'variation-selector') vs.push(c >= 0xe0100 ? c - 0xe0100 + 16 : c - 0xfe00);
  }
  let vsText = '';
  if (vs.length >= 4) { try { vsText = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(vs)); } catch { vsText = ''; } }
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x08\x0e-\x1f]/.test(vsText)) vsText = '';
  return { tags, variationSelectors: vsText, vsCount: vs.length };
}

const TYPO = { '‘': "'", '’': "'", '‚': ',', '‛': "'", '“': '"', '”': '"', '„': '"', '‟': '"', '«': '"', '»': '"', '‹': "'", '›': "'", '–': '-', '—': '-', '―': '-', '‐': '-', '‑': '-', '‒': '-', '−': '-', '…': '...', '•': '*', '·': '.', '′': "'", '″': '"' };

/**
 * opts: { invisible (default true), spaces (true), controls (true), confusables (false), styled (false), typography (false), nfc (false) }
 * Returns { text, removed, replaced }
 */
export function clean(text, o = {}) {
  const opt = { invisible: true, spaces: true, controls: true, ...o };
  const { _cps: cps, _kinds: kinds } = scan(text, { withChars: false });
  let removed = 0, replaced = 0; let out = '';
  for (let i = 0; i < cps.length; i++) {
    const ch = cps[i]; const k = kinds[i];
    if (!k) { if (opt.typography && TYPO[ch] != null) { out += TYPO[ch]; replaced++; } else out += ch; continue; }
    if (k === 'special-space') { if (opt.spaces) { out += ' '; replaced++; } else out += ch; continue; }
    if (k === 'line-separator') { if (opt.spaces) { out += '\n'; replaced++; } else out += ch; continue; }
    if (k === 'control') { if (opt.controls) removed++; else out += ch; continue; }
    if (k === 'confusable') { if (opt.confusables) { out += CONFUSABLE[ch]; replaced++; } else out += ch; continue; }
    if (k === 'styled') { if (opt.styled) { const n = ch.normalize('NFKC'); out += n; if (n !== ch) replaced++; } else out += ch; continue; }
    if (k === 'private-use' || k === 'replacement') { out += ch; continue; }
    if (opt.invisible) removed++; else out += ch; // zero-width, bidi, tag, variation-selector, soft-hyphen, bom, filler, invisible-format, noncharacter
  }
  if (opt.nfc) out = out.normalize('NFC');
  return { text: out, removed, replaced };
}

/** UTF-8 and UTF-16 code units for one code point, as hex strings. */
export function encodings(cp) {
  let u8;
  if (cp >= 0xd800 && cp <= 0xdfff) u8 = '-';
  else u8 = Array.from(new TextEncoder().encode(String.fromCodePoint(cp)), (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  const s = cp > 0xffff ? String.fromCodePoint(cp) : String.fromCharCode(cp);
  const u16 = Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(' ');
  return { utf8: u8, utf16: u16 };
}

/** A visible stand-in for characters that do not render. */
export function glyph(ch, kind) {
  const c = ch.codePointAt(0);
  if (c === 10) return '↵'; if (c === 9) return '⇥'; if (c === 13) return '␍'; if (c === 32) return '␣';
  if (c < 0x20) return String.fromCodePoint(0x2400 + c);
  if (c === 0x7f) return '␡';
  if (kind && !['confusable', 'styled', 'private-use', 'replacement'].includes(kind)) return '';
  if (/^\p{M}$/u.test(ch)) return `◌${ch}`;
  return ch;
}
