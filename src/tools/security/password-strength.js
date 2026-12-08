// Password Strength Checker - zxcvbn (pattern-based estimate), entirely on the device.
import { h } from '../../ui.js';
import { copyButton, toolbar, debounce } from '../utils/_utils-common.js';
import { passwordField, strength, SCORE_LABEL, generatePassword, panel, kv } from './_security-common.js';

const SCENARIOS = [
  ['onlineThrottlingXPerHour', 'Online attack, rate-limited (100 guesses / hour)'],
  ['onlineNoThrottlingXPerSecond', 'Online attack, no limit (10 / second)'],
  ['offlineSlowHashingXPerSecond', 'Stolen database, slow hash such as bcrypt (10,000 / second)'],
  ['offlineFastHashingXPerSecond', 'Stolen database, fast hash such as MD5 (10 billion / second)'],
];

const PATTERN_NAME = { dictionary: 'Common word or name', spatial: 'Keyboard pattern', repeat: 'Repeated characters', sequence: 'Sequence', regex: 'Year or common pattern', date: 'Date', bruteforce: 'Random characters' };

function composition(p) {
  const chars = [...p];
  const pool = (/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/[0-9]/.test(p) ? 10 : 0) + (/[^A-Za-z0-9]/.test(p) ? 33 : 0);
  return { length: chars.length, lower: /[a-z]/.test(p), upper: /[A-Z]/.test(p), digit: /[0-9]/.test(p), symbol: /[^A-Za-z0-9]/.test(p), pool };
}

export async function mount(root) {
  const out = h('div', { class: 'stack' });
  let seq = 0;
  const update = debounce(async (value) => {
    const my = ++seq;
    if (!value) { out.replaceChildren(h('p', { class: 'sec-muted' }, 'Type a password to see how well it would hold up. It never leaves this page and is not saved.')); return; }
    const r = await strength(value);
    if (my !== seq) return;
    const c = composition(value);
    const bits = Math.log2(r.guesses);
    const tips = [...new Set([r.feedback.warning, ...r.feedback.suggestions].filter(Boolean))];
    if (c.length < 12) tips.push('Use at least 12 characters; length helps more than symbols.');
    if (r.score >= 3 && !tips.length) tips.push('Good. Use it for one account only and keep it in a password manager.');
    const patterns = r.sequence.map((m) => `${PATTERN_NAME[m.pattern] || m.pattern}: "${m.token}"${m.dictionaryName ? ` (${m.dictionaryName.replace(/([A-Z])/g, ' $1').toLowerCase()})` : ''}`);
    out.replaceChildren(
      h('div', { class: 'sec-meter', 'data-score': String(r.score) },
        h('div', { class: 'sec-meter-track' }, h('div', { class: 'sec-meter-bar', style: { width: `${(r.score + 1) * 20}%` } })),
        h('strong', { class: r.score >= 3 ? 'sec-ok' : r.score === 2 ? 'sec-warnc' : 'sec-bad', id: 'pw-score' }, `${SCORE_LABEL[r.score]} (${r.score} of 4)`)),
      panel('Time to crack', h('div', { class: 'sec-scroll' }, h('table', { class: 'sec-table' },
        h('tbody', {}, SCENARIOS.map(([k, label]) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, r.crackTimes[k].display))))))),
      panel('How to improve', h('ul', { class: 'sec-list' }, tips.map((t) => h('li', {}, t)))),
      panel('Details', kv([
        ['Length', `${c.length} characters`],
        ['Contains', [c.lower && 'lowercase', c.upper && 'uppercase', c.digit && 'digits', c.symbol && 'symbols'].filter(Boolean).join(', ')],
        ['Estimated guesses needed', `${r.guesses < 1e15 ? Math.round(r.guesses).toLocaleString() : r.guesses.toExponential(2)} (about ${bits.toFixed(1)} bits)`],
        ['If it were truly random', `${(c.length * Math.log2(c.pool || 1)).toFixed(1)} bits`],
        ['Patterns found', h('ul', { class: 'sec-list' }, patterns.map((p) => h('li', {}, p)))],
      ])));
  }, 120);
  const pw = passwordField({ placeholder: 'Type a password to test', onInput: update, autocomplete: 'off' });
  const genOut = h('input', { class: 'input mono', readOnly: true, 'aria-label': 'Generated password', value: generatePassword(20) });
  root.append(h('div', { class: 'tool-work' },
    panel(null, h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Password'), pw.el), out),
    panel('Need a strong one?', genOut, toolbar(
      h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => { genOut.value = generatePassword(20); } }, 'New password'),
      copyButton(() => genOut.value), h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { pw.value = genOut.value; } }, 'Test it'))),
    h('p', { class: 'sec-muted' }, 'The estimate uses zxcvbn, which looks for dictionary words, names, dates, keyboard patterns and repeats, the way real attackers do. It cannot know whether a password has already leaked in a data breach.')));
  update('');
  pw.input.focus();
}
