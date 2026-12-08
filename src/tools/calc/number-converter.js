import { numberToWords, intToWords, toOrdinalWords, ordinalSuffix, amountInWords, parseNumber, CURRENCIES, toRoman, fromRoman } from './_calc-words.js';
import { h, card, row, rows, outBox, grid, note, pick, text, copyIcon } from './_calc-ui.js';
import { segmented, checkbox } from '../../ui.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Group digits Indian style: 12,34,56,789 */
const indianGroup = (int) => { const s = int.toString(); return s.length <= 3 ? s : s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3); };
const intlGroup = (int) => int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function wordsView() {
  const out = outBox();
  let system = 'intl', and = false, letter = 'sentence', currency = 'USD', style = 'words';
  const input = text('Number', '1234567.89', { onInput: calc, inputmode: 'decimal', autocomplete: 'off', hint: 'Whole numbers of any length, decimals, negatives and forms like 1.5e6.' });
  const cs = (s) => (letter === 'upper' ? s.toUpperCase() : letter === 'title' ? s.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bAnd\b/g, 'and') : letter === 'lower' ? s : cap(s));
  function calc() {
    const p = parseNumber(input.value);
    if (!input.value.trim()) { out.set(h('p', { class: 'calc-sub' }, 'Type a number.')); return; }
    if (!p) { out.set(note('That is not a number. Use digits only, for example 1250.75', true)); return; }
    if (p.int.toString().length > 66) { out.set(note('That number is too long to name (limit: 66 digits).', true)); return; }
    const words = cs(numberToWords(input.value, { system, and }));
    const sysFor = system === 'indian' ? 'indian' : 'intl';
    const amount = amountInWords(input.value, { currency, system: sysFor, and, style });
    const amt = letter === 'upper' ? amount.toUpperCase() : letter === 'lower' ? amount.toLowerCase() : amount;
    const isInt = !p.frac;
    out.set(h('div', { class: 'panel-head' }, h('span', { class: 'calc-sub' }, 'In words'), copyIcon(words, 'Copy the words')), h('div', { class: 'calc-out-text' }, words),
      rows(
        row('Digits grouped', `${p.neg ? '-' : ''}${system === 'indian' ? indianGroup(p.int) : intlGroup(p.int)}${p.frac ? '.' + p.frac : ''}`, { copy: true }),
        isInt && !p.neg ? row('Ordinal', `${ordinalSuffix(p.int)} · ${cs(toOrdinalWords(intToWords(p.int, { system, and })))}`, { copy: cs(toOrdinalWords(intToWords(p.int, { system, and }))) }) : null,
        row('Cheque / currency wording', amt, { copy: amt })));
  }
  const el = grid(card(input.el,
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Numbering system'), segmented([['intl', 'International (million, billion)'], ['indian', 'Indian (lakh, crore)']], system, (v) => { system = v; calc(); })),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Letter case'), segmented([['sentence', 'Sentence'], ['title', 'Title Case'], ['upper', 'UPPER'], ['lower', 'lower']], letter, (v) => { letter = v; calc(); })),
    checkbox('Use "and" (one hundred and five)', and, (v) => { and = v; calc(); }),
    h('div', { class: 'calc-fields two' }, pick('Currency for cheques', Object.keys(CURRENCIES), currency, (v) => { currency = v; calc(); }).el,
      pick('Cents written as', [['words', 'Words (and fifty cents)'], ['fraction', 'Fraction (and 50/100)']], style, (v) => { style = v; calc(); }).el)), out.el);
  calc();
  return el;
}

function romanView() {
  const out = outBox();
  const input = text('Number or Roman numeral', '2026', { onInput: calc, autocomplete: 'off', autocapitalize: 'characters', hint: 'Type 1994 or MCMXCIV. For 4,000 and above, write an underscore before overlined letters: _X = 10,000.' });
  function calc() {
    const v = input.value.trim();
    if (!v) { out.set(h('p', { class: 'calc-sub' }, 'Type a number (1 to 3,999,999) or a Roman numeral.')); return; }
    if (/^[\d,\s]+$/.test(v)) {
      const n = Number(v.replace(/[,\s]/g, ''));
      const r = toRoman(n);
      if (!r) { out.set(note('Roman numerals cover whole numbers from 1 to 3,999,999. There is no zero.', true)); return; }
      const parts = []; let rest = n;
      for (const [val, sym] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) { let c = 0; while (rest >= val && n <= 3999) { rest -= val; c++; } if (c) parts.push(`${sym.repeat(c)} = ${val * c}`); }
      out.set(h('div', { class: 'calc-sub' }, `${n.toLocaleString()} in Roman numerals`), h('div', { class: 'calc-hero calc-mono' }, r),
        h('div', { class: 'calc-actions' }, copyIcon(r, 'Copy the Roman numeral')), n <= 3999 ? h('div', { class: 'calc-formula' }, parts.join(' · ')) : note('A line over a letter multiplies it by 1,000 (vinculum notation).'));
    } else {
      const n = fromRoman(v);
      if (n == null) { out.set(note('That is not a valid Roman numeral. Letters must be I, V, X, L, C, D, M in standard order (for example IV, not IIII).', true)); return; }
      out.set(h('div', { class: 'calc-sub' }, `${v.toUpperCase()} as a number`), h('div', { class: 'calc-hero' }, n.toLocaleString()), rows(row('Digits', String(n), { copy: true }), row('In words', cap(intToWords(n)))));
    }
  }
  const el = grid(card(input.el, h('div', { class: 'calc-actions' }, [['This year', new Date().getFullYear()], ['1999', 1999], ['XLII', 'XLII'], ['MMXXV', 'MMXXV'], ['10,000', 10000]].map(([l, v]) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { input.value = String(v); calc(); } }, l)))), out.el);
  calc();
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const show = (k) => body.replaceChildren(k === 'roman' ? romanView() : wordsView());
  root.append(h('div', { class: 'calc' }, segmented([['words', 'Number to words'], ['roman', 'Roman numerals']], 'words', show), body));
  show('words');
}
