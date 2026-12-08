import { invest, cagr, doubling } from './_calc-finance.js';
import { h, num, fmt, money, card, row, rows, outBox, grid, note, heading, table, csvDownload, currencySelect, defaultCurrency, pick, button, field } from './_calc-ui.js';
import { segmented } from '../../ui.js';

/** Stacked bars: invested vs interest per year (SVG, scales to the container). */
function chart(data, m) {
  const W = 640, H = 240, L = 8, B = 22, T = 8;
  const max = Math.max(...data.map((d) => d.balance), 1);
  const n = data.length, bw = (W - L * 2) / n, y = (v) => T + (H - B - T) * (1 - v / max);
  const step = Math.ceil(n / 12);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'calc-chart'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Balance grows to ${m(data.at(-1).balance)} after ${data.at(-1).year} years`);
  const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; svg.append(e); return e; };
  add('line', { x1: L, x2: W - L, y1: H - B, y2: H - B, class: 'axis' });
  data.forEach((d, i) => {
    const x = L + i * bw + bw * 0.12, w = bw * 0.76;
    const inv = Math.max(0, Math.min(d.invested, d.balance));
    add('rect', { x, y: y(inv), width: w, height: Math.max(0, H - B - y(inv)), class: 's1' }).append(Object.assign(document.createElementNS(NS, 'title'), { textContent: `Year ${d.year}: invested ${m(d.invested)}` }));
    if (d.balance > inv) add('rect', { x, y: y(d.balance), width: w, height: y(inv) - y(d.balance), class: 's2' }).append(Object.assign(document.createElementNS(NS, 'title'), { textContent: `Year ${d.year}: balance ${m(d.balance)}` }));
    if (i % step === step - 1 || n <= 12) add('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle' }, String(d.year));
  });
  return svg;
}

function growth() {
  let cur = defaultCurrency(), last = null;
  const out = outBox(), tbl = outBox();
  const initial = num('Starting amount', 10000, { onInput: calc, min: 0 });
  const contrib = num('Regular contribution', 500, { onInput: calc, min: 0 });
  const cfreq = pick('Contributed', [[12, 'Monthly'], [4, 'Quarterly'], [2, 'Every 6 months'], [1, 'Yearly']], 12, calc);
  const timing = pick('Paid in at the', [['end', 'End of each period'], ['begin', 'Start of each period (SIP style)']], 'end', calc);
  const rate = num('Expected return (% per year)', 8, { onInput: calc });
  const comp = pick('Compounded', [[1, 'Yearly'], [2, 'Every 6 months'], [4, 'Quarterly'], [12, 'Monthly'], [365, 'Daily'], [0, 'Continuously']], 12, calc);
  const years = num('Years', 20, { onInput: calc, min: 0, max: 100 });
  const step = num('Raise contribution each year by (%)', '', { onInput: calc, min: 0, placeholder: '0' });
  const infl = num('Inflation (% per year)', '', { onInput: calc, min: 0, placeholder: '0' });
  const m = (x) => money(x, cur, 0);
  function calc() {
    const a = { initial: initial.value || 0, contribution: contrib.value || 0, contribFreq: +cfreq.value, rate: rate.value, compound: +comp.value, years: years.value, timing: timing.value, stepUp: step.value || 0, inflation: infl.value || 0 };
    if (!Number.isFinite(a.rate) || !(a.years > 0) || a.years > 100 || a.rate <= -100) { out.set(h('p', { class: 'calc-sub' }, 'Enter a return rate and a number of years (up to 100).')); tbl.set(); return; }
    const r = invest(a);
    last = r;
    const pct = r.balance > 0 ? Math.max(0, Math.min(100, (r.interest / r.balance) * 100)) : 0;
    out.set(h('div', { class: 'calc-sub' }, `Value after ${fmt(a.years, 2)} years`), h('div', { class: 'calc-hero' }, m(r.balance)),
      chart(r.rows, m),
      h('div', { class: 'calc-legend' }, h('span', {}, h('i', { class: 'k1' }), 'Amount invested'), h('span', {}, h('i', { class: 'k2' }), 'Growth')),
      rows(row('Total invested', m(r.invested)), row('Growth earned', `${m(r.interest)} (${fmt(pct, 1)}% of the final value)`),
        a.inflation > 0 ? row("In today's money", m(r.real)) : null, row('Effective annual rate', `${fmt(r.effectiveRate, 3)}%`)));
    tbl.set(h('div', { class: 'panel-head' }, heading('Year by year'),
      button('CSV', () => csvDownload('investment-growth.csv', ['Year', 'Invested', 'Growth', 'Balance', 'Real value'], last.rows.map((x) => [x.year, x.invested.toFixed(2), x.interest.toFixed(2), x.balance.toFixed(2), x.real.toFixed(2)])), { variant: 'secondary', iconName: 'Download' })),
      table(['Year', 'Invested', 'Growth', 'Balance', ...(a.inflation > 0 ? ["Today's money"] : [])], r.rows.map((x) => [fmt(x.year, 2), m(x.invested), m(x.interest), m(x.balance), ...(a.inflation > 0 ? [m(x.real)] : [])]), { numeric: [1, 2, 3, 4], maxHeight: 420 }));
  }
  const el = h('div', { class: 'calc' }, grid(card(h('div', { class: 'calc-fields two' }, initial.el, field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }))),
    h('div', { class: 'calc-fields two' }, contrib.el, cfreq.el), timing.el, h('div', { class: 'calc-fields two' }, rate.el, comp.el), years.el, h('div', { class: 'calc-fields two' }, step.el, infl.el)), out.el, true), tbl.el);
  calc();
  return el;
}

function cagrView() {
  const out = outBox();
  const a = num('Starting value', 10000, { onInput: calc, min: 0 }), b = num('Ending value', 25000, { onInput: calc, min: 0 }), y = num('Years', 5, { onInput: calc, min: 0 });
  const r = num('Or: time to double at (% per year)', 8, { onInput: calc, min: 0 });
  function calc() {
    const c = cagr(a.value, b.value, y.value), d = doubling(r.value);
    out.set(Number.isFinite(c) ? [h('div', { class: 'calc-sub' }, 'Compound annual growth rate (CAGR)'), h('div', { class: 'calc-hero' }, `${fmt(c, 3)}%`),
      rows(row('Total growth', `${fmt((b.value / a.value - 1) * 100, 2)}%`), row('Growth multiple', `${fmt(b.value / a.value, 4)}×`)),
      h('div', { class: 'calc-formula' }, `(${b.value} ÷ ${a.value})^(1 ÷ ${y.value}) − 1`)] : h('p', { class: 'calc-sub' }, 'Enter a starting value above zero, an ending value and the number of years.'),
    d ? rows(row(`Years to double at ${fmt(r.value, 2)}%`, `${fmt(d.exact, 2)} years`), row('Rule of 72 estimate', `${fmt(d.rule72, 2)} years`)) : null);
  }
  const el = grid(card(h('div', { class: 'calc-fields two' }, a.el, b.el), y.el, r.el), out.el);
  calc();
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const show = (k) => body.replaceChildren(k === 'cagr' ? cagrView() : growth());
  root.append(h('div', { class: 'calc' }, segmented([['grow', 'Savings, SIP & compound interest'], ['cagr', 'CAGR & doubling time']], 'grow', show), body,
    note('These are projections from a fixed rate of return. Real investments rise and fall, and past returns do not predict future ones.')));
  show('grow');
}
