// English text → phonemes for the Kokoro voice model. Our own implementation (no espeak / GPL code or data).
//
// Kokoro was trained on phonemes produced by the "misaki" G2P (hexgrad/misaki, Apache-2.0). This module follows
// misaki's English algorithm (lexicon lookup, stress rules, suffix stemming, number reading, context for "the/a/to")
// so the model receives the symbols it was trained on, and replaces the parts misaki delegates elsewhere:
//   • part-of-speech tags: our own small tagger (_g2p-tagger.mjs) instead of spaCy;
//   • out-of-dictionary words: CMUdict-derived entries, compound splitting and our own neural letter-to-sound
//     model (_g2p-lts.mjs) instead of espeak;
//   • times, units, abbreviations, fractions, ordinals and symbols are expanded here.
// Pure JS, no DOM: runs in a Web Worker and in Node (unit tests).
import { cardinal, ordinal, year, decimal, digitWord, ordinalWord } from './_g2p-num.mjs';

const PRIMARY = 'ˈ';
const SECONDARY = 'ˌ';
const STRESSES = 'ˌˈ';
const VOWELS = new Set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ');
const CONSONANTS = new Set('bdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ');
const DIPHTHONGS = new Set('AIOQWYʤʧ');
const US_TAUS = new Set('AIOWYiuæɑəɛɪɹʊʌ');
const PUNCTS = new Set(';:,.!?—…"“”');
const NON_QUOTE_PUNCTS = new Set(';:,.!?—…');
const SUBTOKEN_JUNKS = new Set("',-._‘’/");
const PUNCT_TAGS = new Set(['.', ',', '-LRB-', '-RRB-', '``', '""', "''", ':', '$', '#', 'NFP']);
const PUNCT_TAG_PHONEMES = { '-LRB-': '(', '-RRB-': ')', '``': '“', '""': '”', "''": '”' };
const CURRENCIES = { $: ['dollar', 'cent'], '£': ['pound', 'pence'], '€': ['euro', 'cent'], '₹': ['rupee', 'paisa'], '¥': ['yen', 'sen'] };
const ORDINALS = new Set(['st', 'nd', 'rd', 'th']);
const ADD_SYMBOLS = { '.': 'dot', '/': 'slash' };
const SYMBOLS = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at' };
// Symbols misaki has no reading for (it would hand them to its fallback); ours.
const EXTRA_SYMBOLS = { '=': 'equals', '°': 'degrees', '×': 'times', '÷': 'divided by', '<': 'less than', '>': 'greater than', '#': 'number',
  '~': 'about', '±': 'plus or minus', '™': '', '®': '', '©': 'copyright', '*': '', '^': '', '|': '', '\\': '', '`': '', '•': '', '·': '' };

const SUBTOKEN_RE = /^['‘’]+|\p{Lu}(?=\p{Lu}\p{Ll})|(?:^-)?(?:\d?[,.]?\d)+|[-_]+|['‘’]{2,}|\p{L}*?(?:['‘’]\p{L})*?\p{Ll}(?=\p{Lu})|\p{L}+(?:['‘’]\p{L})*|[^-_\p{L}'‘’\d]|['‘’]+$/gu;
export const subtokenize = (word) => word.match(SUBTOKEN_RE) || [];

const isAlpha = (s) => /^\p{L}+$/u.test(s);
const isDigits = (s) => /^[0-9]+$/.test(s);
const isLexChars = (s) => /^['\-A-Za-z]*$/.test(s);
const lower = (s) => s.toLowerCase();
const upper = (s) => s.toUpperCase();
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const stressWeight = (ps) => { let n = 0; if (ps) for (const c of ps) n += DIPHTHONGS.has(c) ? 2 : 1; return n; };
const hasAny = (ps, set) => { for (const c of ps) if (set.has(c)) return true; return false; };

export function applyStress(ps, stress) {
  const restress = (s) => {
    const ips = [...s].map((p, i) => [i, p]);
    for (let i = 0; i < ips.length; i++) {
      if (!STRESSES.includes(ips[i][1])) continue;
      let j = i; while (j < ips.length && !VOWELS.has(ips[j][1])) j++;
      if (j < ips.length) ips[i][0] = j - 0.5;
    }
    return ips.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('');
  };
  if (stress == null || ps == null) return ps;
  const hasP = ps.includes(PRIMARY), hasS = ps.includes(SECONDARY);
  if (stress < -1) return ps.replaceAll(PRIMARY, '').replaceAll(SECONDARY, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && hasP)) return ps.replaceAll(SECONDARY, '').replaceAll(PRIMARY, SECONDARY);
  if ((stress === 0 || stress === 0.5 || stress === 1) && !hasP && !hasS) return hasAny(ps, VOWELS) ? restress(SECONDARY + ps) : ps;
  if (stress >= 1 && !hasP && hasS) return ps.replaceAll(SECONDARY, PRIMARY);
  if (stress > 1 && !hasP && !hasS) return hasAny(ps, VOWELS) ? restress(PRIMARY + ps) : ps;
  return ps;
}

const parentTag = (tag) => {
  if (tag == null) return tag;
  if (tag.startsWith('VB')) return 'VERB';
  if (tag.startsWith('NN')) return 'NOUN';
  if (tag.startsWith('ADV') || tag.startsWith('RB')) return 'ADV';
  if (tag.startsWith('ADJ') || tag.startsWith('JJ')) return 'ADJ';
  return tag;
};

function growDictionary(d) {
  const e = new Map();
  for (const [k, v] of d) {
    if (k.length < 2) continue;
    if (k === lower(k)) { if (k !== capitalize(k)) e.set(capitalize(k), v); } else if (k === capitalize(k)) e.set(lower(k), v);
  }
  for (const [k, v] of d) e.set(k, v);
  return e;
}

/** Parse our compact lexicon text: one "word<TAB>phonemes" per line; tag-dependent entries are "word<TAB>{json}". */
export function parseLexicon(text) {
  const m = new Map();
  let i = 0;
  while (i < text.length) {
    let j = text.indexOf('\n', i); if (j < 0) j = text.length;
    const t = text.indexOf('\t', i);
    if (t > i && t < j) { const v = text.slice(t + 1, j); m.set(text.slice(i, t), v.charCodeAt(0) === 123 ? JSON.parse(v) : v); }
    i = j + 1;
  }
  return m;
}

class Lexicon {
  constructor({ british, gold, extra }) {
    this.british = british;
    this.golds = growDictionary(gold);
    this.silvers = extra ? growDictionary(extra) : new Map();
    this.capStresses = [0.5, 2];
  }

  getNNP(word) {
    let ps = '';
    for (const c of word) { if (!isAlpha(c)) continue; const p = this.golds.get(upper(c)); if (p == null || typeof p !== 'string') return [null, null]; ps += p; }
    ps = applyStress(ps, 0);
    const k = ps.lastIndexOf(SECONDARY);
    if (k >= 0) ps = ps.slice(0, k) + PRIMARY + ps.slice(k + 1);
    return [ps, 3];
  }

  getSpecialCase(word, tag, stress, ctx) {
    tag = tag || '';
    if (tag === 'ADD' && ADD_SYMBOLS[word]) return this.lookup(ADD_SYMBOLS[word], null, -0.5, ctx);
    if (SYMBOLS[word]) return this.lookup(SYMBOLS[word], null, null, ctx);
    if (word.replace(/^\.+|\.+$/g, '').includes('.') && isAlpha(word.replaceAll('.', '')) && Math.max(...word.split('.').map((x) => x.length)) < 3) return this.getNNP(word);
    if (word === 'a' || word === 'A') return [tag === 'DT' ? 'ɐ' : 'ˈA', 4];
    if (word === 'am' || word === 'Am' || word === 'AM') {
      if (tag.startsWith('NN')) return this.getNNP(word);
      if (ctx.futureVowel == null || word !== 'am' || (stress && stress > 0)) return [this.golds.get('am'), 4];
      return ['ɐm', 4];
    }
    if (word === 'an' || word === 'An' || word === 'AN') {
      if (word === 'AN' && tag.startsWith('NN')) return this.getNNP(word);
      return ['ɐn', 4];
    }
    if (word === 'I' && tag === 'PRP') return [`${SECONDARY}I`, 4];
    if ((word === 'by' || word === 'By' || word === 'BY') && parentTag(tag) === 'ADV') return ['bˈI', 4];
    if (word === 'to' || word === 'To' || (word === 'TO' && (tag === 'TO' || tag === 'IN'))) {
      return [ctx.futureVowel == null ? this.golds.get('to') : ctx.futureVowel ? 'tʊ' : 'tə', 4];
    }
    if (word === 'in' || word === 'In' || (word === 'IN' && tag !== 'NNP')) return [(ctx.futureVowel == null || tag !== 'IN' ? PRIMARY : '') + 'ɪn', 4];
    if (word === 'the' || word === 'The' || (word === 'THE' && tag === 'DT')) return [ctx.futureVowel === true ? 'ði' : 'ðə', 4];
    if (tag === 'IN' && /^vs\.?$/i.test(word)) return this.lookup('versus', null, null, ctx);
    if (word === 'used' || word === 'Used' || word === 'USED') {
      const u = this.golds.get('used');
      if (u && typeof u === 'object') return [(tag === 'VBD' || tag === 'JJ') && ctx.futureTo ? u.VBD : u.DEFAULT, 4];
    }
    return [null, null];
  }

  isKnown(word) {
    if (this.golds.has(word) || SYMBOLS[word] || (!this.goldOnly && this.silvers.has(word))) return true;
    if (!isAlpha(word) || !isLexChars(word)) return false;
    if (word.length === 1) return true;
    if (word === upper(word) && this.golds.has(lower(word))) return true;
    return word.slice(1) === upper(word.slice(1));
  }

  lookup(word, tag, stress, ctx) {
    let isNNP = null;
    if (word === upper(word) && !this.golds.has(word)) { word = lower(word); isNNP = tag === 'NNP'; }
    let ps = this.golds.get(word), rating = 4;
    if (ps == null && !isNNP && !this.goldOnly) { ps = this.silvers.get(word); rating = 3; }
    if (ps != null && typeof ps === 'object') {
      let t = tag;
      if (ctx && ctx.futureVowel == null && 'None' in ps) t = 'None';
      else if (!(t in ps)) t = parentTag(t);
      ps = t != null && t in ps ? ps[t] : ps.DEFAULT;
    }
    if (ps == null || (isNNP && !ps.includes(PRIMARY))) {
      const r = this.getNNP(word);
      if (r[0] != null) return r;
    }
    return [applyStress(ps, stress), rating];
  }

  _s(stem) {
    if (!stem) return null;
    const c = stem[stem.length - 1];
    if ('ptkfθ'.includes(c)) return `${stem}s`;
    if ('szʃʒʧʤ'.includes(c)) return `${stem}${this.british ? 'ɪ' : 'ᵻ'}z`;
    return `${stem}z`;
  }

  stemS(word, tag, stress, ctx) {
    let stem;
    if (word.length < 3 || !word.endsWith('s')) return [null, null];
    if (!word.endsWith('ss') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if ((word.endsWith("'s") || (word.length > 4 && word.endsWith('es') && !word.endsWith('ies'))) && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else if (word.length > 4 && word.endsWith('ies') && this.isKnown(`${word.slice(0, -3)}y`)) stem = `${word.slice(0, -3)}y`;
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._s(ps), rating];
  }

  _ed(stem) {
    if (!stem) return null;
    const c = stem[stem.length - 1];
    if ('pkfθʃsʧ'.includes(c)) return `${stem}t`;
    if (c === 'd') return `${stem}${this.british ? 'ɪ' : 'ᵻ'}d`;
    if (c !== 't') return `${stem}d`;
    if (this.british || stem.length < 2) return `${stem}ɪd`;
    if (US_TAUS.has(stem[stem.length - 2])) return `${stem.slice(0, -1)}ɾᵻd`;
    return `${stem}ᵻd`;
  }

  stemEd(word, tag, stress, ctx) {
    let stem;
    if (word.length < 4 || !word.endsWith('d')) return [null, null];
    if (!word.endsWith('dd') && this.isKnown(word.slice(0, -1))) stem = word.slice(0, -1);
    else if (word.length > 4 && word.endsWith('ed') && !word.endsWith('eed') && this.isKnown(word.slice(0, -2))) stem = word.slice(0, -2);
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._ed(ps), rating];
  }

  _ing(stem) {
    if (!stem) return null;
    if (this.british) { if ('əː'.includes(stem[stem.length - 1])) return null; } else if (stem.length > 1 && stem[stem.length - 1] === 't' && US_TAUS.has(stem[stem.length - 2])) return `${stem.slice(0, -1)}ɾɪŋ`;
    return `${stem}ɪŋ`;
  }

  stemIng(word, tag, stress, ctx) {
    let stem;
    if (word.length < 5 || !word.endsWith('ing')) return [null, null];
    if (word.length > 5 && this.isKnown(word.slice(0, -3))) stem = word.slice(0, -3);
    else if (this.isKnown(`${word.slice(0, -3)}e`)) stem = `${word.slice(0, -3)}e`;
    else if (word.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(word) && this.isKnown(word.slice(0, -4))) stem = word.slice(0, -4);
    else return [null, null];
    const [ps, rating] = this.lookup(stem, tag, stress, ctx);
    return [this._ing(ps), rating];
  }

  getWord(word, tag, stress, ctx) {
    const sc = this.getSpecialCase(word, tag, stress, ctx);
    if (sc[0] != null) return sc;
    const wl = lower(word);
    if (word.length > 1 && isAlpha(word.replaceAll("'", '')) && word !== wl && (tag !== 'NNP' || word.length > 7)
      && !this.golds.has(word) && !this.silvers.has(word) && (word === upper(word) || word.slice(1) === lower(word.slice(1)))
      && (this.golds.has(wl) || this.silvers.has(wl) || [this.stemS, this.stemEd, this.stemIng].some((fn) => fn.call(this, wl, tag, stress, ctx)[0]))) word = wl;
    if (!this.golds.has(word) && this.silvers.has(word) && /^[a-z]+$/.test(word)) {
      // Our secondary dictionary is machine-converted: prefer a gold stem + regular suffix when there is one.
      this.goldOnly = true;
      let r = [null, null];
      try {
        r = this.stemS(word, tag, stress, ctx);
        if (r[0] == null) r = this.stemEd(word, tag, stress, ctx);
        if (r[0] == null) r = this.stemIng(word, tag, stress == null ? 0.5 : stress, ctx);
      } finally { this.goldOnly = false; }
      if (r[0] != null) return r;
    }
    if (this.isKnown(word)) return this.lookup(word, tag, stress, ctx);
    if (word.endsWith("s'") && this.isKnown(`${word.slice(0, -2)}'s`)) return this.lookup(`${word.slice(0, -2)}'s`, tag, stress, ctx);
    if (word.endsWith("'") && this.isKnown(word.slice(0, -1))) return this.lookup(word.slice(0, -1), tag, stress, ctx);
    let r = this.stemS(word, tag, stress, ctx); if (r[0] != null) return r;
    r = this.stemEd(word, tag, stress, ctx); if (r[0] != null) return r;
    r = this.stemIng(word, tag, stress == null ? 0.5 : stress, ctx); if (r[0] != null) return r;
    return [null, null];
  }

  static isCurrency(word) {
    if (!word.includes('.')) return true;
    if (word.split('.').length > 2) return false;
    return word.split('.')[1].length < 3;
  }

  /** Phonemes for a list of plain words (number readings etc.), joined by spaces. */
  words(list, unstressed = null) {
    const out = []; let rating = 4;
    for (const w of list) {
      const [ps, r] = this.lookup(w, null, unstressed && unstressed.has(w) ? -2 : null, null);
      if (ps == null) continue;
      out.push(ps); rating = Math.min(rating, r);
    }
    return [out.join(' '), rating];
  }

  getNumber(word, currency) {
    let suffix = (word.match(/[a-z']+$/) || [null])[0];
    if (suffix) word = word.slice(0, -suffix.length);
    const result = [];
    const push = (w, stress = null) => { const r = this.lookup(w, null, stress, null); if (r[0] != null) result.push(r); };
    const extend = (ws) => { for (const w of ws) push(w, w === 'point' ? -2 : null); };
    if (word.startsWith('-')) { push('minus'); word = word.slice(1); }
    if (isDigits(word) && ORDINALS.has(suffix)) extend(ordinal(word));
    else if (!result.length && word.length === 4 && !CURRENCIES[currency] && isDigits(word)) extend(year(word));
    else if (word.split('.').length > 2) {
      // Version numbers / dotted digits: read each part ("3.11.2" → three eleven two, with leading zeros digit by digit).
      for (const num of word.replaceAll(',', '').split('.')) {
        if (!num) continue;
        if (num[0] === '0' || (num.length !== 2 && [...num.slice(1)].some((n) => n !== '0'))) extend([...num].map(digitWord)); else extend(cardinal(num));
      }
    } else if (CURRENCIES[currency] && Lexicon.isCurrency(word)) {
      const units = CURRENCIES[currency];
      let pairs = word.replaceAll(',', '').split('.').map((num, i) => [num ? parseInt(num.padEnd(i ? 2 : 1, '0'), 10) : 0, units[i]]);
      if (pairs.length > 1) { if (pairs[1][0] === 0) pairs = pairs.slice(0, 1); else if (pairs[0][0] === 0) pairs = pairs.slice(1); }
      pairs.forEach(([num, unit], i) => {
        if (i > 0) push('and');
        extend(cardinal(num));
        if (Math.abs(num) !== 1 && !['pence', 'yen', 'sen', 'paisa'].includes(unit)) { const r = this.stemS(`${unit}s`, null, null, null); if (r[0] != null) result.push(r); } else push(unit);
      });
    } else if (isDigits(word)) {
      extend(cardinal(word));
    } else if (!word.includes('.')) {
      const n = word.replaceAll(',', '');
      extend(ORDINALS.has(suffix) ? ordinal(n) : cardinal(n));
    } else {
      const n = word.replaceAll(',', '');
      if (n[0] === '.') extend(['point', ...[...n.slice(1)].map(digitWord)]);
      else { const f = String(parseFloat(n)); extend(f.includes('e') ? decimal(n) : decimal(f.includes('.') ? f : `${f}.0`)); }
    }
    if (!result.length) return [null, null];
    const ps = result.map((r) => r[0]).join(' ');
    const rating = Math.min(...result.map((r) => r[1]));
    if (suffix === 's' || suffix === "'s") return [this._s(ps), rating];
    if (suffix === 'ed' || suffix === "'d") return [this._ed(ps), rating];
    if (suffix === 'ing') return [this._ing(ps), rating];
    return [ps, rating];
  }

  appendCurrency(ps, currency) {
    if (!currency || !CURRENCIES[currency]) return ps;
    const unit = CURRENCIES[currency][0];
    const c = ['yen'].includes(unit) ? this.lookup(unit, null, null, null)[0] : this.stemS(`${unit}s`, null, null, null)[0];
    return c ? `${ps} ${c}` : ps;
  }

  static isNumber(word) {
    if (!/[0-9]/.test(word)) return false;
    for (const s of ['ing', "'d", 'ed', "'s", 'st', 'nd', 'rd', 'th', 's']) if (word.endsWith(s)) { word = word.slice(0, -s.length); break; }
    return [...word].every((c, i) => isDigits(c) || c === ',' || c === '.' || (i === 0 && c === '-'));
  }

  /** Main entry: phonemes for one token (misaki's Lexicon.__call__). */
  call(tk, ctx) {
    let word = (tk.alias == null ? tk.text : tk.alias).replace(/[‘’]/g, "'").normalize('NFKC');
    const stress = word === lower(word) ? null : this.capStresses[word === upper(word) ? 1 : 0];
    const [ps, rating] = this.getWord(word, tk.tag, stress, ctx);
    if (ps != null) return [applyStress(this.appendCurrency(ps, tk.currency), tk.stress), rating];
    if (Lexicon.isNumber(word)) {
      const [nps, nr] = this.getNumber(word, tk.currency);
      return [applyStress(nps, tk.stress), nr];
    }
    return [null, null];
  }
}

/* ------------------------------------------------------------------ */
/* Tokenizer (ours; behaves like the tokenizer misaki relies on for the cases that affect pronunciation)            */
/* ------------------------------------------------------------------ */

// Abbreviations that keep their period as part of the token. "always" ones are safe anywhere; the others only
// when capitalised and followed by another word (so "in the sun." or "say no." still end the sentence).
const ABBREV_ALWAYS = new Set(['mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'vs.', 'etc.', 'e.g.', 'i.e.', 'a.m.', 'p.m.', 'ph.d.', 'u.s.', 'u.k.', 'u.n.', 'e.u.', 'u.s.a.', 'b.c.', 'a.d.',
  'd.c.', 'p.s.', 'inc.', 'ltd.', 'corp.', 'esq.', 'messrs.', 'mme.', 'mlle.', 'jr.', 'sr.', 'approx.', 'dept.', 'blvd.', 'ave.']);
const ABBREV_BEFORE_WORD = new Set(['st.', 'mt.', 'ft.', 'gov.', 'sen.', 'rep.', 'gen.', 'col.', 'capt.', 'lt.', 'sgt.', 'rev.', 'hon.', 'fig.', 'vol.', 'pp.', 'bros.', 'co.', 'no.',
  'mon.', 'tue.', 'tues.', 'wed.', 'thu.', 'thur.', 'thurs.', 'fri.', 'sat.', 'sun.', 'cf.', 'al.']);
const ABBREV_BEFORE_DIGIT = new Set(['jan.', 'feb.', 'mar.', 'apr.', 'jun.', 'jul.', 'aug.', 'sep.', 'sept.', 'oct.', 'nov.', 'dec.', 'no.', 'fig.', 'vol.', 'pp.']);
function keepsPeriod(s, next) {
  const low = lower(s);
  if (ABBREV_ALWAYS.has(low)) return true;
  if (!next) return false;
  if (ABBREV_BEFORE_DIGIT.has(low) && /^\d/.test(next)) return true;
  if (low === 'no.' || low === 'fig.' || low === 'vol.' || low === 'pp.') return false;
  if (ABBREV_BEFORE_WORD.has(low) && s[0] !== low[0] && /^[\p{Lu}\d]/u.test(next)) return true;
  if (ABBREV_BEFORE_DIGIT.has(low) && s[0] !== low[0] && /^\p{Lu}/u.test(next) === false && /^\d/.test(next)) return true;
  return false;
}
const APOS_WORDS = new Set(["'tis", "'twas", "'em", "'cause", "'til", "'till", "'bout", "'round", "'n'", "'cept", "'fraid", "'gainst", "'neath", "'twill", "'twould", "'twere", "'tween", "'twixt", "'nother", "'pon", "'un"]);
const UNIT_RE = /^(-?\d[\d,]*(?:\.\d+)?)(km|cm|mm|nm|kg|mg|lb|lbs|oz|ft|mph|kph|kmh|gb|mb|kb|tb|hz|khz|mhz|ghz|ms|ml|kw|kwh|mw|°c|°f|°|k|m|bn|px|x)$/i;
const PREFIX_RE = /^(?:\.\.\.+|--+|[([{<"“‘«$£€₹¥#¡¿*~`]|…|—|–)/u;
const SUFFIX_RE = /(?:\.\.\.+|--+|[)\]}>"”»,;:!?…%*~—–]|\.)$/u;

function splitChunk(chunk, state, next) {
  const pre = []; const post = [];
  let s = chunk;
  for (;;) {
    if (!s) break;
    const low = lower(s).replace(/[‘’]/g, "'");
    if (keepsPeriod(s, next) || APOS_WORDS.has(low)) break;
    let m = s.match(PREFIX_RE);
    if (m && m[0].length < s.length) { pre.push(m[0]); s = s.slice(m[0].length); continue; }
    if (/^['‘]/.test(s) && s.length > 1 && !APOS_WORDS.has(low.replace(/[^a-z']+$/, ''))) {
      // Opening single quote (not an elision like 'tis).
      pre.push(s[0]); s = s.slice(1); state.singleOpen++; continue;
    }
    m = s.match(SUFFIX_RE);
    if (m && m[0].length < s.length) {
      if (m[0] === '.') {
        const body = s.slice(0, -1);
        // Keep the period on initials ("J."), dotted abbreviations ("U.S.") and known abbreviations.
        const keep = (/^\p{Lu}$/u.test(body) && !!next) || /^(?:\p{L}\.)+\p{L}$/u.test(body) || keepsPeriod(s, next);
        if (keep) break;
      }
      post.unshift(m[0]); s = s.slice(0, -m[0].length); continue;
    }
    if (/['’]$/.test(s) && s.length > 1 && state.singleOpen > 0 && !/s['’]$/i.test(s) && !/in['’]$/i.test(s)) { post.unshift(s[s.length - 1]); s = s.slice(0, -1); state.singleOpen--; continue; }
    if (/['’]$/.test(s) && s.length > 1 && state.singleOpen > 0) { post.unshift(s[s.length - 1]); s = s.slice(0, -1); state.singleOpen--; continue; }
    break;
  }
  // Infixes: hyphens / slashes / dashes between letters, ellipses, "word.Word".
  const core = [];
  if (s) {
    const unit = s.match(UNIT_RE);
    const clitic = s.match(/^(\p{L}[\p{L}'’]*?)(n['’]t|['’](?:m|re|ve|ll|d|s))$/iu);
    if (/^(?:https?:\/\/|www\.)\S+$/i.test(s) || /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(s)) core.push(s);
    else if (unit) core.push(unit[1], unit[2]);
    else if (clitic && !/^(?:o|y|ma|d|l)$/i.test(clitic[1])) {
      // Clitics become their own tokens (should + 've), as in the Penn Treebank convention.
      let stem = clitic[1]; const rest = [clitic[2]];
      const m2 = stem.match(/^(\p{L}+)(n['’]t|['’](?:m|re|ve|ll|d|s))$/iu);
      if (m2) { stem = m2[1]; rest.unshift(m2[2]); }
      core.push(stem, ...rest);
    } else {
      const parts = s.split(/(\.\.\.+|…|—|--+|(?<=\p{L})[-–~](?=\p{L})|(?<=[\p{L}\d])[:<>=/](?=\p{L})|(?<=\p{L}),(?=\p{L})|(?<=\p{Ll})\.(?=\p{Lu}\p{Ll}))/u).filter(Boolean);
      core.push(...parts);
    }
  }
  return [...pre, ...core, ...post];
}

/** text → [{text, ws}] ; ws is ' ' when whitespace follows the token. */
export function tokenize(text) {
  const out = [];
  const state = { singleOpen: 0 };
  const chunks = [...text.matchAll(/(\S+)(\s*)/g)];
  for (let ci = 0; ci < chunks.length; ci++) {
    const m = chunks[ci];
    const pieces = splitChunk(m[1], state, ci + 1 < chunks.length ? chunks[ci + 1][1] : null);
    pieces.forEach((p, i) => out.push({ text: p, ws: i === pieces.length - 1 && m[2] ? ' ' : '' }));
  }
  return out;
}

/** Deterministic tags for punctuation and symbols; returns null for real words (the tagger decides). */
export function punctTag(tok, prev, next) {
  const t = tok.text;
  if (/^[.!?]+$/.test(t) && t.length < 3) return '.';
  if (t === ',') return ',';
  if (/^[([{<]$/.test(t)) return '-LRB-';
  if (/^[)\]}>]$/.test(t)) return '-RRB-';
  if (t === '“' || t === '‘' || t === '«') return '``';
  if (t === '”' || t === '»') return "''";
  if (t === '"' || t === "'" || t === '’') {
    if (t !== '"' && prev && !prev.ws && /\p{L}$/u.test(prev.text) && (!next || tok.ws || !/^\p{L}/u.test(next.text))) return tok.quoteOpen ? '``' : "''";
    return tok.quoteOpen ? '``' : "''";
  }
  if (/^(?:[;:…—–]|\.\.\.+|--+)$/.test(t)) return ':';
  if (t === '-') return (prev && !prev.ws && next && !tok.ws) ? 'HYPH' : ':';
  if (CURRENCIES[t]) return '$';
  if (t === '#') return '#';
  if (t === '%') return 'NN';
  if (t === '&' || t === '+') return 'CC';
  if (t === '/' ) return 'SYM';
  if (EXTRA_SYMBOLS[t]) return 'SYM'; // readable symbol (=, °, ×, ...)
  if (/^[^\p{L}\d]+$/u.test(t)) return 'NFP';
  return null;
}

/* ------------------------------------------------------------------ */
/* Our expansions for things misaki leaves to a fallback               */
/* ------------------------------------------------------------------ */

const UNITS = { km: 'kilometer', cm: 'centimeter', mm: 'millimeter', nm: 'nanometer', kg: 'kilogram', mg: 'milligram', lb: 'pound', lbs: 'pound', oz: 'ounce', ft: 'foot',
  mph: 'miles per hour', kph: 'kilometers per hour', kmh: 'kilometers per hour', gb: 'gigabyte', mb: 'megabyte', kb: 'kilobyte', tb: 'terabyte', hz: 'hertz', khz: 'kilohertz',
  mhz: 'megahertz', ghz: 'gigahertz', ms: 'millisecond', ml: 'milliliter', kw: 'kilowatt', kwh: 'kilowatt hour', mw: 'megawatt', '°c': 'degrees celsius', '°f': 'degrees fahrenheit',
  '°': 'degrees', px: 'pixel' };
const UNIT_INVARIANT = new Set(['hertz', 'kilohertz', 'megahertz', 'gigahertz', 'miles per hour', 'kilometers per hour', 'degrees celsius', 'degrees fahrenheit', 'degrees']);
const ABBREV_WORDS = { 'jan.': 'january', 'feb.': 'february', 'mar.': 'march', 'apr.': 'april', 'jun.': 'june', 'jul.': 'july', 'aug.': 'august', 'sep.': 'september',
  'sept.': 'september', 'oct.': 'october', 'nov.': 'november', 'dec.': 'december', 'mon.': 'monday', 'tue.': 'tuesday', 'tues.': 'tuesday', 'wed.': 'wednesday',
  'thu.': 'thursday', 'thur.': 'thursday', 'thurs.': 'thursday', 'fri.': 'friday', 'sat.': 'saturday', 'sun.': 'sunday', 'prof.': 'professor', 'sr.': 'senior', 'jr.': 'junior',
  'mt.': 'mount', 'inc.': 'incorporated', 'ltd.': 'limited', 'co.': 'company', 'corp.': 'corporation', 'gov.': 'governor', 'sen.': 'senator', 'rep.': 'representative',
  'gen.': 'general', 'col.': 'colonel', 'capt.': 'captain', 'lt.': 'lieutenant', 'sgt.': 'sergeant', 'rev.': 'reverend', 'hon.': 'honorable', 'ave.': 'avenue',
  'blvd.': 'boulevard', 'dept.': 'department', 'approx.': 'approximately', 'fig.': 'figure', 'vol.': 'volume', 'pp.': 'pages', 'min.': 'minimum', 'max.': 'maximum',
  'bros.': 'brothers', 'no.': 'number', 'e.g.': 'for example', 'i.e.': 'that is', 'ft.': 'feet', 'est.': 'established', 'messrs.': 'messieurs', 'cf.': 'compare' };
const stripDiacritics = (s) => s.normalize('NFD').replace(/\p{M}+/gu, '').replace(/ß/g, 'ss').replace(/[æÆ]/g, 'ae').replace(/[œŒ]/g, 'oe').replace(/[øØ]/g, 'o').replace(/[đĐ]/g, 'd').replace(/[łŁ]/g, 'l').replace(/[þÞ]/g, 'th').replace(/[ðÐ]/g, 'd');

/* ------------------------------------------------------------------ */
/* Heteronym context rules (ours): fix common tagger slips and pick senses a part-of-speech tag can't tell apart */
/* ------------------------------------------------------------------ */

const HETERO_VERBS = new Set(['wind', 'winds', 'close', 'closes', 'contract', 'contracts', 'record', 'records', 'object', 'objects', 'present', 'presents',
  'produce', 'produces', 'refuse', 'refuses', 'permit', 'permits', 'conduct', 'conducts', 'suspect', 'suspects', 'rebel', 'rebels', 'insult', 'insults',
  'increase', 'increases', 'progress', 'project', 'projects', 'desert', 'deserts', 'live', 'lives', 'bow', 'bows', 'tear', 'tears', 'use', 'uses', 'lead', 'leads',
  'separate', 'separates', 'estimate', 'estimates', 'graduate', 'graduates', 'perfect', 'abuse', 'excuse', 'excuses', 'house', 'houses', 'convert', 'converts',
  'export', 'exports', 'import', 'imports', 'subject', 'subjects', 'conflict', 'contest', 'combat', 'compound', 'decrease', 'discount', 'escort', 'extract', 'survey']);
const BE = new Set(['is', 'are', 'was', 'were', 'be', 'been', 'being', "'s", "'re", 'am', "'m", 'seem', 'seems', 'seemed', 'looks', 'looked', 'felt']);
const MUSIC = /^(play|plays|played|playing|player|players|guitar|guitars|band|bands|jazz|drum|drums|drummer|singer|music|musical|clef|line|note|notes|speaker|speakers|boost|amp|solo|violin|cello|tuba|voice|baritone|tenor|treble|chord|chords|riff|riffs|groove|funk|orchestra|concert|song|songs|melody)$/i;
const FISH = /^(fish|fishing|caught|catch|lake|lakes|river|rivers|pond|sea|striped|largemouth|smallmouth|trout|angler|anglers|bait|hook)$/i;
const METAL = /^(pipe|pipes|paint|poisoning|ore|weight|weights|bullet|bullets|shot|pencil|pencils|acetate|crystal|lined|roof|roofing|sheet|sheets|levels|contamination|exposure|free|based|mine|mines|mining|smelter|toxic|heavy)$/i;
const BOW_NOD = /^(audience|stage|crowd|applause|curtain|show|king|queen|respect|head|heads|deeply|low|before|graciously|politely|thanks|performance|bowing|ovation)$/i;
const BOW_TIE = /^(arrow|arrows|archer|archery|tie|tied|ribbon|ribbons|hair|violin|violinist|cello|string|strings|knot|gift|present|rainbow|crossbow)$/i;

/** Returns per-token phoneme overrides; may also correct `tags` in place. */
export function senseRules(words, tags) {
  const lw = words.map((w) => w.toLowerCase().replace(/[‘’]/g, "'"));
  const out = new Array(words.length).fill(null);
  const any = (re, from, to) => { for (let k = Math.max(0, from); k < Math.min(lw.length, to); k++) if (re.test(lw[k])) return true; return false; };
  for (let i = 0; i < lw.length; i++) {
    const w = lw[i], prev = lw[i - 1] || '', pt = tags[i - 1] || '', nt = tags[i + 1] || '', t = tags[i] || '';
    if (!t || /^[^A-Z]/.test(t)) continue;
    // "the roads wind through...", "the shops close at...": plural noun / pronoun subject + heteronym tagged as noun/adjective
    if (HETERO_VERBS.has(w) && /^(NN|JJ)/.test(t) && (pt === 'NNS' || /^(we|they|you|i)$/.test(prev)) && (!nt || /^(IN|RB|RP|DT|PRP|PRP\$|TO|WRB|CD|\.|,|:|CC)$/.test(nt))) tags[i] = 'VBP';
    // "collects refuse", "made progress": heteronym tagged as verb right after another verb (not an auxiliary/infinitive)
    else if (HETERO_VERBS.has(w) && /^VB[PZ]?$/.test(t) && /^VB[DZPN]?$/.test(pt) && !BE.has(prev) && !/^(do|does|did|will|would|can|could|should|shall|may|might|must|to|help|let|make|made|helps)$/.test(prev) && !/^(RP|PRP|PRP\$|DT)$/.test(nt)) tags[i] = 'NN';
    // "we are used to the noise" (accustomed) vs "it is used to cut" (passive): look past "to"
    if (w === 'used' && (BE.has(prev) || /^(get|gets|got|getting|become|became)$/.test(prev)) && lw[i + 1] === 'to' && /^(DT|PRP\$|PRP|NN|NNS|NNP|VBG|JJ|CD)$/.test(tags[i + 2] || '')) tags[i] = 'JJ';
    // "the details were minute": adjective after a form of "be"
    if (w === 'minute' && BE.has(prev) && !/^NN/.test(nt)) tags[i] = 'JJ';
    // "the invalid stayed": determiner + invalid + verb
    if (w === 'invalid' && /^(the|an|this|that)$/.test(prev) && /^VB/.test(nt)) tags[i] = 'NN';
    if (w === 'bass' || w === 'basses') {
      if (any(MUSIC, i - 6, i + 6) && !any(FISH, i - 6, i + 6)) tags[i] = 'JJ'; // musical sense is stored under ADJ
    }
    if ((w === 'bow' || w === 'bows') && /^NN/.test(tags[i])) {
      if (any(BOW_NOD, i - 6, i + 6) && !any(BOW_TIE, i - 6, i + 6)) tags[i] = 'VB'; // "took a bow": the /aʊ/ sense is stored under VERB
    }
    if ((w === 'tear' || w === 'tears') && /^NN/.test(tags[i]) && /^(in|on|along|through)$/.test(lw[i + 1] || '') && !any(/^(cheek|cheeks|eye|eyes|cry|cried|crying|wept|sad|joy)$/i, i - 6, i + 6)) tags[i] = 'VB'; // "a tear in his jacket"
    if (w === 'lead' && /^(NN|JJ)/.test(tags[i]) && (/^(of|with|and|from)$/.test(prev) && any(METAL, i - 4, i + 3) || METAL.test(lw[i + 1] || '') || /^(made|lined)$/.test(lw[i - 2] || '') && prev === 'of')) out[i] = 'lˈɛd';
  }
  return out;
}

export class G2P {
  /**
   * @param {object} o
   * @param {boolean} o.british
   * @param {Map} o.gold    parsed gold lexicon
   * @param {Map} [o.extra] parsed secondary lexicon (CMUdict-derived)
   * @param {(tokens:{text:string}[])=>string[]} [o.tagger] part-of-speech tagger (Penn tags)
   * @param {(word:string)=>string|null} [o.lts] letter-to-sound for unknown words
   */
  constructor({ british = false, gold, extra = null, tagger = null, lts = null }) {
    this.british = british;
    this.lexicon = new Lexicon({ british, gold, extra });
    this.tagger = tagger;
    this.lts = lts;
    this.cache = new Map();
  }

  /* ---- unknown words ---- */

  /** Phonemes of a dictionary word (incl. regular -s/-ed/-ing forms), or null. */
  wordPs(w) {
    const r = this.lexicon.getWord(w, null, null, { futureVowel: null, futureTo: false });
    return r[0] && r[1] >= 3 ? r[0] : null;
  }

  /** Split an unknown word into a known first part and a known (possibly inflected) second part:
   *  "merchantship" → merchant + ship, "microservices" → micro + services. */
  compound(word) {
    const lx = this.lexicon;
    const n = word.length;
    if (n < 7) return null;
    let best = null;
    for (let i = 3; i <= n - 3; i++) {
      const a = word.slice(0, i), b = word.slice(i);
      const pa = lx.golds.get(a);
      if (typeof pa !== 'string' || !hasAny(pa, VOWELS)) continue;
      const pb = lx.golds.has(b) || b.length >= 4 ? this.wordPs(b) : null;
      if (!pb || !hasAny(pb, VOWELS)) continue;
      const score = Math.min(a.length, b.length) + (lx.golds.has(b) ? 0.5 : 0);
      if (!best || score > best.score) {
        const first = pa.includes(PRIMARY) ? pa : applyStress(pa, 2);
        best = { score, ps: first + applyStress(pb.includes(PRIMARY) || pb.includes(SECONDARY) ? pb : applyStress(pb, 2), -1) };
      }
    }
    return best && best.score >= 4 ? best.ps : null;
  }

  unknownWord(word, tag, stress) {
    // 1. diacritics (café → cafe), 2. compound of two dictionary words, 3. neural letter-to-sound.
    const key = `${word}|${stress}`;
    if (this.cache.has(key)) return this.cache.get(key);
    let ps = null; let rating = 2;
    const plain = stripDiacritics(word).replace(/[‘’]/g, "'");
    const ctx = { futureVowel: null, futureTo: false };
    if (plain !== word && plain) { const r = this.lexicon.call({ text: plain, tag, alias: null, stress: null, currency: null }, ctx); if (r[0] != null) [ps, rating] = r; }
    const letters = lower(plain).replace(/[^a-z']/g, '').replace(/^'+|'+$/g, '');
    if (ps == null && letters) {
      // possessive / plural of an unknown stem is handled by the model on the stem
      let stem = letters, suf = null;
      if (/[a-z]'s$/.test(stem)) { stem = stem.slice(0, -2); suf = 's'; }
      stem = stem.replaceAll("'", '');
      let base = null;
      const orig = plain.replace(/['’]s$/, '');
      let m;
      if ((m = orig.match(/^O['’](\p{Lu}\p{Ll}+)$/u))) { const r = this.wordPs(m[1]); if (r) base = `ˌO${r.includes(PRIMARY) ? r : applyStress(r, 2)}`; }
      if (base == null && (m = orig.match(/^(Ma?c)(\p{Lu}\p{Ll}{2,})$/u))) { const r = this.wordPs(m[2]); if (r) base = `${m[1].length === 3 ? 'mæk' : 'mək'}${r.includes(PRIMARY) ? r : applyStress(r, 2)}`; }
      if (base == null && stem.length >= 7) base = this.compound(stem);
      if (base == null && this.lts && stem) base = this.lts(stem);
      if (base == null && stem) { const r = this.lexicon.getNNP(stem); base = r[0]; rating = 1; }
      if (base != null && suf) base = this.lexicon._s(base);
      if (base != null) ps = applyStress(base, stress != null && stress >= 2 && base.includes(PRIMARY) ? null : stress);
    }
    const r = [ps, ps == null ? null : rating];
    if (this.cache.size < 20000) this.cache.set(key, r);
    return r;
  }

  numberWords(n) { n = n.replace(/,/g, ''); return n.includes('.') ? decimal(n) : cardinal(n); }

  /** Whole-chunk patterns that are neither dictionary words nor plain numbers. Returns list of words to read, or null. */
  expandChunk(text, nextText) {
    let m;
    const low = lower(text);
    if (ABBREV_WORDS[low] && text.endsWith('.')) {
      if (low === 'st.') return null;
      return ABBREV_WORDS[low].split(' ');
    }
    if (low === 'st.') return [/^\p{Lu}/u.test(nextText || '') ? 'saint' : 'street'];
    if (/^(?:https?:\/\/)?(?:[\w-]+\.)+(?:com|org|net|edu|gov|io|ai|co|uk|in|de|fr|info|app|dev|me|tv|us|ca|au)(?:\/\S*)?$/i.test(text) || /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(text)) {
      // Web and email addresses: read each part; short or unpronounceable parts are spelled out.
      const out = [];
      const body = text.replace(/^https?:\/\//i, (p) => { out.push(...[...p.toLowerCase().startsWith('https') ? 'HTTPS' : 'HTTP']); return ''; }).replace(/\/$/, '');
      for (const part of body.split(/([.@/\-_+])/)) {
        if (!part) continue;
        if (part === '.') out.push('dot'); else if (part === '@') out.push('at'); else if (part === '/') out.push('slash'); else if (part === '-') out.push('dash'); else if (part === '_') out.push('underscore'); else if (part === '+') out.push('plus');
        else if (/^\d+$/.test(part)) out.push(...[...part].map(digitWord));
        else if (part.length <= 3 && !/^(com|org|net|app|dev)$/i.test(part) || !/[aeiouy]/i.test(part)) out.push(...[...upper(part)]);
        else out.push(lower(part));
      }
      return out;
    }
    if ((m = text.match(/^(-?\d[\d,]*(?:\.\d+)?)°([CF])?$/))) {
      const num = m[1].startsWith('-') ? ['minus', ...this.numberWords(m[1].slice(1))] : this.numberWords(m[1]);
      return [...num, /^1(?:\.0+)?$/.test(m[1]) ? 'degree' : 'degrees', ...(m[2] ? [m[2] === 'C' ? 'celsius' : 'fahrenheit'] : [])];
    }
    if ((m = text.match(/^(\d{3})-(\d{4})$/)) || (m = text.match(/^\(?(\d{3})\)?[-.](\d{3})[-.](\d{4})$/))) return m.slice(1).map((g) => [...g].map(digitWord)).flat();
    if ((m = text.match(/^(\d{1,4})[-–](\d{1,4})$/)) && +m[2] > +m[1]) {
      const rd = (x) => (x.length === 4 && +x >= 1100 && +x <= 2099 ? year(x) : cardinal(x));
      return [...rd(m[1]), 'to', ...rd(m[2])];
    }
    if ((m = text.match(/^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/))) {
      const h = +m[1], mi = +m[2];
      const w = [...cardinal(h)];
      if (mi === 0) { if (h >= 1 && h <= 12 && !/^[ap]\.?m\.?/i.test(nextText || '') && !m[3]) w.push("o'clock"); else if (h > 12 || h === 0) w.push('hundred'); } else if (mi < 10) w.push('oh', ...cardinal(mi)); else w.push(...cardinal(mi));
      if (m[3]) w.push('and', ...cardinal(+m[3]), +m[3] === 1 ? 'second' : 'seconds');
      return w;
    }
    if ((m = text.match(/^(\d+)\/(\d+)$/))) {
      const a = +m[1], b = +m[2];
      if (b === 2) return [...cardinal(a), a === 1 ? 'half' : 'halves'];
      if (b === 4) return [...cardinal(a), a === 1 ? 'quarter' : 'quarters'];
      if (b > 0 && b <= 100 && a < b) { const o = ordinal(b); if (a !== 1) o[o.length - 1] += 's'; return [...cardinal(a), ...o]; }
      return [...cardinal(a), 'slash', ...cardinal(b)];
    }
    if ((m = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/))) {
      return [...cardinal(+m[1]), ...cardinal(+m[2]), ...(m[3].length === 4 ? year(m[3]) : cardinal(+m[3]))];
    }
    return null;
  }

  /* ---- pipeline ---- */

  retokenize(tokens) {
    const words = [];
    let currency = null;
    tokens.forEach((token, i) => {
      let tks;
      if (token.alias == null && token.phonemes == null && !token.expand) {
        tks = subtokenize(token.text).map((t) => ({ ...token, text: t, ws: '', isHead: true, prespace: false }));
        if (!tks.length) tks = [{ ...token }];
      } else tks = [token];
      tks[tks.length - 1].ws = token.ws;
      tks.forEach((tk, j) => {
        if (tk.alias != null || tk.phonemes != null || tk.expand) { /* keep */ } else if (tk.tag === '$' && CURRENCIES[tk.text]) { currency = tk.text; tk.phonemes = ''; tk.rating = 4; } else if (tk.tag === ':' && (tk.text === '-' || tk.text === '–')) { tk.phonemes = '—'; tk.rating = 3; } else if (PUNCT_TAGS.has(tk.tag) && !/^[a-z]+$/i.test(tk.text)) {
          tk.phonemes = PUNCT_TAG_PHONEMES[tk.tag] != null ? PUNCT_TAG_PHONEMES[tk.tag] : [...tk.text].filter((c) => PUNCTS.has(c)).join('');
          tk.rating = 4;
        } else if (currency != null) {
          if (tk.tag !== 'CD') currency = null;
          else if (j + 1 === tks.length && (i + 1 === tokens.length || tokens[i + 1].tag !== 'CD')) tk.currency = currency;
        } else if (j > 0 && j < tks.length - 1 && tk.text === '2' && isAlpha(tks[j - 1].text.slice(-1) + tks[j + 1].text[0])) tk.alias = 'to';
        if (tk.alias != null || tk.phonemes != null || tk.expand) words.push(tk);
        else if (words.length && Array.isArray(words[words.length - 1]) && !words[words.length - 1][words[words.length - 1].length - 1].ws) { tk.isHead = false; words[words.length - 1].push(tk); } else words.push(tk.ws ? tk : [tk]);
      });
    });
    return words.map((w) => (Array.isArray(w) && w.length === 1 ? w[0] : w));
  }

  static tokenContext(ctx, ps, token) {
    let vowel = ctx.futureVowel;
    if (ps) for (const c of ps) { if (NON_QUOTE_PUNCTS.has(c)) { vowel = null; break; } if (VOWELS.has(c)) { vowel = true; break; } if (CONSONANTS.has(c)) { vowel = false; break; } }
    const futureTo = token.text === 'to' || token.text === 'To' || (token.text === 'TO' && (token.tag === 'TO' || token.tag === 'IN'));
    return { futureVowel: vowel, futureTo };
  }

  static mergeTokens(tokens, unk = null) {
    const stress = new Set(tokens.map((t) => t.stress).filter((s) => s != null));
    const currency = tokens.map((t) => t.currency).filter((c) => c != null);
    let phonemes = null;
    if (unk != null) {
      phonemes = '';
      for (const tk of tokens) {
        if (tk.prespace && phonemes && !/\s$/.test(phonemes) && tk.phonemes) phonemes += ' ';
        phonemes += tk.phonemes == null ? unk : tk.phonemes;
      }
    }
    const weight = (tk) => { let n = 0; for (const c of tk.text) n += c === lower(c) ? 1 : 2; return n; };
    let tagTok = tokens[0];
    for (const tk of tokens) if (weight(tk) > weight(tagTok)) tagTok = tk;
    const ratings = tokens.map((t) => t.rating);
    return {
      text: tokens.slice(0, -1).map((t) => t.text + t.ws).join('') + tokens[tokens.length - 1].text,
      tag: tagTok.tag, ws: tokens[tokens.length - 1].ws, phonemes,
      isHead: tokens[0].isHead, alias: null, stress: stress.size === 1 ? [...stress][0] : null,
      currency: currency.length ? currency.sort().pop() : null, prespace: tokens[0].prespace,
      rating: ratings.some((r) => r == null) ? null : Math.min(...ratings),
    };
  }

  static resolveTokens(tokens) {
    const text = tokens.slice(0, -1).map((t) => t.text + t.ws).join('') + tokens[tokens.length - 1].text;
    const kinds = new Set();
    for (const c of text) if (!SUBTOKEN_JUNKS.has(c)) kinds.add(/\p{L}/u.test(c) ? 0 : isDigits(c) ? 1 : 2);
    const prespace = text.includes(' ') || text.includes('/') || kinds.size > 1;
    tokens.forEach((tk, i) => {
      if (tk.phonemes == null) {
        if (i === tokens.length - 1 && NON_QUOTE_PUNCTS.has(tk.text)) { tk.phonemes = tk.text; tk.rating = 3; } else if ([...tk.text].every((c) => SUBTOKEN_JUNKS.has(c))) { tk.phonemes = ''; tk.rating = 3; }
      } else if (i > 0) tk.prespace = prespace;
    });
    if (prespace) return;
    const indices = [];
    tokens.forEach((tk, i) => { if (tk.phonemes) indices.push([tk.phonemes.includes(PRIMARY) ? 1 : 0, stressWeight(tk.phonemes), i]); });
    if (indices.length === 2 && tokens[indices[0][2]].text.length === 1) { const i = indices[1][2]; tokens[i].phonemes = applyStress(tokens[i].phonemes, -0.5); return; }
    if (indices.length < 2 || indices.reduce((s, x) => s + x[0], 0) <= Math.floor((indices.length + 1) / 2)) return;
    indices.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, , i] of indices.slice(0, Math.floor(indices.length / 2))) tokens[i].phonemes = applyStress(tokens[i].phonemes, -0.5);
  }

  /** Read a list of plain words through the lexicon (used by our expansions). */
  readWords(list, ctx0) {
    const out = [];
    let ctx = ctx0;
    for (let i = list.length - 1; i >= 0; i--) {
      const w = list[i];
      let [ps] = this.lexicon.call({ text: w, tag: null, alias: null, stress: null, currency: null }, ctx);
      if (ps == null) [ps] = this.unknownWord(w, null, null);
      if (ps) { out.unshift(ps); ctx = G2P.tokenContext(ctx, ps, { text: w, tag: null }); }
    }
    return [out.join(' '), ctx];
  }

  /**
   * @param {string} text one sentence or short passage
   * @returns {{phonemes:string, tokens:object[]}}
   */
  convert(text) {
    text = text.replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/\u2212(?=\d)/g, '-').replace(/(\d)\s+°\s*([CF])\b/g, '$1°$2').replace(/\s+/g, ' ').trim();
    if (!text) return { phonemes: '', tokens: [] };
    const raw = tokenize(text);
    // quote direction for straight quotes
    let dq = 0;
    raw.forEach((t, i) => {
      if (t.text === '"') { t.quoteOpen = dq % 2 === 0; dq++; } else if (t.text === "'" || t.text === '’') { const prev = raw[i - 1]; t.quoteOpen = !prev || !!prev.ws || /^[([{“"]$/.test(prev.text); }
    });
    const pt = raw.map((t, i) => punctTag(t, raw[i - 1], raw[i + 1]));
    let tags = pt;
    if (this.tagger) { const tg = this.tagger(raw.map((t) => t.text), pt); tags = pt.map((p, i) => p || tg[i]); } else tags = pt.map((p, i) => p || (/^-?\d/.test(raw[i].text) ? 'CD' : null));
    const sense = senseRules(raw.map((t) => t.text), tags);
    const tokens = raw.map((t, i) => ({ text: t.text, tag: tags[i], ws: t.ws, phonemes: sense[i] || null, rating: sense[i] ? 4 : null, alias: null, stress: null, currency: null, isHead: true, prespace: false }));

    // Our expansions on whole tokens (abbreviations, times, fractions, dates, units).
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      const next = tokens[i + 1];
      const prev = tokens[i - 1];
      const low = lower(tk.text);
      const spacedUnit = prev && prev.ws && /^-?\d[\d,.]*$/.test(prev.text) && /^(?:km|cm|mm|kg|mg|lb|lbs|oz|ft|mph|kph|ml|kwh|khz|mhz|ghz)$/.test(tk.text);
      if (prev && (!prev.ws || spacedUnit) && /^-?\d[\d,.]*$/.test(prev.text) && UNITS[low] != null && (tk.tag !== 'CD' || low.startsWith('°'))) {
        const one = /^1(?:\.0+)?$/.test(prev.text);
        let words = UNITS[low];
        if (!one && !UNIT_INVARIANT.has(words)) words = words === 'foot' ? 'feet' : words.replace(/^(\S+)/, '$1s');
        tk.expand = words.split(' '); prev.ws = ' ';
      } else if (prev && !prev.ws && /^\d/.test(prev.text) && /^(k|m|bn|x)$/i.test(tk.text)) {
        tk.expand = [{ k: 'thousand', m: 'million', bn: 'billion', x: 'times' }[low]]; prev.ws = ' ';
        // "$5m" → five million dollars: let the currency attach after the multiplier
        if (low !== 'x' && tokens[i - 2] && CURRENCIES[tokens[i - 2].text] && !tokens[i - 2].ws) { tk.currencyAfter = tokens[i - 2].text; tokens[i - 2].skipCurrency = true; }
      } else {
        const ex = this.expandChunk(tk.text, next ? next.text : '');
        if (ex) tk.expand = ex;
      }
    }

    let words = this.retokenize(tokens.filter((t) => !t.skipCurrency));
    let ctx = { futureVowel: null, futureTo: false };
    for (let wi = words.length - 1; wi >= 0; wi--) {
      const w = words[wi];
      if (!Array.isArray(w)) {
        if (w.phonemes == null) {
          if (w.expand) {
            const [ps, c2] = this.readWords(w.expand, ctx);
            w.phonemes = w.currencyAfter ? this.lexicon.appendCurrency(ps, w.currencyAfter) : ps; w.rating = 3; ctx = c2; continue;
          }
          [w.phonemes, w.rating] = this.lexicon.call(w, ctx);
          if (w.phonemes == null) [w.phonemes, w.rating] = this.fallbackToken(w, ctx);
        }
        ctx = G2P.tokenContext(ctx, w.phonemes, w);
        continue;
      }
      if (w[0].expand && w.every((t) => t.expand === w[0].expand)) {
        const [ps, c2] = this.readWords(w[0].expand, ctx);
        w[0].phonemes = ps; w[0].rating = 3; for (const x of w.slice(1)) { x.phonemes = ''; x.rating = 3; }
        ctx = c2; continue;
      }
      let left = 0, right = w.length;
      while (left < right) {
        const span = w.slice(left, right);
        const tk = span.some((t) => t.alias != null || t.phonemes != null) ? null : G2P.mergeTokens(span);
        const [ps, rating] = tk == null ? [null, null] : this.lexicon.call(tk, ctx);
        if (ps != null) {
          w[left].phonemes = ps; w[left].rating = rating;
          for (const x of w.slice(left + 1, right)) { x.phonemes = ''; x.rating = rating; }
          ctx = G2P.tokenContext(ctx, ps, tk);
          right = left; left = 0;
        } else if (left + 1 < right) left += 1;
        else {
          right -= 1;
          const t = w[right];
          if (t.phonemes == null) {
            if ([...t.text].every((c) => SUBTOKEN_JUNKS.has(c))) { t.phonemes = ''; t.rating = 3; } else {
              // misaki hands the whole word to its fallback here; we resolve just this piece.
              [t.phonemes, t.rating] = this.fallbackToken(t, ctx);
              if (t.phonemes == null) { t.phonemes = ''; t.rating = 1; }
              ctx = G2P.tokenContext(ctx, t.phonemes, t);
            }
          }
          left = 0;
        }
      }
      G2P.resolveTokens(w);
    }
    const merged = words.map((w) => (Array.isArray(w) ? G2P.mergeTokens(w, '') : w));
    for (const tk of merged) if (tk.phonemes) tk.phonemes = tk.phonemes.replaceAll('ɾ', 'T').replaceAll('ʔ', 't');
    const phonemes = merged.map((tk) => (tk.phonemes == null ? '' : tk.phonemes) + tk.ws).join('').replace(/ {2,}/g, ' ').trim();
    return { phonemes, tokens: merged };
  }

  /** A single token the lexicon could not read. */
  fallbackToken(tk, ctx) {
    const text = tk.text.replace(/[‘’]/g, "'");
    if (EXTRA_SYMBOLS[text] != null) { if (!EXTRA_SYMBOLS[text]) return ['', 3]; return [this.readWords(EXTRA_SYMBOLS[text].split(' '), ctx)[0], 3]; }
    if (CURRENCIES[text]) return [this.lexicon.stemS(`${CURRENCIES[text][0]}s`, null, null, null)[0] || '', 3];
    if (/\p{L}/u.test(text)) {
      const word = text.normalize('NFKC');
      const stress = word === lower(word) ? null : (word === upper(word) ? 2 : 0.5);
      // Unknown ALL-CAPS short tokens are initialisms.
      if (word.length <= 5 && word === upper(word) && /^[A-Z]+$/.test(word)) { const r = this.lexicon.getNNP(word); if (r[0] != null) return r; }
      const r = this.unknownWord(word, tk.tag, stress);
      if (r[0] != null) return r;
      return [null, null];
    }
    if (/\d/.test(text)) { const digits = text.replace(/\D/g, ''); return [this.readWords([...digits].map(digitWord), ctx)[0], 2]; }
    if ([...text].every((c) => PUNCTS.has(c))) return [text, 3];
    return ['', 1];
  }
}

export { Lexicon, ordinalWord };
