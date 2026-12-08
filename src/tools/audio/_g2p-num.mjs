// Number → English words (our own implementation; output conventions follow the Python `num2words` package,
// which the reference G2P for Kokoro uses, so numbers are read the way the voice model heard them in training).
// All functions return arrays of plain lowercase words, without "and" and without hyphens.

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

function below1000(n) {
  const w = [];
  if (n >= 100) { w.push(ONES[Math.floor(n / 100)], 'hundred'); n %= 100; }
  if (n >= 20) { w.push(TENS[Math.floor(n / 10)]); n %= 10; if (n) w.push(ONES[n]); } else if (n > 0) w.push(ONES[n]);
  return w;
}

/** Cardinal words for a non-negative integer given as a digit string (any length) or number. */
export function cardinal(value) {
  let s = String(value).replace(/^0+(?=\d)/, '');
  if (!/^\d+$/.test(s)) return [];
  if (/^0+$/.test(s)) return ['zero'];
  if (s.length > SCALES.length * 3) return s.split('').map((d) => ONES[+d]); // absurdly long: read the digits
  const groups = [];
  for (let end = s.length; end > 0; end -= 3) groups.unshift(+s.slice(Math.max(0, end - 3), end));
  const w = [];
  groups.forEach((g, i) => { if (!g) return; w.push(...below1000(g)); const sc = SCALES[groups.length - 1 - i]; if (sc) w.push(sc); });
  return w;
}

export function ordinalWord(w) {
  if (ORD[w]) return ORD[w];
  if (w.endsWith('y')) return `${w.slice(0, -1)}ieth`;
  return `${w}th`;
}

export function ordinal(value) {
  const w = cardinal(value);
  if (w.length) w[w.length - 1] = ordinalWord(w[w.length - 1]);
  return w;
}

/** Year reading: 1999 → nineteen ninety nine, 1905 → nineteen oh five, 1900 → nineteen hundred, 2005 → two thousand five. */
export function year(value) {
  const n = +value;
  const high = Math.floor(n / 100), low = n % 100;
  if (high === 0 || (high % 10 === 0 && low < 10) || high >= 100) return cardinal(n);
  const h = cardinal(high);
  if (low === 0) return [...h, 'hundred'];
  if (low < 10) return [...h, 'oh', ONES[low]];
  return [...h, ...cardinal(low)];
}

/** Decimal number string "3.14" → three point one four. */
export function decimal(str) {
  const [a, b = ''] = String(str).split('.');
  const w = a === '' ? [] : cardinal(a);
  if (b) { w.push('point'); for (const d of b) w.push(ONES[+d]); }
  return w;
}

export const digitWord = (d) => ONES[+d];
