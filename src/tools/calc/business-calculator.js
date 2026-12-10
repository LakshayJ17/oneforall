// Business calculator: break-even, ROI, commission (flat or tiered), freelance rate,
// unit price comparison and inflation. Maths lives in _biz-calc.mjs.
import * as B from './_biz-calc.mjs';
import { h, icon, num, fmt, money, card, row, rows, outBox, grid, note, heading, table, field, button, currencySelect, defaultCurrency, prefs, copyIcon } from './_calc-ui.js';
import { segmented } from '../../ui.js';

const DEF = {
  tab: 'be',
  fixed: 100000, price: 500, variable: 300, target: '',
  invested: 10000, returned: 15000, gain: 5000, roiMode: 'returned', years: 2,
  sale: 80000, rate: 5, base: '', comMode: 'flat',
  tiers: [{ upTo: 10000, rate: 5 }, { upTo: 50000, rate: 7.5 }, { upTo: null, rate: 10 }],
  income: 60000, costs: 10000, taxPct: 25, hoursWeek: 30, weeksOff: 6, marginPct: '',
  items: [{ name: 'Small pack', price: 4, qty: 500, unit: 'g' }, { name: 'Big pack', price: 7.5, qty: 1, unit: 'kg' }],
  amount: 1000, infRate: 6, infYears: 10,
};
const del = (label, fn) => h('button', { type: 'button', class: 'icon-btn', title: label, 'aria-label': label, onclick: fn }, icon('X', 16));
const sub = (t) => h('p', { class: 'calc-sub' }, t);
const signCls = (x) => (x < 0 ? 'biz-neg' : x > 0 ? 'biz-pos' : '');

export async function mount(root) {
  const saved = prefs.get('biz', {});
  const s = { ...DEF, ...saved };
  if (!Array.isArray(s.tiers) || !s.tiers.length) s.tiers = DEF.tiers.map((t) => ({ ...t }));
  if (!Array.isArray(s.items) || s.items.length < 2) s.items = DEF.items.map((t) => ({ ...t }));
  let cur = defaultCurrency();
  const m = (x, dp = 2) => money(x, cur, dp);
  const save = () => prefs.set('biz', s);
  const body = h('div', {});
  const curField = (calc) => field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }));
  const val = (k) => (typeof s[k] === 'number' && Number.isFinite(s[k]) ? s[k] : NaN);
  const inp = (key, label, calc, opts = {}) => {
    const f = num(label, s[key], { min: 0, ...opts, onInput: () => { s[key] = Number.isFinite(f.value) ? f.value : null; save(); calc(); } });
    f.input.dataset.key = key;
    return f;
  };
  const missing = (...keys) => keys.some((k) => !Number.isFinite(val(k)));
  const fail = (out, r, needKeys, emptyMsg) => { out.set(missing(...needKeys) ? sub(emptyMsg) : note(r.error, true)); };

  function beView() {
    const out = outBox();
    const calc = () => {
      const a = { fixed: val('fixed'), price: val('price'), variable: val('variable'), target: val('target') };
      const r = B.breakEven(a);
      if (r.error) return fail(out, r, ['fixed', 'price', 'variable'], 'Enter fixed costs, price and variable cost per unit.');
      const steps = B.volumeSteps(r.units, r.targetUnits);
      const t = table(['Units sold', 'Revenue', 'Total costs', 'Profit'],
        steps.map((u) => { const p = B.profitAt(a, u); return [fmt(u, 0), m(p.revenue), m(p.costs), h('span', { class: signCls(p.profit) }, m(p.profit))]; }), { numeric: [0, 1, 2, 3] });
      steps.forEach((u, i) => { if (u === r.unitsWhole) t.querySelectorAll('tbody tr')[i].classList.add('biz-best'); });
      out.set(sub('Break-even point'),
        h('div', { class: 'calc-hero', 'data-out': 'be-units' }, `${fmt(r.unitsWhole, 0)} units`),
        rows(row('Break-even revenue', m(r.revenue), { copy: String(Math.round(r.revenue * 100) / 100) }),
          r.unitsWhole !== r.units ? row('Exact break-even', `${fmt(r.units, 2)} units`) : null,
          row('Contribution margin per unit', m(r.cm)),
          row('Contribution margin ratio', `${fmt(r.cmPct, 2)}%`),
          r.targetUnits != null ? row(`Units for a profit of ${m(a.target)}`, `${fmt(r.targetUnitsWhole, 0)} units`, { copy: String(r.targetUnitsWhole), cls: 'biz-target' }) : null,
          r.targetUnits != null ? row('Revenue for that profit', m(r.targetRevenue)) : null),
        h('div', { class: 'calc-formula' }, `Break-even units = fixed costs / (price - variable cost) = ${fmt(a.fixed, 2)} / ${fmt(r.cm, 2)}`),
        heading('Profit at different volumes'), t);
    };
    const el = grid(card(
      h('div', { class: 'calc-fields two biz-top' }, inp('fixed', 'Fixed costs', calc, { hint: 'Rent, salaries and other costs that do not change with sales.' }).el, curField(calc)),
      h('div', { class: 'calc-fields two biz-top' }, inp('price', 'Price per unit', calc).el, inp('variable', 'Variable cost per unit', calc).el),
      inp('target', 'Target profit (optional)', calc, { min: undefined, placeholder: 'e.g. 50000' }).el), out.el);
    calc();
    return el;
  }

  function roiView() {
    const out = outBox();
    const ret = inp('returned', 'Amount returned', calc, { hint: 'What the investment is worth now, or what you got back.' });
    const gain = inp('gain', 'Gain or loss', calc, { min: undefined, hint: 'Profit on the investment. Use a minus sign for a loss.' });
    const show = () => { ret.el.hidden = s.roiMode !== 'returned'; gain.el.hidden = s.roiMode !== 'gain'; };
    function calc() {
      const r = B.roi({ invested: val('invested'), returned: s.roiMode === 'returned' ? val('returned') : NaN, gain: s.roiMode === 'gain' ? val('gain') : NaN, years: val('years') });
      if (r.error) return fail(out, r, ['invested', s.roiMode], 'Enter the amount invested and what it returned.');
      out.set(sub('Return on investment'),
        h('div', { class: 'calc-hero', 'data-out': 'roi' }, h('span', { class: signCls(r.roiPct) }, `${fmt(r.roiPct, 2)}%`)),
        rows(row('ROI', `${fmt(r.roiPct, 2)}%`, { copy: fmt(r.roiPct, 2) + '%' }),
          row('Net profit', h('span', { class: signCls(r.net) }, m(r.net)), { copy: String(Math.round(r.net * 100) / 100) }),
          row('Amount returned', m(r.returned)),
          row('Money multiple', `${fmt(r.multiple, 3)}x`),
          r.annualPct != null ? row(`Annualised ROI over ${fmt(val('years'), 2)} years`, `${fmt(r.annualPct, 2)}% a year`, { copy: fmt(r.annualPct, 2) + '%' }) : null),
        r.annualNote ? note(r.annualNote, true) : null,
        h('div', { class: 'calc-formula' }, 'ROI = (returned - invested) / invested x 100'),
        r.annualPct != null ? note(`Annualised ROI is the steady yearly rate (like CAGR) that turns ${m(val('invested'))} into ${m(r.returned)} in ${fmt(val('years'), 2)} years: (returned / invested) ^ (1 / years) - 1.`) : note('Add a period in years to see the annualised (yearly) return.'));
    }
    const el = grid(card(
      segmented([['returned', 'I know the amount returned'], ['gain', 'I know the gain']], s.roiMode, (v) => { s.roiMode = v; save(); show(); calc(); }),
      h('div', { class: 'calc-fields two biz-top' }, inp('invested', 'Amount invested', calc).el, curField(calc)),
      ret.el, gain.el, inp('years', 'Period in years (optional)', calc, { placeholder: 'e.g. 3' }).el), out.el);
    show(); calc();
    return el;
  }

  function comView() {
    const out = outBox();
    const list = h('div', { class: 'calc-list-rows' });
    const rate = inp('rate', 'Commission rate (%)', calc);
    const tierBox = h('div', { class: 'calc-col' });
    const tierNum = (t, k, i, label, ph) => {
      const input = h('input', { class: 'input', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: t[k] ?? '', placeholder: ph, 'aria-label': label,
        oninput: (e) => { t[k] = e.target.value.trim() === '' ? null : e.target.valueAsNumber; save(); calc(); } });
      input.dataset.key = `tier-${k}-${i}`;
      return input;
    };
    function render() {
      list.replaceChildren(h('div', { class: 'calc-list-row two field-label' }, h('span', {}, 'Sales up to'), h('span', {}, 'Rate (%)'), h('span', {})),
        ...s.tiers.map((t, i) => h('div', { class: 'calc-list-row two' },
          tierNum(t, 'upTo', i, `Tier ${i + 1} up to`, i === s.tiers.length - 1 ? 'and above' : 'amount'),
          tierNum(t, 'rate', i, `Tier ${i + 1} rate`, '%'),
          s.tiers.length > 1 ? del(`Remove tier ${i + 1}`, () => { s.tiers.splice(i, 1); save(); render(); calc(); }) : h('span', {}))));
    }
    const show = () => { rate.el.hidden = s.comMode !== 'flat'; tierBox.hidden = s.comMode !== 'tiered'; };
    function calc() {
      const a = { sale: val('sale'), base: val('base') };
      const r = s.comMode === 'flat' ? B.commissionFlat({ ...a, rate: val('rate') }) : B.commissionTiered({ ...a, tiers: s.tiers.map((t) => ({ upTo: t.upTo ?? NaN, rate: t.rate ?? NaN })) });
      if (r.error) return fail(out, r, s.comMode === 'flat' ? ['sale', 'rate'] : ['sale'], 'Enter the sale amount and the commission rate.');
      const fmtTo = (p) => (Number.isFinite(p.to) ? m(p.to, 0) : 'and above');
      out.set(sub('Commission'),
        h('div', { class: 'calc-hero', 'data-out': 'commission' }, m(r.commission)),
        rows(row('Commission', m(r.commission), { copy: String(Math.round(r.commission * 100) / 100) }),
          row('Effective rate', `${fmt(r.effectivePct, 3)}%`),
          Number.isFinite(a.base) && a.base > 0 ? row('Take-home pay (base + commission)', m(r.pay), { copy: String(Math.round(r.pay * 100) / 100) }) : null,
          row('Left from the sale after commission', m(r.left))),
        s.comMode === 'tiered' && r.parts.length ? [heading('How each tier adds up'),
          table(['Tier', 'Rate', 'Sales in tier', 'Commission'], r.parts.map((p) => [`${m(p.from, 0)} to ${fmtTo(p)}`, `${fmt(p.rate, 3)}%`, m(p.amount), m(p.commission)]), { numeric: [1, 2, 3] })] : null,
        r.uncovered ? note(`${m(r.uncovered)} of the sale is above your last tier and earns no commission. Leave the last "up to" empty to cover everything above it.`, true) : null,
        s.comMode === 'tiered' ? note('Tiers work like tax slabs: each rate applies only to the part of the sale inside its tier, not to the whole sale.') : null);
    }
    tierBox.append(list, h('div', { class: 'calc-actions' }, button('Add tier', () => {
      if (s.tiers.length >= 10) return;
      const last = s.tiers[s.tiers.length - 1];
      if (last.upTo == null) { const prev = s.tiers.length > 1 ? s.tiers[s.tiers.length - 2].upTo || 0 : 0; last.upTo = prev ? prev * 2 : 10000; }
      s.tiers.push({ upTo: null, rate: last.rate ?? 0 }); save(); render(); calc();
    }, { variant: 'secondary', iconName: 'Plus' })));
    const el = grid(card(
      segmented([['flat', 'Flat rate'], ['tiered', 'Tiered (slabs)']], s.comMode, (v) => { s.comMode = v; save(); show(); calc(); }),
      h('div', { class: 'calc-fields two biz-top' }, inp('sale', 'Sale amount', calc).el, curField(calc)),
      rate.el, tierBox, inp('base', 'Base pay (optional)', calc, { hint: 'Fixed pay for the same period, to see total take-home.' }).el), out.el);
    render(); show(); calc();
    return el;
  }

  function freeView() {
    const out = outBox();
    function calc() {
      const r = B.freelanceRate({ income: val('income'), costs: val('costs'), taxPct: val('taxPct'), hoursWeek: val('hoursWeek'), weeksOff: val('weeksOff'), marginPct: val('marginPct') });
      if (r.error) return fail(out, r, ['income', 'hoursWeek'], 'Enter the income you want and your billable hours a week.');
      out.set(sub('Charge at least'),
        h('div', { class: 'calc-hero', 'data-out': 'hourly' }, `${m(r.hourly)} / hour`),
        rows(row('Hourly rate', m(r.hourly), { copy: String(Math.ceil(r.hourly * 100) / 100) }),
          row('Day rate (8 hours)', m(r.daily), { copy: String(Math.ceil(r.daily * 100) / 100) }),
          row('Monthly billing (yearly / 12)', m(r.monthly), { copy: String(Math.ceil(r.monthly * 100) / 100) }),
          row('Billable hours a year', `${fmt(r.hours, 1)} h`),
          row('Working weeks', fmt(r.weeks, 1))),
        heading('Where a year of billing goes'),
        table(['Part', 'A year'], [['Take-home income', m(val('income'))], ['Tax', m(r.tax)], ['Business costs', m(r.costs)], r.margin ? ['Profit margin', m(r.margin)] : null, ['You need to bill', m(r.revenue)]].filter(Boolean), { numeric: [1] }),
        note('Billable hours are the hours a client pays for. Admin, sales and learning are not billable, so many freelancers bill fewer hours than they work.'));
    }
    const el = grid(card(
      h('div', { class: 'calc-fields two biz-top' }, inp('income', 'Yearly take-home income', calc, { hint: 'After tax and costs.' }).el, curField(calc)),
      h('div', { class: 'calc-fields two biz-top' }, inp('costs', 'Business costs a year', calc, { hint: 'Software, equipment, insurance.' }).el, inp('taxPct', 'Tax rate (%)', calc, { max: 99 }).el),
      h('div', { class: 'calc-fields two biz-top' }, inp('hoursWeek', 'Billable hours a week', calc).el, inp('weeksOff', 'Weeks off a year', calc, { hint: 'Holidays, sick days, gaps.' }).el),
      inp('marginPct', 'Profit margin (%, optional)', calc, { placeholder: '0' }).el), out.el);
    calc();
    return el;
  }

  function unitView() {
    const out = outBox();
    const list = h('div', { class: 'biz-items' });
    const unitOpts = Object.entries(B.UNITS);
    const itemNum = (it, k, i, label) => {
      const input = h('input', { class: 'input', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: it[k] ?? '',
        oninput: (e) => { it[k] = e.target.value.trim() === '' ? null : e.target.valueAsNumber; save(); calc(); } });
      input.dataset.key = `item-${k}-${i}`;
      return field(label, input);
    };
    function render() {
      list.replaceChildren(...s.items.map((it, i) => {
        const name = h('input', { class: 'input', type: 'text', value: it.name || '', placeholder: `Product ${i + 1}`, 'aria-label': `Product ${i + 1} name`,
          oninput: (e) => { it.name = e.target.value; save(); calc(); } });
        name.dataset.key = `item-name-${i}`;
        const unit = h('select', { class: 'input', onchange: (e) => { it.unit = e.target.value; save(); calc(); } }, unitOpts.map(([k, u]) => h('option', { value: k, selected: k === it.unit }, u.label)));
        unit.dataset.key = `item-unit-${i}`;
        return h('div', { class: 'biz-item' },
          h('div', { class: 'biz-item-head' }, name, s.items.length > 2 ? del(`Remove product ${i + 1}`, () => { s.items.splice(i, 1); save(); render(); calc(); }) : h('span', {})),
          h('div', { class: 'biz-three' }, itemNum(it, 'price', i, 'Price'), itemNum(it, 'qty', i, 'Quantity'), field('Unit', unit)));
      }));
      addBtn.hidden = s.items.length >= 6;
    }
    const addBtn = button('Add product', () => { if (s.items.length < 6) { s.items.push({ name: '', price: null, qty: null, unit: s.items[s.items.length - 1].unit || 'g' }); save(); render(); calc(); } }, { variant: 'secondary', iconName: 'Plus' });
    function calc() {
      const r = B.unitPrices(s.items.map((it) => ({ ...it, price: it.price ?? NaN, qty: it.qty ?? NaN })));
      const valid = r.items.filter((x) => x.valid);
      if (valid.length < 2) { out.set(sub('Enter a price and quantity for at least two products.')); return; }
      const perLabel = (g) => `per ${B.PER[g].unit}`;
      const groups = Object.entries(r.groups);
      const [g0, info0] = groups[0];
      const best = r.items[info0.cheapest];
      const t = table(['Product', 'Price per unit', 'Per 100 g / ml', 'vs cheapest'], r.items.map((it) => (it.valid
        ? [it.name, `${m(it.per)} ${perLabel(it.group)}`, it.group === 'count' ? '-' : m(it.per / 10), it.cheapest ? 'Cheapest' : it.vsBest == null ? '-' : `+${fmt(it.vsBest, 1)}%`]
        : [it.name, it.error, '-', '-'])), { numeric: [1, 2, 3] });
      r.items.forEach((it, i) => { if (it.valid && it.cheapest && r.groups[it.group].count > 1) t.querySelectorAll('tbody tr')[i].classList.add('biz-best'); });
      const second = valid.filter((x) => x.group === g0 && !x.cheapest).sort((a, b) => a.per - b.per)[0];
      out.set(sub(groups.length > 1 ? `Cheapest by ${g0 === 'mass' ? 'weight' : g0 === 'volume' ? 'volume' : 'count'}` : 'Cheapest'),
        h('div', { class: 'calc-hero', 'data-out': 'cheapest' }, best.name),
        rows(row('Price per unit', `${m(best.per)} ${perLabel(g0)}`, { copy: `${best.name}: ${m(best.per)} ${perLabel(g0)}` }),
          second ? row(`Saving vs ${second.name}`, `${fmt(second.vsBest, 1)}% cheaper per ${B.PER[g0].unit}`) : null,
          ...groups.slice(1).map(([g, info]) => row(`Cheapest by ${g === 'volume' ? 'volume' : 'count'}`, `${r.items[info.cheapest].name}: ${m(r.items[info.cheapest].per)} ${perLabel(g)}`))),
        h('div', { class: 'calc-wrap-cells biz-unit-table' }, t),
        r.mixed ? note('Products sold by weight, by volume and by count cannot be compared with each other, so each kind is compared separately.') : null);
    }
    const el = grid(card(h('div', { class: 'calc-fields two biz-top' }, curField(calc)), list, h('div', { class: 'calc-actions' }, addBtn),
      h('p', { class: 'calc-sub' }, 'Compare 2 to 6 products. Grams and kilograms, millilitres and litres are converted for you.')), out.el);
    render(); calc();
    return el;
  }

  function infView() {
    const out = outBox();
    function calc() {
      const a = { amount: val('amount'), rate: val('infRate'), years: val('infYears') };
      const r = B.inflation(a);
      if (r.error) return fail(out, r, ['amount', 'infRate', 'infYears'], 'Enter an amount, an inflation rate and a number of years.');
      const d = B.rule72({ rate: a.rate, years: a.years });
      const y = fmt(a.years, 2);
      out.set(sub(`The same thing in ${y} years will cost`),
        h('div', { class: 'calc-hero', 'data-out': 'future' }, m(r.future)),
        rows(row(`Future cost after ${y} years`, m(r.future), { copy: String(Math.round(r.future * 100) / 100) }),
          row(`Today's value of ${m(a.amount)} received in ${y} years`, m(r.today), { copy: String(Math.round(r.today * 100) / 100) }),
          row('Total price change', `${fmt((r.factor - 1) * 100, 2)}%`),
          row('Buying power lost', `${fmt(r.powerLossPct, 2)}%`)),
        h('div', { class: 'calc-formula' }, `Future cost = amount x (1 + ${fmt(a.rate, 3)} / 100) ^ ${y}`),
        note([d.years72 != null ? `Rule of 72: at ${fmt(a.rate, 2)}% a year prices double in about ${fmt(d.years72, 1)} years (72 / ${fmt(a.rate, 2)}; exactly ${fmt(d.yearsExact, 2)} years).` : 'Rule of 72: with a rate of 0% or less, prices never double.',
          d.rate72 != null ? ` To double in ${y} years you need about ${fmt(d.rate72, 2)}% a year (72 / ${y}; exactly ${fmt(d.rateExact, 2)}%).` : ''].join('')));
    }
    const el = grid(card(
      h('div', { class: 'calc-fields two biz-top' }, inp('amount', 'Amount', calc, { hint: 'A price today, or a sum you will get later.' }).el, curField(calc)),
      h('div', { class: 'calc-fields two biz-top' }, inp('infRate', 'Inflation (% a year)', calc, { min: undefined }).el, inp('infYears', 'Years', calc, { max: 200 }).el)), out.el);
    calc();
    return el;
  }

  const views = { be: beView, roi: roiView, com: comView, free: freeView, unit: unitView, inf: infView };
  if (!views[s.tab]) s.tab = 'be';
  const show = (k) => { s.tab = k; save(); body.replaceChildren(views[k]()); };
  root.append(h('div', { class: 'calc biz' },
    segmented([['be', 'Break-even'], ['roi', 'ROI'], ['com', 'Commission'], ['free', 'Freelance rate'], ['unit', 'Unit price'], ['inf', 'Inflation']], s.tab, show), body));
  show(s.tab);
}
