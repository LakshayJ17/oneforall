import { h, select, field, checkbox, numberInput, slider, segmented, button, input } from '../../ui.js';
import { head, copyButton, downloadButton, randInt } from './_dev-common.js';
import { WORDS } from './_dev-words.js';

export const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~|',
};
const AMBIGUOUS = /[Il1O0o|`'";:,.]/g;

/** Unbiased Fisher-Yates shuffle. */
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function buildPools(o) {
  const pools = [];
  for (const k of ['lower', 'upper', 'digits', 'symbols']) {
    if (!o[k]) continue;
    let s = k === 'symbols' && o.customSymbols ? o.customSymbols : SETS[k];
    if (o.noAmbiguous) s = s.replace(AMBIGUOUS, '');
    if (o.exclude) s = [...s].filter((c) => !o.exclude.includes(c)).join('');
    s = [...new Set(s)].join('');
    if (s) pools.push(s);
  }
  return pools;
}

/** Generate one password. Each character uses rejection sampling (randInt), so there is no modulo bias. */
export function generatePassword(o) {
  const pools = buildPools(o);
  if (!pools.length) throw new Error('Choose at least one character type.');
  const all = pools.join('');
  const len = Math.max(1, o.length | 0);
  if (o.requireEach && len < pools.length) throw new Error(`Length must be at least ${pools.length} to include every selected type.`);
  const chars = [];
  if (o.requireEach) for (const p of pools) chars.push(p[randInt(p.length)]);
  while (chars.length < len) chars.push(all[randInt(all.length)]);
  return shuffle(chars).join('');
}

/** Approximate entropy in bits (pool size ^ length; requireEach reduces it slightly, ignored). */
export function passwordEntropy(o) {
  const n = buildPools(o).join('').length;
  return n > 1 ? (o.length | 0) * Math.log2(n) : 0;
}

export function generatePassphrase({ words = 5, sep = '-', capitalize = true, number = true }) {
  const list = [];
  for (let i = 0; i < words; i++) {
    let w = WORDS[randInt(WORDS.length)];
    if (capitalize) w = w[0].toUpperCase() + w.slice(1);
    list.push(w);
  }
  if (number) { const i = randInt(list.length); list[i] += String(randInt(10)); }
  return list.join(sep);
}
export function passphraseEntropy({ words = 5, number = true }) {
  return words * Math.log2(WORDS.length) + (number ? Math.log2(10) + Math.log2(words) : 0);
}

function strength(bits) {
  if (bits < 40) return ['Very weak', '#e5484d', 0.15];
  if (bits < 60) return ['Weak', '#f76b15', 0.35];
  if (bits < 80) return ['Fair', '#f5d90a', 0.55];
  if (bits < 110) return ['Strong', '#30a46c', 0.8];
  return ['Very strong', '#1f9d55', 1];
}
function crackTime(bits) {
  // Offline attack at 10^11 guesses/second; half the space on average.
  const secs = 2 ** (bits - 1) / 1e11;
  const u = [['centuries', 3.15e9], ['years', 3.15e7], ['days', 86400], ['hours', 3600], ['minutes', 60], ['seconds', 1]];
  if (secs < 1) return 'instantly';
  for (const [name, n] of u) if (secs >= n) {
    const v = secs / n;
    return name === 'centuries' && v > 1e6 ? 'longer than the age of the universe' : `${v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString()} ${name}`;
  }
  return 'instantly';
}

export async function mount(root) {
  const st = { mode: 'password', length: 20, lower: true, upper: true, digits: true, symbols: true, noAmbiguous: false, requireEach: true, exclude: '', customSymbols: '', words: 5, sep: '-', capitalize: true, number: true, count: 1 };
  const pwEl = h('div', { class: 'dv-pw', 'aria-live': 'polite' });
  const meterBar = h('div');
  const meterLabel = h('div', { class: 'dv-muted' });
  const optsBox = h('div', { class: 'stack' });
  const bulk = h('textarea', { class: 'textarea', readonly: true, style: { minHeight: '200px' }, 'aria-label': 'Generated passwords' });
  const bulkWrap = h('div', { class: 'dv-col', hidden: true }, head('All passwords', copyButton(() => bulk.value, { label: 'Copy all' }), downloadButton(() => bulk.value, 'passwords.txt')), bulk);
  const err = h('div', { class: 'dv-err' });

  function gen() {
    err.textContent = '';
    try {
      const n = Math.min(1000, Math.max(1, st.count | 0));
      const list = Array.from({ length: n }, () => (st.mode === 'password' ? generatePassword(st) : generatePassphrase(st)));
      pwEl.textContent = list[0];
      bulkWrap.hidden = n === 1;
      bulk.value = list.join('\n');
      const bits = st.mode === 'password' ? passwordEntropy(st) : passphraseEntropy(st);
      const [label, color, frac] = strength(bits);
      meterBar.style.width = `${frac * 100}%`;
      meterBar.style.background = color;
      meterLabel.textContent = `${label} · ~${Math.round(bits)} bits of entropy · brute force at 100 billion guesses/s: ${crackTime(bits)}`;
    } catch (e) { err.textContent = e.message; pwEl.textContent = ''; }
  }

  function renderOpts() {
    if (st.mode === 'password') {
      optsBox.replaceChildren(
        field('Length', slider(st.length, { min: 4, max: 128, onChange: (v) => { st.length = v; gen(); } })),
        h('div', { class: 'grid2' },
          checkbox('Lowercase (a-z)', st.lower, (v) => { st.lower = v; gen(); }),
          checkbox('Uppercase (A-Z)', st.upper, (v) => { st.upper = v; gen(); }),
          checkbox('Digits (0-9)', st.digits, (v) => { st.digits = v; gen(); }),
          checkbox('Symbols (!@#...)', st.symbols, (v) => { st.symbols = v; gen(); }),
          checkbox('Avoid look-alikes (I l 1 O 0)', st.noAmbiguous, (v) => { st.noAmbiguous = v; gen(); }),
          checkbox('At least one of each type', st.requireEach, (v) => { st.requireEach = v; gen(); })),
        h('div', { class: 'grid2' },
          field('Exclude characters', input({ value: st.exclude, placeholder: 'e.g. {}[]', oninput: (e) => { st.exclude = e.target.value; gen(); } })),
          field('Custom symbol set', input({ value: st.customSymbols, placeholder: SETS.symbols, oninput: (e) => { st.customSymbols = e.target.value; gen(); } }))));
    } else {
      optsBox.replaceChildren(
        field('Words', slider(st.words, { min: 3, max: 12, onChange: (v) => { st.words = v; gen(); } })),
        h('div', { class: 'dv-opts' },
          field('Separator', select([['-', 'Hyphen -'], [' ', 'Space'], ['.', 'Dot .'], ['_', 'Underscore _'], ['', 'None']], st.sep, (v) => { st.sep = v; gen(); })),
          checkbox('Capitalize words', st.capitalize, (v) => { st.capitalize = v; gen(); }),
          checkbox('Add a digit', st.number, (v) => { st.number = v; gen(); })),
        h('div', { class: 'dv-muted' }, `Words are drawn from the ${WORDS.length}-word BIP-39 list (11 bits each).`));
    }
  }

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      segmented([['password', 'Password'], ['passphrase', 'Passphrase']], st.mode, (m) => { st.mode = m; renderOpts(); gen(); }),
      pwEl,
      h('div', { class: 'dv-meter' }, meterBar), meterLabel, err,
      h('div', { class: 'dv-opts' },
        button('Generate', gen, { iconName: 'RefreshCw' }),
        copyButton(() => pwEl.textContent, { label: 'Copy' }),
        field('How many', numberInput(st.count, { min: 1, max: 1000, onChange: (v) => { if (Number.isFinite(v)) { st.count = v; gen(); } }, style: { width: '100px' } })))),
    h('div', { class: 'dv-card' }, optsBox),
    bulkWrap,
    h('div', { class: 'note' }, 'Generated locally with your browser\'s cryptographic random number generator (crypto.getRandomValues), using rejection sampling so every character is equally likely. Nothing is sent or stored.')));
  renderOpts();
  gen();
}
