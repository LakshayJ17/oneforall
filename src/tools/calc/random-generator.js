import * as R from './_calc-random.js';
import { h, num, fmt, card, row, rows, outBox, grid, note, heading, text, copyIcon, button, field } from './_calc-ui.js';
import { segmented, checkbox } from '../../ui.js';

const guard = (out, fn) => { try { fn(); } catch (e) { out.set(note(e.message, true)); } };

function numbersView() {
  const out = outBox();
  let unique = false, sort = false, decimal = false;
  const min = text('From', '1', { inputmode: 'numeric' }), max = text('To', '100', { inputmode: 'numeric' }), count = num('How many', 1, { min: 1, max: 10000, step: 1 }), dp = num('Decimal places', 2, { min: 1, max: 10, step: 1 });
  dp.el.hidden = true;
  const go = () => guard(out, () => {
    const n = Math.floor(count.value);
    if (!(n >= 1 && n <= 10000)) throw new Error('Choose how many numbers you want, from 1 to 10,000.');
    let list;
    if (decimal) {
      const a = Number(min.value), b = Number(max.value);
      if (!Number.isFinite(a) || !Number.isFinite(b) || min.value.trim() === '' || max.value.trim() === '') throw new Error('Enter the lowest and highest number.');
      list = R.decimals({ min: a, max: b, count: n, dp: Math.max(1, Math.min(10, Math.floor(dp.value || 2))) });
      if (sort) list.sort((x, y) => x - y);
    } else {
      if (!/^\s*-?\d+\s*$/.test(min.value) || !/^\s*-?\d+\s*$/.test(max.value)) throw new Error('Enter whole numbers for the range (or switch on decimals).');
      list = R.integers({ min: BigInt(min.value.trim()), max: BigInt(max.value.trim()), count: n, unique, sort });
    }
    const textOut = list.join(n > 20 ? ', ' : '\n');
    out.set(n === 1 ? h('div', { class: 'calc-hero' }, String(list[0]), ' ', copyIcon(String(list[0]))) : [h('div', { class: 'panel-head' }, heading(`${fmt(n, 0)} numbers`), copyIcon(textOut, 'Copy all')), h('div', { class: 'dice-row' }, list.map((v) => h('span', { class: 'die' }, String(v))))],
      !decimal && n > 1 ? rows(row('Sum', String(list.reduce((s, v) => s + BigInt(v), 0n))), row('Lowest / highest', `${list.reduce((a, b) => (b < a ? b : a))} / ${list.reduce((a, b) => (b > a ? b : a))}`)) : null);
  });
  const el = grid(card(h('div', { class: 'calc-fields two' }, min.el, max.el), h('div', { class: 'calc-fields two' }, count.el, dp.el),
    checkbox('No repeats (every number different)', unique, (v) => { unique = v; }), checkbox('Sort the results', sort, (v) => { sort = v; }),
    checkbox('Decimal numbers', decimal, (v) => { decimal = v; dp.el.hidden = !v; }),
    h('div', { class: 'calc-actions' }, button('Generate', go, { iconName: 'Dices' }), [[1, 10], [1, 100], [1, 6], [0, 1], [1, 49]].map(([a, b]) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { min.value = a; max.value = b; go(); } }, `${a} to ${b}`)))), out.el);
  go();
  return el;
}

function diceView() {
  const out = outBox();
  const notation = text('Dice', '2d6', { autocomplete: 'off', hint: 'Examples: d20, 2d6+3, 4d6kh3 (keep the highest 3), 2d8 + 1d4 - 1, d%.' });
  const hist = [];
  const go = () => guard(out, () => {
    const r = R.rollDice(notation.value);
    hist.unshift(`${notation.value.trim()} → ${r.total}`); hist.length = Math.min(hist.length, 10);
    out.set(h('div', { class: 'calc-sub' }, 'Total'), h('div', { class: 'calc-hero' }, String(r.total)),
      r.terms.filter((t) => t.rolls).map((t) => h('div', { class: 'calc-col', style: { gap: '6px' } }, h('span', { class: 'calc-sub' }, `${t.text.replace(/^\+/, '')}: ${t.value}`),
        h('div', { class: 'dice-row' }, t.rolls.map((v, i) => h('span', { class: `die${t.kept.includes(i) ? '' : ' dropped'}`, title: t.kept.includes(i) ? '' : 'Dropped' }, String(v)))))),
      hist.length > 1 ? [heading('Earlier rolls'), h('div', { class: 'calc-sub calc-mono' }, hist.slice(1).map((x) => h('div', {}, x)))] : null);
  });
  notation.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const el = grid(card(notation.el, h('div', { class: 'calc-actions' }, button('Roll', go, { iconName: 'Dices' }),
    ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100', '2d6', '4d6kh3'].map((d) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { notation.value = d; go(); } }, d)))), out.el);
  go();
  return el;
}

function coinView() {
  const out = outBox();
  const count = num('Number of flips', 1, { min: 1, max: 10000, step: 1 });
  const go = () => guard(out, () => {
    const n = Math.floor(count.value);
    if (!(n >= 1 && n <= 10000)) throw new Error('Flip between 1 and 10,000 coins.');
    const r = R.coin(n), heads = r.filter((x) => x === 'H').length;
    out.set(n === 1 ? h('div', { class: 'calc-hero' }, r[0] === 'H' ? 'Heads' : 'Tails') : [h('div', { class: 'calc-hero' }, `${heads} heads, ${n - heads} tails`),
      rows(row('Heads', `${fmt((heads / n) * 100, 1)}%`), row('Tails', `${fmt(((n - heads) / n) * 100, 1)}%`)), n <= 500 ? h('div', { class: 'calc-mono calc-sub', style: { overflowWrap: 'anywhere' } }, r.join(' ')) : null]);
  });
  const el = grid(card(count.el, h('div', { class: 'calc-actions' }, button('Flip', go, { iconName: 'Coins' }))), out.el);
  go();
  return el;
}

function listView() {
  const out = outBox();
  let mode = 'pick';
  const area = h('textarea', { class: 'textarea prose', rows: 8, placeholder: 'One name or item per line (or separated by commas)', 'aria-label': 'List of names or items' }, 'Aarav\nBella\nChen\nDiego\nEmma\nFatima\nGeorge\nHana');
  const n = num('How many to pick', 1, { min: 1, step: 1 });
  const nLabel = n.el.querySelector('.field-label');
  const go = () => guard(out, () => {
    const items = R.parseList(area.value);
    if (!items.length) throw new Error('Add at least one name or item.');
    const k = Math.max(1, Math.floor(n.value || 1));
    if (mode === 'pick') {
      const w = R.pick(items, k);
      out.set(h('div', { class: 'calc-sub' }, w.length > 1 ? `${w.length} picked from ${items.length}` : `Picked from ${items.length}`),
        w.length === 1 ? h('div', { class: 'calc-hero' }, w[0]) : h('ol', { class: 'calc-out-text' }, w.map((x) => h('li', {}, x))), h('div', { class: 'calc-actions' }, copyIcon(w.join('\n'), 'Copy')),
        k > items.length ? note(`Only ${items.length} items in the list, so all of them were picked.`) : null);
    } else if (mode === 'shuffle') {
      const s = R.shuffle(items);
      out.set(h('div', { class: 'panel-head' }, heading('Shuffled order'), copyIcon(s.join('\n'), 'Copy')), h('ol', {}, s.map((x) => h('li', {}, x))));
    } else {
      const t = R.teams(items, k);
      out.set(h('div', { class: 'panel-head' }, heading(`${t.length} teams`), copyIcon(t.map((g, i) => `Team ${i + 1}: ${g.join(', ')}`).join('\n'), 'Copy')),
        t.map((g, i) => h('div', {}, h('strong', {}, `Team ${i + 1} (${g.length})`), h('div', { class: 'calc-sub' }, g.join(', ')))));
    }
  });
  const setMode = (v) => { mode = v; n.el.hidden = v === 'shuffle'; nLabel.textContent = v === 'teams' ? 'Number of teams' : 'How many to pick'; if (v === 'teams' && n.value < 2) n.value = 2; };
  const el = grid(card(field('Names or items', area), segmented([['pick', 'Pick winners'], ['shuffle', 'Shuffle the list'], ['teams', 'Make teams']], mode, setMode), n.el,
    h('div', { class: 'calc-actions' }, button('Go', go, { iconName: 'Shuffle' }))), out.el);
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const show = (k) => body.replaceChildren({ numbers: numbersView, dice: diceView, coin: coinView, list: listView }[k]());
  root.append(h('div', { class: 'calc' }, segmented([['numbers', 'Numbers'], ['dice', 'Dice'], ['coin', 'Coin flip'], ['list', 'Names & lists']], 'numbers', show), body,
    note("Results come from your browser's cryptographic random generator and are sampled without bias. Nothing is sent anywhere, so a result cannot be reproduced or proven later.")));
  show('numbers');
}
