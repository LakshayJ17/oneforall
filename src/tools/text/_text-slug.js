// URL slug generation with transliteration (pure).

const LATIN = { ß: 'ss', ẞ: 'SS', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', ł: 'l', Ł: 'L', ħ: 'h', Ħ: 'H', ı: 'i', ĸ: 'k', ŋ: 'ng', Ŋ: 'Ng', ſ: 's', ŧ: 't', Ŧ: 'T', ĳ: 'ij', Ĳ: 'IJ', ƒ: 'f', ə: 'e', Ə: 'E' };
const GERMAN = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' };
const CYRILLIC = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  є: 'ye', і: 'i', ї: 'yi', ґ: 'g', ў: 'u', ј: 'j', љ: 'lj', њ: 'nj', ћ: 'c', ђ: 'dj', џ: 'dz', ѕ: 'dz', қ: 'q', ғ: 'gh', ң: 'ng', ү: 'u', ұ: 'u', һ: 'h', ә: 'a', ө: 'o',
};
const GREEK = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
};
const SYMBOLS = { '&': ' and ', '@': ' at ', '%': ' percent ', '+': ' plus ', '€': ' euro ', '$': ' dollar ', '£': ' pound ', '₹': ' rupee ', '¥': ' yen ', '°': ' degrees ', '=': ' equals ', '№': ' no ', '©': ' c ', '®': ' r ', '™': ' tm ' };
const STOP = new Set('a an and as at but by for from if in into is nor of on or so the to up via with yet'.split(' '));

/** Latin-ise a string where we know how (Latin diacritics, Cyrillic, Greek). Other scripts are left alone. */
export function transliterate(text, { german = false } = {}) {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    if (ch < '\u0080') { out += ch; continue; }
    if (german && GERMAN[ch] != null) { out += GERMAN[ch]; continue; }
    if (LATIN[ch] != null) { out += LATIN[ch]; continue; }
    const lower = ch.toLowerCase();
    const cyr = CYRILLIC[lower] ?? GREEK[lower];
    if (cyr != null) { out += ch === lower ? cyr : cyr.charAt(0).toUpperCase() + cyr.slice(1); continue; }
    // Strip combining marks from Latin letters (é → e); precomposed Greek/Cyrillic are handled via their base letter.
    const d = ch.normalize('NFD');
    const base = d.replace(/\p{M}+/gu, '');
    if (base !== ch && base.length) {
      const b = base.toLowerCase();
      const m = CYRILLIC[b] ?? GREEK[b];
      if (m != null) { out += base === b ? m : m.charAt(0).toUpperCase() + m.slice(1); continue; }
      if (/^[\p{Script=Latin}]+$/u.test(base)) { out += LATIN[base] ?? base; continue; }
    }
    out += ch;
  }
  return out;
}

/**
 * opts: { separator: '-', lowercase: true, maxLength: 0, stopWords: false, other: 'strip'|'keep', symbols: true, german: false, keepDots: false }
 */
export function slugify(text, o = {}) {
  const sep = o.separator ?? '-';
  let s = String(text).normalize('NFKC');
  if (o.symbols !== false) s = s.replace(/[&@%+€$£₹¥°=№©®™]/g, (c) => SYMBOLS[c]);
  s = transliterate(s, { german: o.german });
  s = s.replace(/['’ʼ`´]+/g, ''); // don't → dont, not don-t
  if (o.lowercase !== false) s = s.toLowerCase();
  const keep = o.other === 'keep' ? /[^\p{L}\p{N}\p{M}]+/gu : /[^A-Za-z0-9]+/g;
  let words = s.replace(o.keepDots ? /[^\S\r\n]*\.[^\S\r\n]*/g : /$^/, '.').split(o.keepDots ? new RegExp(keep.source.replace('\\p{L}', '.\\p{L}').replace('A-Za-z', '.A-Za-z'), keep.flags) : keep).filter(Boolean);
  if (o.stopWords) { const kept = words.filter((w) => !STOP.has(w.toLowerCase())); if (kept.length) words = kept; }
  const max = Math.max(0, o.maxLength | 0);
  if (max) {
    const out = []; let len = 0;
    for (const w of words) { const add = (out.length ? sep.length : 0) + w.length; if (len + add > max) break; out.push(w); len += add; }
    if (!out.length && words.length) out.push(words[0].slice(0, max)); // a single very long word: hard cut
    words = out;
  }
  return words.join(sep);
}

/** One slug per line; duplicates get -2, -3... */
export function slugifyBulk(text, o = {}) {
  const sep = o.separator ?? '-';
  const seen = new Map();
  return text.replace(/\r\n?/g, '\n').split('\n').map((line) => {
    if (line.trim() === '') return '';
    const base = slugify(line, o);
    if (!o.unique) return base;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    if (n === 1) return base;
    let cand = `${base}${sep}${n}`;
    while (seen.has(cand)) { seen.set(base, seen.get(base) + 1); cand = `${base}${sep}${seen.get(base)}`; }
    seen.set(cand, 1);
    return cand;
  }).join('\n');
}
