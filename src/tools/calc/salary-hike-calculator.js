// Salary hike / appraisal calculator: new salary from a hike %, hike % from a new offer,
// the real hike after inflation, and a few years of growth.
import { applyHike, hikePct, realHike, projection } from './_salary-tax.mjs';
import { h, num, fmt, money, card, row, rows, outBox, grid, note, heading, table, field, currencySelect, defaultCurrency, prefs } from './_calc-ui.js';
import { segmented } from '../../ui.js';

export async function mount(root) {
  const s = { mode: 'pct', period: 'year', current: 1000000, pct: 10, next: 1150000, inflation: 5, years: 5, ...prefs.get('hike', {}) };
  let cur = defaultCurrency();
  const m = (x) => money(x, cur, 0);
  const save = () => prefs.set('hike', s);
  const out = outBox();
  const proj = outBox();

  const inp = (key, label, opts = {}) => {
    const f = num(label, s[key], { min: 0, ...opts, onInput: () => { s[key] = f.value; calc(); } });
    f.input.dataset.key = key;
    return f;
  };
  const current = inp('current', 'Current salary');
  const pct = inp('pct', 'Hike (%)', { min: -100 });
  const next = inp('next', 'New salary or offer');
  const inflation = inp('inflation', 'Inflation (% a year)', { hint: 'Used for the real hike: what the raise is worth after prices go up.' });
  const years = inp('years', 'Years to project', { min: 1, max: 40, step: 1 });
  const chips = h('div', { class: 'calc-actions' }, [3, 5, 8, 10, 12, 15, 20, 30, 50].map((v) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { pct.value = v; s.pct = v; calc(); } }, `${v}%`)));
  const show = () => { pct.el.hidden = chips.hidden = s.mode !== 'pct'; next.el.hidden = s.mode !== 'new'; };

  function calc() {
    save();
    const per = s.period === 'month' ? 'a month' : 'a year';
    const toYear = (x) => (s.period === 'month' ? x * 12 : x);
    const c = s.current;
    if (!(c > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter your current salary.')); proj.set(); return; }
    let newSal, p;
    if (s.mode === 'pct') {
      if (!Number.isFinite(s.pct)) { out.set(h('p', { class: 'calc-sub' }, 'Enter the hike percentage.')); proj.set(); return; }
      p = s.pct; newSal = applyHike(c, p);
    } else {
      if (!(s.next > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter the new salary or offer.')); proj.set(); return; }
      newSal = s.next; p = hikePct(c, newSal);
    }
    const inc = newSal - c;
    const infl = Number.isFinite(s.inflation) ? s.inflation : 0;
    const real = realHike(p, infl);
    out.set(
      h('div', { class: 'calc-sub' }, s.mode === 'pct' ? `New salary ${per}` : 'Your hike'),
      h('div', { class: 'calc-hero', 'data-out': 'hero' }, s.mode === 'pct' ? m(newSal) : `${fmt(p, 2)}%`),
      rows(
        row(`New salary ${per}`, m(newSal), { copy: String(Math.round(newSal)) }),
        row(`Increase ${per}`, `${inc >= 0 ? '+' : ''}${m(inc)}`),
        s.period === 'year' ? row('New salary a month', m(newSal / 12)) : row('New salary a year', m(newSal * 12)),
        s.period === 'year' ? row('Increase a month', m(inc / 12)) : row('Increase a year', m(inc * 12)),
        row('Hike', `${fmt(p, 2)}%`),
        infl ? row(`Real hike after ${fmt(infl, 2)}% inflation`, `${fmt(real, 2)}%`) : null),
      infl && real < 0 ? note(`After ${fmt(infl, 2)}% inflation this raise buys less than your current salary does today.`, true) : null,
      infl && real >= 0 ? note(`Prices rising ${fmt(infl, 2)}% a year eat part of the raise: in today's money it is worth ${m(toYear(c) * real / 100)} a year.`) : null);

    const n = Math.min(40, Math.max(1, Math.round(s.years || 0)));
    if (!Number.isFinite(p) || !n) { proj.set(); return; }
    const list = projection(toYear(newSal), p, n - 1);
    proj.set(heading(`If you get a ${fmt(p, 2)}% hike every year`),
      table(['Year', 'Salary a year', 'Salary a month', infl ? "In today's money" : null].filter(Boolean),
        list.map((v, i) => [String(i + 1), m(v), m(v / 12), infl ? m(v / (1 + infl / 100) ** (i + 1)) : null].filter((x) => x !== null)), { numeric: [1, 2, 3] }),
      h('p', { class: 'calc-sub' }, `Year 1 is the salary after this hike. Over ${n} years the salary grows ${fmt((list[n - 1] / toYear(c) - 1) * 100, 1)}% in total.`));
  }

  root.append(h('div', { class: 'calc' },
    segmented([['pct', 'I know the hike %'], ['new', 'I know the new salary']], s.mode, (v) => { s.mode = v; show(); calc(); }),
    grid(card(
      h('div', { class: 'calc-fields two' }, current.el, field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }))),
      segmented([['year', 'Yearly salary'], ['month', 'Monthly salary']], s.period, (v) => { s.period = v; calc(); }),
      pct.el, chips, next.el, h('div', { class: 'calc-fields two' }, inflation.el, years.el)),
    h('div', { class: 'calc-col' }, out.el, proj.el))));
  show(); calc();
}
