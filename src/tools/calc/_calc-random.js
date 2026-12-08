// Unbiased randomness from crypto.getRandomValues. Pure logic (uses globalThis.crypto, available in browsers and Node 19+).

/** Uniform BigInt in [0, n) by rejection sampling: no modulo bias. */
export function randomBelow(n) {
  n = BigInt(n);
  if (n <= 0n) throw new RangeError('Range must be positive');
  if (n === 1n) return 0n;
  const bits = (n - 1n).toString(2).length;
  const bytes = Math.ceil(bits / 8);
  const mask = (1n << BigInt(bits)) - 1n;
  const buf = new Uint8Array(bytes);
  for (;;) {
    crypto.getRandomValues(buf);
    let x = 0n;
    for (const b of buf) x = (x << 8n) | BigInt(b);
    x &= mask;
    if (x < n) return x;
  }
}
/** Uniform integer in [min, max] (inclusive). Works past 2^53 when given BigInt/strings; returns Number when safe. */
export function randomInt(min, max) {
  const a = BigInt(min), b = BigInt(max);
  if (b < a) throw new RangeError('Max must not be below min');
  const v = a + randomBelow(b - a + 1n);
  return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v;
}
/** Uniform float in [0, 1) with 53 random bits. */
export const randomFloat = () => Number(randomBelow(1n << 53n)) / 2 ** 53;

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Number(randomBelow(i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** `count` integers in [min, max]. unique: no repeats (throws when the range is too small). */
export function integers({ min, max, count = 1, unique = false, sort = false }) {
  const lo = BigInt(min), hi = BigInt(max);
  if (hi < lo) throw new RangeError('Max must not be below min');
  const size = hi - lo + 1n;
  if (unique && BigInt(count) > size) throw new RangeError(`Only ${size} different numbers exist in that range.`);
  let out;
  if (!unique) out = Array.from({ length: count }, () => randomInt(lo, hi));
  else if (size <= 200000n) out = shuffle(Array.from({ length: Number(size) }, (_, i) => lo + BigInt(i))).slice(0, count).map((v) => Number(v));
  else { const seen = new Set(); while (seen.size < count) seen.add(String(randomInt(lo, hi))); out = [...seen].map((s) => (Number.isSafeInteger(Number(s)) ? Number(s) : BigInt(s))); }
  if (sort) out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return out;
}
/** Decimals in [min, max) with `dp` decimal places. */
export function decimals({ min, max, count = 1, dp = 2 }) {
  if (max < min) throw new RangeError('Max must not be below min');
  return Array.from({ length: count }, () => Number((min + randomFloat() * (max - min)).toFixed(dp)));
}

/**
 * Dice notation: "2d6+3", "d20", "4d6kh3" (keep highest 3), "2d8 + 1d4 - 2", "d%".
 * Returns { total, terms: [{ text, rolls, kept, value }] }.
 */
export function rollDice(notation) {
  if (/\d\s+\d/.test(String(notation))) throw new SyntaxError('Put + or − between the parts, like 2d6 + 3.');
  const src = String(notation).toLowerCase().replace(/\s+/g, '');
  if (!src) throw new SyntaxError('Enter dice like 2d6+3');
  const re = /([+-]?)(?:(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d+))?|(\d+))/gy;
  const terms = []; let total = 0, pos = 0, m;
  while (pos < src.length) {
    re.lastIndex = pos; m = re.exec(src);
    if (!m || m[0] === '' || (terms.length && !m[1])) throw new SyntaxError(`Cannot read "${src.slice(pos)}". Use dice like 2d6+3.`);
    pos = re.lastIndex;
    const sign = m[1] === '-' ? -1 : 1;
    if (m[6] != null) { const v = sign * parseInt(m[6], 10); terms.push({ text: m[0], value: v }); total += v; continue; }
    const count = m[2] === '' ? 1 : parseInt(m[2], 10), sides = m[3] === '%' ? 100 : parseInt(m[3], 10);
    if (count < 1 || count > 1000) throw new RangeError('Roll between 1 and 1000 dice at a time.');
    if (sides < 1 || sides > 1000000) throw new RangeError('Dice need between 1 and 1,000,000 sides.');
    const rolls = Array.from({ length: count }, () => randomInt(1, sides));
    let kept = rolls.map((_, i) => i);
    if (m[4]) {
      const k = Math.min(count, parseInt(m[5], 10));
      const order = rolls.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[1]); // ascending
      kept = m[4] === 'kh' ? order.slice(count - k) : m[4] === 'kl' ? order.slice(0, k) : m[4] === 'dh' ? order.slice(0, count - k) : order.slice(k);
      kept.sort((a, b) => a - b);
    }
    const value = sign * kept.reduce((s, i) => s + rolls[i], 0);
    terms.push({ text: m[0], rolls, kept, sides, value }); total += value;
  }
  return { total, terms };
}

/** Pick `count` winners from a list without repeats. */
export const pick = (items, count = 1) => shuffle(items).slice(0, Math.max(0, Math.min(count, items.length)));
/** Deal items into `n` teams as evenly as possible after shuffling. */
export function teams(items, n) {
  n = Math.max(1, Math.min(Math.floor(n), items.length || 1));
  const out = Array.from({ length: n }, () => []);
  shuffle(items).forEach((x, i) => out[i % n].push(x));
  return out;
}
export const coin = (count = 1) => Array.from({ length: count }, () => (randomBelow(2) === 0n ? 'H' : 'T'));
/** Split text into list items: one per line, or by commas when it is a single line. */
export const parseList = (text) => { const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean); return lines.length === 1 && lines[0].includes(',') ? lines[0].split(',').map((s) => s.trim()).filter(Boolean) : lines; };
