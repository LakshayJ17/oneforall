// Numbers ⇄ words and Roman numerals. Pure logic (BigInt, so arbitrarily large integers are exact).

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion',
  'decillion', 'undecillion', 'duodecillion', 'tredecillion', 'quattuordecillion', 'quindecillion', 'sexdecillion', 'septendecillion',
  'octodecillion', 'novemdecillion', 'vigintillion'];
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

function below1000(n, and) {
  const parts = [];
  const h = Math.floor(n / 100), r = n % 100;
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) {
    const w = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : '');
    parts.push(h && and ? `and ${w}` : w);
  }
  return parts.join(' ');
}

/**
 * Integer (BigInt | string | number) → English words.
 * system: 'intl' (thousand, million, billion...) or 'indian' (thousand, lakh, crore). and: British "one hundred and five".
 */
export function intToWords(value, { system = 'intl', and = false } = {}) {
  let n = typeof value === 'bigint' ? value : BigInt(value);
  if (n === 0n) return 'zero';
  const neg = n < 0n; if (neg) n = -n;
  let out;
  if (system === 'indian') out = indian(n, and);
  else {
    const groups = [];
    while (n > 0n) { groups.push(Number(n % 1000n)); n /= 1000n; }
    if (groups.length > SCALES.length) throw new RangeError('Number too large');
    const parts = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      if (!groups[i]) continue;
      // "one thousand and five": British style adds "and" before a final group below 100 as well
      const needAnd = and && i === 0 && groups[i] < 100 && parts.length > 0;
      parts.push((needAnd ? 'and ' : '') + below1000(groups[i], and) + (SCALES[i] ? ` ${SCALES[i]}` : ''));
    }
    out = parts.join(' ');
  }
  return neg ? `minus ${out}` : out;
}

function indian(n, and) {
  const CRORE = 10000000n;
  if (n >= CRORE) {
    const rest = n % CRORE;
    const head = `${indian(n / CRORE, and)} crore`;
    if (!rest) return head;
    return `${head} ${rest < 100n && and ? 'and ' : ''}${indian(rest, and)}`;
  }
  const x = Number(n);
  const parts = [];
  const lakh = Math.floor(x / 100000), th = Math.floor((x % 100000) / 1000), r = x % 1000;
  if (lakh) parts.push(`${below1000(lakh, and)} lakh`);
  if (th) parts.push(`${below1000(th, and)} thousand`);
  if (r) parts.push((and && r < 100 && parts.length ? 'and ' : '') + below1000(r, and));
  return parts.join(' ');
}

/** Cardinal words → ordinal words ("twenty-one" → "twenty-first"). */
export function toOrdinalWords(words) {
  const m = /^(.*?)([a-z]+)$/.exec(words);
  const last = m[2];
  const o = ORD[last] || (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return m[1] + o;
}
/** 1 → "1st", 22 → "22nd", 113 → "113th". */
export function ordinalSuffix(value) {
  const n = BigInt(value); const a = n < 0n ? -n : n;
  const t = Number(a % 100n), u = Number(a % 10n);
  return `${n}${t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'}`;
}

/** Parse user input like "1,234.50", "-12", "1e6" into { neg, int: BigInt, frac: '50' } or null. */
export function parseNumber(str) {
  let s = String(str).trim().replace(/[\s,_]/g, '').replace(/−/g, '-');
  const e = /^([+-]?\d*\.?\d*)[eE]([+-]?\d+)$/.exec(s);
  if (e) {
    const exp = parseInt(e[2], 10);
    if (Math.abs(exp) > 400) return null;
    let [i, f = ''] = e[1].replace(/^[+-]/, '').split('.');
    const sign = e[1].startsWith('-') ? '-' : '';
    if (exp >= 0) { const moved = (f + '0'.repeat(exp)).slice(0, exp); i += moved; f = f.slice(exp); }
    else { const pad = '0'.repeat(-exp) + i; i = pad.slice(0, pad.length + exp) ; f = pad.slice(pad.length + exp) + f; }
    s = `${sign}${i || '0'}${f ? `.${f}` : ''}`;
  }
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (!m[2] && !m[3])) return null;
  const int = BigInt(m[2] || '0');
  const frac = (m[3] || '').replace(/0+$/, '');
  return { neg: m[1] === '-' && (int !== 0n || frac !== ''), int, frac };
}

/** Any decimal → words: "twelve point three four". */
export function numberToWords(str, opts = {}) {
  const p = parseNumber(str);
  if (!p) return null;
  let out = intToWords(p.int, opts);
  if (p.frac) out += ` point ${[...p.frac].map((d) => ONES[+d]).join(' ')}`;
  return p.neg ? `minus ${out}` : out;
}

export const CURRENCIES = {
  USD: ['dollar', 'dollars', 'cent', 'cents', 'intl'], EUR: ['euro', 'euros', 'cent', 'cents', 'intl'], GBP: ['pound', 'pounds', 'penny', 'pence', 'intl'],
  INR: ['rupee', 'rupees', 'paisa', 'paise', 'indian'], AUD: ['dollar', 'dollars', 'cent', 'cents', 'intl'], CAD: ['dollar', 'dollars', 'cent', 'cents', 'intl'],
  AED: ['dirham', 'dirhams', 'fils', 'fils', 'intl'], SGD: ['dollar', 'dollars', 'cent', 'cents', 'intl'], PKR: ['rupee', 'rupees', 'paisa', 'paise', 'indian'],
  BDT: ['taka', 'taka', 'poisha', 'poisha', 'indian'], ZAR: ['rand', 'rand', 'cent', 'cents', 'intl'], JPY: ['yen', 'yen', '', '', 'intl'],
};
const title = (s) => s.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bAnd\b/g, 'and');

/**
 * Amount → cheque wording. style 'words': "One thousand two hundred rupees and fifty paise only";
 * style 'fraction': "One thousand two hundred and 50/100 dollars". Rounds to 2 decimals (half up).
 */
export function amountInWords(str, { currency = 'USD', system, and = false, style = 'words', only = true } = {}) {
  const p = parseNumber(str);
  if (!p) return null;
  const c = CURRENCIES[currency] || CURRENCIES.USD;
  const sys = system || c[4];
  const noMinor = !c[2];
  // round to minor units
  const f = (p.frac + '000').slice(0, 3);
  let minor = noMinor ? 0 : Number(f.slice(0, 2)) + (f[2] >= '5' ? 1 : 0);
  let major = p.int + (noMinor && f[0] >= '5' ? 1n : 0n);
  if (minor === 100) { minor = 0; major += 1n; }
  const majorWords = intToWords(major, { system: sys, and });
  let out;
  if (style === 'fraction') out = `${majorWords} and ${String(minor).padStart(2, '0')}/100 ${c[1]}`;
  else {
    out = `${majorWords} ${major === 1n ? c[0] : c[1]}`;
    if (minor) out += ` and ${intToWords(minor, { system: sys })} ${minor === 1 ? c[2] : c[3]}`;
  }
  if (p.neg && (major !== 0n || minor)) out = `minus ${out}`;
  return title(out) + (only ? ' Only' : '');
}

/* ------------------------------ Roman numerals ------------------------------ */
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const OVER = '̅'; // combining overline = ×1000 (vinculum)
const basic = (n) => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; };

/** 1 ... 3,999,999. Values of 4000 and up use an overline (×1000) on the thousands part. */
export function toRoman(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 3999999) return null;
  if (n <= 3999) return basic(n);
  const th = Math.floor(n / 1000), rest = n % 1000;
  // Keep up to MMM plain when the thousands part would otherwise need an overlined I...III
  return [...basic(th)].map((ch) => ch + OVER).join('') + basic(rest);
}

/** Strict parser: accepts only the canonical form (so "IIII" and "VX" are rejected). Overlined letters or "_X" mean ×1000. */
export function fromRoman(str) {
  let s = String(str).trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return null;
  // "_X" alternative notation for overline
  s = s.replace(/_([IVXLCDM])/g, `$1${OVER}`);
  let over = '', plain = '';
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    if (!/[IVXLCDM]/.test(chars[i])) return null;
    if (chars[i + 1] === OVER || chars[i + 1] === '‾') { if (plain) return null; over += chars[i]; i++; } else plain += chars[i];
  }
  const val = (t) => { let n = 0; for (let i = 0; i < t.length; i++) { const a = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }[t[i]], b = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }[t[i + 1]] || 0; n += a < b ? -a : a; } return n; };
  const hi = over ? val(over) : 0, lo = plain ? val(plain) : 0;
  if (over && (hi < 1 || hi > 3999 || basic(hi) !== over)) return null;
  if (plain && (lo < 1 || lo > 3999 || basic(lo) !== plain)) return null;
  const n = hi * 1000 + lo;
  if (n < 1 || n > 3999999) return null;
  return toRoman(n) === [...over].map((c) => c + OVER).join('') + plain ? n : null;
}
