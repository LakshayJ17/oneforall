// Classic ciphers (pure). For puzzles and learning only: none of these protect data.

const isUp = (c) => c >= 65 && c <= 90;
const isLow = (c) => c >= 97 && c <= 122;
const mod = (n, m) => ((n % m) + m) % m;

/** Shift A-Z/a-z by n, leaving everything else unchanged. */
export function caesar(text, shift) {
  const n = mod(Math.trunc(shift) || 0, 26);
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out += isUp(c) ? String.fromCharCode(65 + ((c - 65 + n) % 26)) : isLow(c) ? String.fromCharCode(97 + ((c - 97 + n) % 26)) : text[i];
  }
  return out;
}
export const rot13 = (t) => caesar(t, 13);
export const rot5 = (t) => t.replace(/\d/g, (d) => String((+d + 5) % 10));
export const rot18 = (t) => rot5(rot13(t));
export const rot47 = (t) => t.replace(/[!-~]/g, (ch) => String.fromCharCode(33 + ((ch.charCodeAt(0) - 33 + 47) % 94)));
export const atbash = (t) => t.replace(/[a-z]/gi, (ch) => { const c = ch.charCodeAt(0); return String.fromCharCode(isUp(c) ? 155 - c : 219 - c); });

/* English-likeness: chi-squared against letter frequencies plus a bonus for very common words. Lower = more English. */
const FREQ = [8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772, 4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074];
const COMMON = new Set('the be to of and a in that have i it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take is are was were has had hello world secret message meet attack'.split(' '));
export function englishScore(text) {
  const counts = new Array(26).fill(0); let n = 0;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i) | 32; if (c >= 97 && c <= 122) { counts[c - 97]++; n++; } }
  if (!n) return Infinity;
  let chi = 0;
  for (let i = 0; i < 26; i++) { const e = (FREQ[i] / 100) * n; chi += ((counts[i] - e) ** 2) / e; }
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  const hits = words.filter((w) => COMMON.has(w)).length;
  return chi / n - (words.length ? (hits / words.length) * 3 : 0);
}
/** All 25 shifts, most English-looking first: [{ shift (to decode), text, score }]. */
export function caesarBruteForce(text) {
  const out = [];
  for (let s = 1; s < 26; s++) { const t = caesar(text, -s); out.push({ shift: s, text: t, score: englishScore(t) }); }
  return out.sort((a, b) => a.score - b.score);
}

export function vigenere(text, key, decrypt = false) {
  const k = [...String(key)].filter((c) => /[a-z]/i.test(c)).map((c) => c.toUpperCase().charCodeAt(0) - 65);
  if (!k.length) throw new Error('The key needs at least one letter (A-Z).');
  let j = 0, out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (isUp(c) || isLow(c)) { const base = isUp(c) ? 65 : 97; const s = k[j++ % k.length]; out += String.fromCharCode(base + mod(c - base + (decrypt ? -s : s), 26)); } else out += text[i];
  }
  return out;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export function affine(text, a, b, decrypt = false) {
  a = Math.trunc(a); b = Math.trunc(b);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('a and b must be whole numbers.');
  if (gcd(mod(a, 26), 26) !== 1) throw new Error('"a" must share no factor with 26. Valid values: 1, 3, 5, 7, 9, 11, 15, 17, 19, 21, 23, 25.');
  let inv = 1; while (mod(a * inv, 26) !== 1) inv++;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (isUp(c) || isLow(c)) { const base = isUp(c) ? 65 : 97; const x = c - base; out += String.fromCharCode(base + (decrypt ? mod(inv * (x - b), 26) : mod(a * x + b, 26))); } else out += text[i];
  }
  return out;
}

export function a1z26Encode(text, { sep = '-' } = {}) {
  return text.split('\n').map((line) => line.split(/\s+/).filter(Boolean).map((w) => {
    let out = ''; let prevNum = false;
    for (const ch of w.normalize('NFD').replace(/\p{M}+/gu, '')) {
      if (/[a-z]/i.test(ch)) { out += (prevNum ? sep : '') + (ch.toUpperCase().charCodeAt(0) - 64); prevNum = true; } else { out += ch; prevNum = false; }
    }
    return out;
  }).join(' ')).join('\n');
}
export function a1z26Decode(text) {
  return text.split('\n').map((line) => line.split(/\s{1,}|\s*\/\s*/).filter(Boolean).map((w) => w.replace(/\d+/g, (n) => { const v = +n; if (v < 1 || v > 26) throw new Error(`${n} is not a letter number (1-26).`); return String.fromCharCode(64 + v); }).replace(/[-.,](?=[A-Z])|(?<=[A-Z])[-.,]/g, '')).join(' ')).join('\n');
}

/** Rail fence. `offset` shifts the starting position on the zig-zag. Works on every character (spaces included). */
function railPattern(len, rails, offset = 0) {
  const period = 2 * (rails - 1);
  const idx = new Array(len);
  for (let i = 0; i < len; i++) { const p = mod(i + offset, period); idx[i] = p < rails ? p : period - p; }
  return idx;
}
export function railFence(text, rails, decrypt = false, offset = 0) {
  rails = Math.trunc(rails);
  if (!(rails >= 2)) throw new Error('Use at least 2 rails.');
  const chars = [...text];
  if (rails >= chars.length) return text;
  const pat = railPattern(chars.length, rails, Math.trunc(offset) || 0);
  if (!decrypt) { const rows = Array.from({ length: rails }, () => []); chars.forEach((ch, i) => rows[pat[i]].push(ch)); return rows.flat().join(''); }
  const counts = new Array(rails).fill(0); pat.forEach((r) => counts[r]++);
  const starts = []; let acc = 0; for (const c of counts) { starts.push(acc); acc += c; }
  const next = [...starts];
  return pat.map((r) => chars[next[r]++]).join('');
}

/** Playfair (I/J share a cell). Returns upper-case letters in pairs. */
export function playfairSquare(key) {
  const seen = new Set(); const sq = [];
  for (const ch of `${String(key).toUpperCase()}ABCDEFGHIKLMNOPQRSTUVWXYZ`) { const c = ch === 'J' ? 'I' : ch; if (/[A-Z]/.test(c) && !seen.has(c)) { seen.add(c); sq.push(c); } }
  return sq;
}
export function playfair(text, key, decrypt = false, { filler = 'X', group = true } = {}) {
  const sq = playfairSquare(key);
  const pos = {}; sq.forEach((c, i) => { pos[c] = [Math.floor(i / 5), i % 5]; });
  const letters = [...text.toUpperCase().normalize('NFD')].filter((c) => /[A-Z]/.test(c)).map((c) => (c === 'J' ? 'I' : c));
  const pairs = [];
  if (decrypt) { if (letters.length % 2) throw new Error('Playfair ciphertext must have an even number of letters.'); for (let i = 0; i < letters.length; i += 2) pairs.push([letters[i], letters[i + 1]]); }
  else {
    const f = filler.toUpperCase() === 'J' ? 'I' : filler.toUpperCase();
    for (let i = 0; i < letters.length;) {
      const a = letters[i]; const b = letters[i + 1];
      if (b == null) { pairs.push([a, a === f ? (f === 'X' ? 'Q' : 'X') : f]); i++; }
      else if (a === b) { pairs.push([a, a === f ? (f === 'X' ? 'Q' : 'X') : f]); i++; }
      else { pairs.push([a, b]); i += 2; }
    }
  }
  const d = decrypt ? 4 : 1;
  const out = pairs.map(([a, b]) => {
    const [r1, c1] = pos[a], [r2, c2] = pos[b];
    if (r1 === r2) return sq[r1 * 5 + ((c1 + d) % 5)] + sq[r2 * 5 + ((c2 + d) % 5)];
    if (c1 === c2) return sq[((r1 + d) % 5) * 5 + c1] + sq[((r2 + d) % 5) * 5 + c2];
    return sq[r1 * 5 + c2] + sq[r2 * 5 + c1];
  });
  return out.join(group ? ' ' : '');
}

/** Bacon's cipher. variant 26: each letter distinct; variant 24: I=J and U=V (the original). */
export function baconEncode(text, { variant = 26, a = 'A', b = 'B' } = {}) {
  const index = (ch) => { const i = ch.charCodeAt(0) - 65; if (variant === 26) return i; return i <= 8 ? i : i <= 20 ? i - 1 : i - 2; }; // J→I, V→U
  return text.split('\n').map((line) => line.split(/\s+/).filter(Boolean).map((w) => [...w.toUpperCase()].filter((c) => /[A-Z]/.test(c)).map((c) => index(c).toString(2).padStart(5, '0').replace(/0/g, a).replace(/1/g, b)).join(' ')).filter(Boolean).join('  ')).join('\n');
}
export function baconDecode(text, { variant = 26 } = {}) {
  const alpha = variant === 26 ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : 'ABCDEFGHIKLMNOPQRSTUWXYZ';
  return text.split('\n').map((line) => line.trim().split(/\s{2,}|\s*\/\s*/).map((word) => {
    const bits = word.replace(/[^AaBb01]/g, '').replace(/[Aa0]/g, '0').replace(/[Bb1]/g, '1');
    let out = '';
    for (let i = 0; i + 5 <= bits.length; i += 5) out += alpha[parseInt(bits.slice(i, i + 5), 2)] ?? '?';
    return out;
  }).join(' ')).join('\n');
}

/** Polybius square (5×5, I/J share). Encodes letters to row+column digits. */
export function polybiusEncode(text, key = '') {
  const sq = playfairSquare(key);
  return text.split('\n').map((line) => line.split(/\s+/).filter(Boolean).map((w) => [...w.toUpperCase().normalize('NFD')].filter((c) => /[A-Z]/.test(c)).map((c) => { const i = sq.indexOf(c === 'J' ? 'I' : c); return `${Math.floor(i / 5) + 1}${(i % 5) + 1}`; }).join(' ')).filter(Boolean).join('  ')).join('\n');
}
export function polybiusDecode(text, key = '') {
  const sq = playfairSquare(key);
  return text.split('\n').map((line) => line.trim().split(/\s{2,}|\s*\/\s*/).map((word) => {
    const digits = word.replace(/[^1-5]/g, '');
    if (digits.length % 2) throw new Error('Polybius code needs digit pairs (each digit 1-5).');
    let out = '';
    for (let i = 0; i < digits.length; i += 2) out += sq[(+digits[i] - 1) * 5 + (+digits[i + 1] - 1)];
    return out;
  }).join(' ')).join('\n');
}

/** UI catalogue: id, name, params, run(text, params, decrypt). selfInverse = same operation both ways. */
export const CIPHERS = [
  { id: 'rot13', name: 'ROT13', selfInverse: true, about: 'Shifts letters by 13. Applying it twice gives the original.', run: (t) => rot13(t) },
  { id: 'rot5', name: 'ROT5 (digits)', selfInverse: true, about: 'Shifts digits by 5.', run: (t) => rot5(t) },
  { id: 'rot18', name: 'ROT18 (ROT13 + ROT5)', selfInverse: true, about: 'ROT13 for letters and ROT5 for digits.', run: (t) => rot18(t) },
  { id: 'rot47', name: 'ROT47', selfInverse: true, about: 'Shifts all printable ASCII characters by 47.', run: (t) => rot47(t) },
  { id: 'caesar', name: 'Caesar shift', params: [{ key: 'shift', label: 'Shift', type: 'number', def: 3, min: -25, max: 25 }], about: 'Shifts every letter by a fixed amount.', run: (t, p, dec) => caesar(t, dec ? -p.shift : p.shift) },
  { id: 'vigenere', name: 'Vigenère', params: [{ key: 'key', label: 'Key word', type: 'text', def: 'LEMON' }], about: 'A Caesar shift that changes with each letter of the key word.', run: (t, p, dec) => vigenere(t, p.key, dec) },
  { id: 'atbash', name: 'Atbash', selfInverse: true, about: 'Reverses the alphabet: A↔Z, B↔Y...', run: (t) => atbash(t) },
  { id: 'a1z26', name: 'A1Z26 (letter numbers)', about: 'A=1, B=2 ... Z=26.', run: (t, p, dec) => (dec ? a1z26Decode(t) : a1z26Encode(t)) },
  { id: 'affine', name: 'Affine', params: [{ key: 'a', label: 'a', type: 'number', def: 5, min: 1, max: 25 }, { key: 'b', label: 'b', type: 'number', def: 8, min: 0, max: 25 }], about: 'Each letter x becomes (a·x + b) mod 26.', run: (t, p, dec) => affine(t, p.a, p.b, dec) },
  { id: 'railfence', name: 'Rail fence (zig-zag)', params: [{ key: 'rails', label: 'Rails', type: 'number', def: 3, min: 2, max: 50 }, { key: 'offset', label: 'Offset', type: 'number', def: 0, min: 0, max: 100 }], about: 'Writes the text in a zig-zag over several rows, then reads row by row.', run: (t, p, dec) => t.split('\n').map((l) => railFence(l, p.rails, dec, p.offset)).join('\n') },
  { id: 'playfair', name: 'Playfair', params: [{ key: 'key', label: 'Key phrase', type: 'text', def: 'PLAYFAIR EXAMPLE' }], about: 'Encrypts letter pairs with a 5×5 key square (I and J share a cell; X fills doubles).', run: (t, p, dec) => playfair(t, p.key, dec) },
  { id: 'bacon', name: "Bacon's cipher", params: [{ key: 'variant', label: 'Alphabet', type: 'select', def: '26', options: [['26', '26 letters'], ['24', '24 letters (I=J, U=V)']] }], about: 'Each letter becomes five A/B symbols.', run: (t, p, dec) => (dec ? baconDecode(t, { variant: +p.variant }) : baconEncode(t, { variant: +p.variant })) },
  { id: 'polybius', name: 'Polybius square', params: [{ key: 'key', label: 'Key (optional)', type: 'text', def: '' }], about: 'Each letter becomes its row and column number in a 5×5 square.', run: (t, p, dec) => (dec ? polybiusDecode(t, p.key) : polybiusEncode(t, p.key)) },
];
