import { tipSplit } from './_calc-finance.js';
import { h, num, fmt, money, card, row, rows, outBox, grid, currencySelect, defaultCurrency, field, pick, note } from './_calc-ui.js';
import { checkbox } from '../../ui.js';

export async function mount(root) {
  let cur = defaultCurrency(), uneven = false, tipOnTax = false, weights = [];
  const out = outBox();
  const bill = num('Bill amount', 100, { onInput: calc, min: 0 }), tip = num('Tip (%)', 15, { onInput: calc, min: 0 }), people = num('Number of people', 2, { onInput: () => { syncShares(); calc(); }, min: 1, step: 1 });
  const taxAmt = num('Tax on the bill (optional)', '', { onInput: calc, min: 0, placeholder: '0', hint: 'Only if tax is not already in the bill amount.' });
  const round = pick('Rounding', [['none', 'No rounding'], ['total', 'Round the total up'], ['person', 'Round each share up']], 'none', calc);
  const sharesBox = h('div', { class: 'calc-col', hidden: true });
  const m = (x) => money(x, cur);
  const n = () => Math.max(1, Math.min(50, Math.floor(people.value || 1)));
  function syncShares() {
    weights.length = n();
    sharesBox.replaceChildren(h('span', { class: 'field-hint' }, 'Give each person a share. For example 2 for someone paying double, 0 for a guest.'),
      h('div', { class: 'calc-fields' }, Array.from({ length: n() }, (_, i) => { const f = num(`Person ${i + 1}`, weights[i] ?? 1, { min: 0, onInput: () => { weights[i] = f.value; calc(); } }); if (weights[i] == null) weights[i] = 1; return f.el; })));
  }
  function calc() {
    if (!(bill.value >= 0) || !(tip.value >= 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter the bill amount.')); return; }
    const shares = uneven ? weights.slice(0, n()).map((w) => (Number.isFinite(w) ? w : 0)) : null;
    const r = tipSplit({ bill: bill.value, tipPct: tip.value, people: n(), taxAmount: taxAmt.value || 0, tipOnTax, round: round.value, shares });
    const even = r.perPerson.every((x) => x === r.perPerson[0]);
    out.set(h('div', { class: 'calc-sub' }, n() > 1 ? (even ? 'Each person pays' : 'Shares') : 'Total to pay'),
      even || n() === 1 ? h('div', { class: 'calc-hero' }, m(r.perPerson[0])) : rows(r.perPerson.map((x, i) => row(`Person ${i + 1}`, m(x)))),
      rows(row('Tip', `${m(r.tip)}${Math.abs(r.effectiveTipPct - tip.value) > 0.005 ? ` (${fmt(r.effectiveTipPct, 1)}% after rounding)` : ''}`), taxAmt.value > 0 ? row('Tax', m(taxAmt.value)) : null, row('Total with tip', m(r.total), { copy: String(r.total) }),
        n() > 1 ? row('Tip per person', m(r.tipPerPerson)) : null),
      !even && !uneven ? note('The total does not divide evenly, so the shares differ by one cent and add up exactly.') : null);
  }
  root.append(h('div', { class: 'calc' }, grid(card(h('div', { class: 'calc-fields two' }, bill.el, field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }))),
    tip.el, h('div', { class: 'calc-actions' }, [10, 12.5, 15, 18, 20, 25].map((v) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { tip.value = v; calc(); } }, `${v}%`))),
    h('div', { class: 'calc-fields two' }, people.el, round.el), taxAmt.el,
    checkbox('Tip on the amount including tax', false, (v) => { tipOnTax = v; calc(); }),
    checkbox('Split unevenly', false, (v) => { uneven = v; sharesBox.hidden = !v; if (v) syncShares(); calc(); }), sharesBox), out.el)));
  calc();
}
