// Unicode "fancy text" styles (pure). Letters are mapped to look-alike Unicode characters; accents are kept as combining marks.

const A = 65, a = 97, ZERO = 48;
const cp = String.fromCodePoint;

/** Mathematical alphanumeric block: [upperStart, lowerStart, digitStart?, exceptions]. */
function mathStyle(upper, lower, digit, ex = {}) {
  return (ch) => {
    if (ex[ch]) return ex[ch];
    const c = ch.charCodeAt(0);
    if (c >= A && c <= 90) return cp(upper + c - A);
    if (c >= a && c <= 122) return cp(lower + c - a);
    if (digit && c >= ZERO && c <= 57) return cp(digit + c - ZERO);
    return null;
  };
}
const table = (from, to) => { const m = {}; const f = [...from], t = [...to]; f.forEach((k, i) => { if (t[i] && t[i] !== k) m[k] = t[i]; }); return (ch) => m[ch] ?? null; };
const lowerFallback = (fn) => (ch) => fn(ch) ?? fn(ch.toUpperCase());

const LOW = 'abcdefghijklmnopqrstuvwxyz', UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIG = '0123456789';

const circled = (ch) => {
  const c = ch.charCodeAt(0);
  if (c >= A && c <= 90) return cp(0x24b6 + c - A);
  if (c >= a && c <= 122) return cp(0x24d0 + c - a);
  if (ch === '0') return '⓪';
  if (c > ZERO && c <= 57) return cp(0x2460 + c - ZERO - 1);
  return null;
};
const negCircled = (ch) => {
  const u = ch.toUpperCase().charCodeAt(0);
  if (u >= A && u <= 90 && ch.length === 1 && /[a-z]/i.test(ch)) return cp(0x1f150 + u - A);
  if (ch === '0') return '⓿';
  const c = ch.charCodeAt(0);
  if (c > ZERO && c <= 57) return cp(0x2776 + c - ZERO - 1);
  return null;
};
const upperBlock = (start) => (ch) => { if (!/^[a-z]$/i.test(ch)) return null; return cp(start + ch.toUpperCase().charCodeAt(0) - A); };
const parenthesized = (ch) => {
  const c = ch.charCodeAt(0);
  if (c >= a && c <= 122) return cp(0x249c + c - a);
  if (c >= A && c <= 90) return cp(0x1f110 + c - A);
  if (c > ZERO && c <= 57) return cp(0x2474 + c - ZERO - 1);
  return null;
};
const fullwidth = (ch) => { const c = ch.charCodeAt(0); if (ch === ' ') return '　'; return ch.length === 1 && c >= 0x21 && c <= 0x7e ? cp(c + 0xfee0) : null; };
const regional = (ch) => (/^[a-z]$/i.test(ch) ? `${cp(0x1f1e6 + ch.toUpperCase().charCodeAt(0) - A)} ` : null); // hair space stops letters pairing into flags

const smallCaps = table(LOW, 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ');
const superscript = table(LOW + UP + DIG + '+-=()', 'ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖqʳˢᵗᵘᵛʷˣʸᶻᴬᴮᶜᴰᴱᶠᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾQᴿˢᵀᵁⱽᵂˣʸᶻ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾');
const subBase = table('aehijklmnoprstuvx' + DIG + '+-=()', 'ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎');
const subscript = (ch) => subBase(ch) ?? subBase(ch.toLowerCase());
const flipMap = table(LOW + UP + DIG + '.,\'"!?()[]{}<>&_', 'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ꓭƆꓷƎℲ⅁HIſꓘ˥WNOԀΌꓤS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙\',„¡¿)(][}{><⅋‾');
const upsideDownId = new Set('losxzHINOSXZ08'.split(''));

const combining = (...marks) => ({ combine: marks.join('') });

const ZALGO_UP = [0x030d, 0x030e, 0x0304, 0x0305, 0x033f, 0x0311, 0x0306, 0x0310, 0x0352, 0x0357, 0x0351, 0x0307, 0x0308, 0x030a, 0x0342, 0x0343, 0x0344, 0x034a, 0x034b, 0x034c, 0x0303, 0x0302, 0x030c, 0x0350, 0x0300, 0x0301, 0x030b, 0x030f, 0x0312, 0x0313, 0x0314, 0x033d, 0x0309, 0x0363, 0x0364, 0x0365, 0x0366, 0x0367, 0x0368, 0x0369, 0x036a, 0x036b, 0x036c, 0x036d, 0x036e, 0x036f, 0x033e, 0x035b];
const ZALGO_MID = [0x0315, 0x031b, 0x0340, 0x0341, 0x0358, 0x0321, 0x0322, 0x0327, 0x0328, 0x0334, 0x0335, 0x0336, 0x034f, 0x035c, 0x035d, 0x035e, 0x035f, 0x0360, 0x0362, 0x0338, 0x0337, 0x0361];
const ZALGO_DOWN = [0x0316, 0x0317, 0x0318, 0x0319, 0x031c, 0x031d, 0x031e, 0x031f, 0x0320, 0x0324, 0x0325, 0x0326, 0x0329, 0x032a, 0x032b, 0x032c, 0x032d, 0x032e, 0x032f, 0x0330, 0x0331, 0x0332, 0x0333, 0x0339, 0x033a, 0x033b, 0x033c, 0x0345, 0x0347, 0x0348, 0x0349, 0x034d, 0x034e, 0x0353, 0x0354, 0x0355, 0x0356, 0x0359, 0x035a, 0x0323];

/** Deterministic PRNG so the preview does not flicker while typing. */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export function zalgo(text, intensity = 3, seed = 7) {
  const r = rng(seed);
  const n = Math.max(1, Math.min(10, intensity | 0));
  const pick = (arr, k) => { let s = ''; for (let i = 0; i < k; i++) s += cp(arr[Math.floor(r() * arr.length)]); return s; };
  let out = '';
  for (const ch of text.normalize('NFC')) {
    out += ch;
    if (/\s/.test(ch) || /\p{M}/u.test(ch)) continue;
    out += pick(ZALGO_UP, Math.round(r() * n * 1.2)) + pick(ZALGO_MID, Math.round(r() * n * 0.3)) + pick(ZALGO_DOWN, Math.round(r() * n * 1.2));
  }
  return out;
}

/** Style definitions: { id, name, map(ch)→string|null } | { combine } | { fn(text) }. `group` is for the UI. */
export const STYLES = [
  { id: 'bold', name: 'Bold (serif)', group: 'Math alphabets', map: mathStyle(0x1d400, 0x1d41a, 0x1d7ce) },
  { id: 'italic', name: 'Italic (serif)', group: 'Math alphabets', map: mathStyle(0x1d434, 0x1d44e, 0, { h: 'ℎ' }) },
  { id: 'bold-italic', name: 'Bold italic (serif)', group: 'Math alphabets', map: mathStyle(0x1d468, 0x1d482, 0x1d7ce) },
  { id: 'sans', name: 'Sans-serif', group: 'Math alphabets', map: mathStyle(0x1d5a0, 0x1d5ba, 0x1d7e2) },
  { id: 'sans-bold', name: 'Bold (sans)', group: 'Math alphabets', map: mathStyle(0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: 'sans-italic', name: 'Italic (sans)', group: 'Math alphabets', map: mathStyle(0x1d608, 0x1d622, 0) },
  { id: 'sans-bold-italic', name: 'Bold italic (sans)', group: 'Math alphabets', map: mathStyle(0x1d63c, 0x1d656, 0x1d7ec) },
  { id: 'script', name: 'Script / cursive', group: 'Math alphabets', map: mathStyle(0x1d49c, 0x1d4b6, 0, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' }) },
  { id: 'bold-script', name: 'Bold script', group: 'Math alphabets', map: mathStyle(0x1d4d0, 0x1d4ea, 0) },
  { id: 'fraktur', name: 'Fraktur / gothic', group: 'Math alphabets', map: mathStyle(0x1d504, 0x1d51e, 0, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' }) },
  { id: 'bold-fraktur', name: 'Bold fraktur', group: 'Math alphabets', map: mathStyle(0x1d56c, 0x1d586, 0) },
  { id: 'double-struck', name: 'Double-struck', group: 'Math alphabets', map: mathStyle(0x1d538, 0x1d552, 0x1d7d8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }) },
  { id: 'monospace', name: 'Monospace', group: 'Math alphabets', map: mathStyle(0x1d670, 0x1d68a, 0x1d7f6) },
  { id: 'circled', name: 'Circled / bubbles', group: 'Enclosed', map: circled },
  { id: 'neg-circled', name: 'Black bubbles', group: 'Enclosed', map: negCircled },
  { id: 'squared', name: 'Squared', group: 'Enclosed', map: upperBlock(0x1f130) },
  { id: 'neg-squared', name: 'Black squares', group: 'Enclosed', map: upperBlock(0x1f170) },
  { id: 'parenthesized', name: 'Parenthesized', group: 'Enclosed', map: parenthesized },
  { id: 'regional', name: 'Letter tiles', group: 'Enclosed', map: regional },
  { id: 'fullwidth', name: 'Full width', group: 'Shapes', map: fullwidth },
  { id: 'small-caps', name: 'Small caps', group: 'Shapes', map: smallCaps },
  { id: 'superscript', name: 'Superscript', group: 'Shapes', map: superscript },
  { id: 'subscript', name: 'Subscript', group: 'Shapes', map: subscript },
  { id: 'upside-down', name: 'Upside down', group: 'Shapes', fn: (t) => [...t.normalize('NFC')].reverse().map((ch) => (upsideDownId.has(ch) ? ch : flipMap(ch) ?? ch)).join('') },
  { id: 'spaced', name: 'W i d e  spaced', group: 'Shapes', fn: (t) => t.split('\n').map((l) => segs(l).join(' ')).join('\n') },
  { id: 'strike', name: 'Strikethrough', group: 'Lines & marks', ...combining('̶') },
  { id: 'slash', name: 'Slashed', group: 'Lines & marks', ...combining('̸') },
  { id: 'underline', name: 'Underline', group: 'Lines & marks', ...combining('̲') },
  { id: 'double-underline', name: 'Double underline', group: 'Lines & marks', ...combining('̳') },
  { id: 'overline', name: 'Overline', group: 'Lines & marks', ...combining('̅') },
  { id: 'wavy', name: 'Wavy underline', group: 'Lines & marks', ...combining('̰') },
  { id: 'dotted', name: 'Dots above', group: 'Lines & marks', ...combining('̈') },
  { id: 'dots-below', name: 'Dots below', group: 'Lines & marks', ...combining('̤') },
  { id: 'tilde', name: 'Tilde strike', group: 'Lines & marks', ...combining('̴') },
  { id: 'arrow-below', name: 'Arrows below', group: 'Lines & marks', ...combining('͍') },
  { id: 'zalgo', name: 'Glitch (Zalgo)', group: 'Lines & marks', zalgo: true },
];

function segs(s) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment);
  return [...s];
}

/** Apply one style. opts: { intensity } for zalgo. */
export function applyStyle(text, style, opts = {}) {
  const st = typeof style === 'string' ? STYLES.find((s) => s.id === style) : style;
  if (!st) throw new Error(`Unknown style ${style}`);
  if (st.zalgo) return zalgo(text, opts.intensity ?? 3);
  if (st.fn) return st.fn(text);
  if (st.combine) {
    // One mark per grapheme cluster (after the whole cluster), skipping line breaks.
    return segs(text.normalize('NFC')).map((g) => (/^[\r\n]+$/.test(g) ? g : g + st.combine)).join('');
  }
  // Decompose so that "é" maps its base letter and keeps the accent.
  let out = '';
  for (const ch of text.normalize('NFD')) out += st.map(ch) ?? ch;
  return out;
}

/** How many letters/digits of `text` this style could not convert (shown as a hint in the UI). */
export function coverage(text, style) {
  const st = typeof style === 'string' ? STYLES.find((s) => s.id === style) : style;
  if (!st || !st.map) return { total: 0, mapped: 0 };
  let total = 0, mapped = 0;
  for (const ch of text.normalize('NFD')) if (/[\p{L}\p{N}]/u.test(ch)) { total++; if (st.map(ch) != null) mapped++; }
  return { total, mapped };
}
