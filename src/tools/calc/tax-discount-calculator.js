import { tax, discount, margin, roundTo } from './_calc-finance.js';
import { h, num, fmt, money, card, row, rows, outBox, grid, note, currencySelect, defaultCurrency, field } from './_calc-ui.js';
import { segmented } from '../../ui.js';

let cur = defaultCurrency();
const m = (x) => money(x, cur);
const curField = (calc) => field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }));
const chips = (values, onPick, suffix = '%') => h('div', { class: 'calc-actions' }, values.map((v) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => onPick(v) }, `${v}${suffix}`)));

function taxView() {
  const out = outBox();
  let mode = 'add', kind = 'gst', intra = true;
  const amount = num('Amount', 1000, { onInput: calc, min: 0 }), rate = num('Tax rate (%)', 18, { onInput: calc, min: 0 });
  const presets = h('div', {});
  const split = h('div', {});
  const setKind = () => {
    presets.replaceChildren(chips(kind === 'gst' ? [0.25, 3, 5, 12, 18, 28] : kind === 'vat' ? [5, 7, 10, 19, 20, 21, 25] : [4, 6, 7.25, 8.25, 8.875, 10], (v) => { rate.value = v; calc(); }));
    split.replaceChildren(...(kind === 'gst' ? [segmented([[true, 'Within the state (CGST + SGST)'], [false, 'Between states (IGST)']], intra, (v) => { intra = v; calc(); })] : []));
  };
  function calc() {
    if (!(amount.value >= 0) || !(rate.value >= 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter an amount and a tax rate.')); return; }
    const r = mode === 'add' ? tax.add(amount.value, rate.value) : tax.remove(amount.value, rate.value);
    const name = kind === 'gst' ? 'GST' : kind === 'vat' ? 'VAT' : 'Sales tax';
    const half = roundTo(r.tax / 2), other = roundTo(r.tax - half);
    out.set(h('div', { class: 'calc-sub' }, mode === 'add' ? `Price including ${name}` : `Price before ${name}`), h('div', { class: 'calc-hero' }, m(mode === 'add' ? r.gross : r.net)),
      rows(row('Net amount (before tax)', m(r.net), { copy: String(r.net) }), row(`${name} at ${fmt(rate.value, 3)}%`, m(r.tax), { copy: String(r.tax) }),
        kind === 'gst' && intra ? [row(`CGST at ${fmt(rate.value / 2, 3)}%`, m(half)), row(`SGST at ${fmt(rate.value / 2, 3)}%`, m(other))] : null,
        kind === 'gst' && !intra ? row(`IGST at ${fmt(rate.value, 3)}%`, m(r.tax)) : null,
        row('Gross amount (with tax)', m(r.gross), { copy: String(r.gross) })),
      h('div', { class: 'calc-formula' }, mode === 'add' ? `${r.net} × (1 + ${rate.value} ÷ 100) = ${r.gross}` : `${r.gross} ÷ (1 + ${rate.value} ÷ 100) = ${r.net}`));
  }
  const el = grid(card(
    segmented([['gst', 'GST'], ['vat', 'VAT'], ['sales', 'Sales tax']], kind, (v) => { kind = v; setKind(); calc(); }),
    segmented([['add', 'Add tax to a net price'], ['remove', 'Remove tax from a total']], mode, (v) => { mode = v; calc(); }),
    h('div', { class: 'calc-fields two' }, amount.el, curField(calc)), rate.el, presets, split), out.el);
  setKind(); calc();
  return el;
}

function discountView() {
  const out = outBox();
  const price = num('Original price', 1000, { onInput: calc, min: 0 }), d1 = num('Discount (%)', 20, { onInput: calc, min: 0, max: 100 }), d2 = num('Extra discount (%)', '', { onInput: calc, min: 0, max: 100, placeholder: '0' });
  const t = num('Tax added after discount (%)', '', { onInput: calc, min: 0, placeholder: '0' });
  function calc() {
    if (!(price.value >= 0) || [d1.value, d2.value].some((x) => x > 100 || x < 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter a price, and discounts between 0 and 100%.')); return; }
    const r = discount(price.value, [d1.value || 0, d2.value || 0], t.value || 0);
    out.set(h('div', { class: 'calc-sub' }, 'You pay'), h('div', { class: 'calc-hero' }, m(r.total)),
      rows(row('You save', `${m(r.saved)} (${fmt(r.effective, 2)}% off)`), ...r.steps.map((s, i) => row(`After ${i ? 'extra ' : ''}${fmt(s.percent, 2)}% off`, m(s.price))),
        r.tax ? row(`Tax at ${fmt(t.value, 3)}%`, m(r.tax)) : null),
      r.steps.length > 1 ? note(`Two discounts of ${fmt(d1.value, 2)}% and ${fmt(d2.value, 2)}% are not ${fmt(d1.value + d2.value, 2)}% off: the second applies to the already reduced price, so the total is ${fmt(r.effective, 2)}% off.`) : null);
  }
  const el = grid(card(h('div', { class: 'calc-fields two' }, price.el, curField(calc)), d1.el, chips([10, 15, 20, 25, 30, 50, 70], (v) => { d1.value = v; calc(); }), d2.el, t.el), out.el);
  calc();
  return el;
}

function marginView() {
  const out = outBox();
  let mode = 'cp';
  const cost = num('Cost', 60, { onInput: calc, min: 0 }), price = num('Selling price', 100, { onInput: calc, min: 0 }), mg = num('Margin (%)', 40, { onInput: calc }), mk = num('Markup (%)', 66.67, { onInput: calc });
  const show = () => { cost.el.hidden = !['cp', 'cm', 'ck'].includes(mode); price.el.hidden = !['cp', 'pm', 'pk'].includes(mode); mg.el.hidden = !['cm', 'pm'].includes(mode); mk.el.hidden = !['ck', 'pk'].includes(mode); };
  function calc() {
    const a = { cp: { cost: cost.value, price: price.value }, cm: { cost: cost.value, marginPct: mg.value }, ck: { cost: cost.value, markupPct: mk.value }, pm: { price: price.value, marginPct: mg.value }, pk: { price: price.value, markupPct: mk.value } }[mode];
    if (Object.values(a).some(Number.isNaN)) { out.set(h('p', { class: 'calc-sub' }, 'Fill in both values.')); return; }
    const r = margin(a);
    if (!r || !Number.isFinite(r.price) || !Number.isFinite(r.cost)) { out.set(note('A margin of 100% or more is not possible with a real cost.', true)); return; }
    out.set(h('div', { class: 'calc-sub' }, 'Profit'), h('div', { class: 'calc-hero' }, m(r.profit)),
      rows(row('Cost', m(r.cost)), row('Selling price', m(r.price)), row('Margin (profit ÷ price)', `${fmt(r.marginPct, 2)}%`), row('Markup (profit ÷ cost)', `${fmt(r.markupPct, 2)}%`)));
  }
  const el = grid(card(field('I know', h('select', { class: 'input', onchange: (e) => { mode = e.target.value; show(); calc(); } },
    [['cp', 'Cost and selling price'], ['cm', 'Cost and margin'], ['ck', 'Cost and markup'], ['pm', 'Selling price and margin'], ['pk', 'Selling price and markup']].map(([v, l]) => h('option', { value: v }, l)))),
  cost.el, price.el, mg.el, mk.el, curField(calc)), out.el);
  show(); calc();
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const show = (k) => body.replaceChildren({ tax: taxView, discount: discountView, margin: marginView }[k]());
  root.append(h('div', { class: 'calc' }, segmented([['tax', 'GST / VAT / sales tax'], ['discount', 'Discount'], ['margin', 'Margin & markup']], 'tax', show), body));
  show('tax');
}
