// Marketing and ad metrics: solve CPM, CPC, CTR, conversion rate, CPA, ROAS, ROI and more from
// whatever numbers you have, plan a budget backwards from a goal, and a plain-English reference.
import { METRICS, METRIC_INPUTS, solveMetrics, planBackwards } from './_biz-calc.mjs';
import { h, num, fmt, money, card, row, rows, outBox, grid, note, heading, table, field, currencySelect, defaultCurrency, prefs } from './_calc-ui.js';
import { segmented } from '../../ui.js';

const DEF = {
  tab: 'solve', spend: 1000, impressions: 200000, clicks: 4000, conversions: 80, revenue: 5000,
  goal: 'conversions', target: 100, aov: 50, ctr: 2, cvr: 3, costModel: 'cpc', cost: 0.5,
};
const sub = (t) => h('p', { class: 'calc-sub' }, t);
const REF = [
  ['CPM', 'spend / impressions x 1000', 'What you pay for 1,000 views of your ad. Used to compare the cost of reach.'],
  ['CPC', 'spend / clicks', 'What each click costs you on average.'],
  ['CTR', 'clicks / impressions x 100', 'The share of people who saw the ad and clicked it. Shows how appealing the ad is.'],
  ['Conversion rate', 'conversions / clicks x 100', 'The share of visitors from the ad who bought, signed up or did what you wanted.'],
  ['CPA / CAC', 'spend / conversions', 'What one sale, lead or new customer costs you in ad spend.'],
  ['ROAS', 'revenue / spend', 'Revenue for every 1 spent on ads. 4x means 4 back for each 1 spent.'],
  ['Revenue per click', 'revenue / clicks', 'What an average click is worth. If it is above your CPC, clicks pay for themselves.'],
  ['Average order value', 'revenue / conversions', 'How much an average sale brings in.'],
  ['Profit', 'revenue - spend', 'What is left after paying for the ads (before product and other costs).'],
  ['ROI', '(revenue - spend) / spend x 100', 'Profit as a percent of ad spend. 0% means you broke even on ad spend.'],
];

export async function mount(root) {
  const s = { ...DEF, ...prefs.get('mkt', {}) };
  let cur = defaultCurrency();
  const m = (x, dp = 2) => money(x, cur, dp);
  const save = () => prefs.set('mkt', s);
  const val = (k) => (typeof s[k] === 'number' && Number.isFinite(s[k]) ? s[k] : NaN);
  const curField = (calc) => field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }));
  const inp = (key, label, calc, opts = {}) => {
    const f = num(label, s[key], { min: 0, ...opts, onInput: () => { s[key] = Number.isFinite(f.value) ? f.value : null; save(); calc(); } });
    f.input.dataset.key = key;
    return f;
  };
  const show = (x, metric) => (metric.money ? m(x, x !== 0 && Math.abs(x) < 1 ? 3 : 2) : metric.pct ? `${fmt(x, 2)}%` : metric.times ? `${fmt(x, 2)}x (${fmt(x * 100, 0)}%)` : fmt(x, 2));
  const copyVal = (x, metric) => (metric.pct ? `${fmt(x, 2)}%` : metric.times ? `${fmt(x, 2)}x` : String(Math.round(x * 1000) / 1000));

  function solveView() {
    const out = outBox();
    function calc() {
      const r = solveMetrics(Object.fromEntries(Object.keys(METRIC_INPUTS).map((k) => [k, val(k)])));
      if (r.bad.length) { out.set(note(`${r.bad.map((k) => METRIC_INPUTS[k]).join(', ')} cannot be negative.`, true)); return; }
      const done = r.metrics.filter((x) => x.value != null).length;
      out.set(sub(done ? `${done} of ${r.metrics.length} metrics worked out from your numbers` : 'Fill in at least two numbers to see metrics.'),
        rows(r.metrics.map((x) => {
          const r2 = x.value != null ? row(x.name, show(x.value, x), { copy: copyVal(x.value, x) })
            : row(x.name, h('span', { class: 'mkt-need' }, x.zero ? `${METRIC_INPUTS[x.zero]} is 0` : `Needs ${x.missing.map((k) => METRIC_INPUTS[k]).join(' and ')}`));
          r2.dataset.metric = x.key;
          if ((x.key === 'profit' || x.key === 'roi') && x.value != null) r2.querySelector('.calc-row-val').classList.add(x.value < 0 ? 'biz-neg' : 'biz-pos');
          return r2;
        })),
        note('Leave a box empty if you do not know it. Each metric needs only the inputs named next to it.'));
    }
    const el = grid(card(
      h('div', { class: 'calc-fields two biz-top' }, inp('spend', 'Spend', calc).el, curField(calc)),
      h('div', { class: 'calc-fields two biz-top' }, inp('impressions', 'Impressions', calc, { step: 1 }).el, inp('clicks', 'Clicks', calc, { step: 1 }).el),
      h('div', { class: 'calc-fields two biz-top' }, inp('conversions', 'Conversions', calc, { step: 1, hint: 'Sales, sign-ups or leads.' }).el, inp('revenue', 'Revenue', calc, { hint: 'From those conversions.' }).el)), out.el);
    calc();
    return el;
  }

  function planView() {
    const out = outBox();
    const target = inp('target', '', calc);
    const aov = inp('aov', 'Average order value', calc);
    const cost = inp('cost', '', calc);
    const label = (f, t) => { f.el.querySelector('.field-label').textContent = t; };
    const relabel = () => {
      label(target, s.goal === 'revenue' ? 'Target revenue' : 'Target conversions');
      label(aov, s.goal === 'revenue' ? 'Average order value' : 'Average order value (optional)');
      label(cost, s.costModel === 'cpm' ? 'Expected CPM (cost per 1,000 impressions)' : 'Expected CPC (cost per click)');
    };
    function calc() {
      const r = planBackwards({ goal: s.goal, target: val('target'), aov: val('aov'), ctr: val('ctr'), cvr: val('cvr'), costModel: s.costModel, cost: val('cost') });
      if (r.error) { out.set(['target', 'ctr', 'cvr', 'cost'].some((k) => !Number.isFinite(val(k))) ? sub(r.error) : note(r.error, true)); return; }
      const up = (x) => Math.ceil(x - 1e-9);
      out.set(sub('Budget needed'),
        h('div', { class: 'calc-hero', 'data-out': 'budget' }, m(r.budget)),
        rows(row('Budget', m(r.budget), { copy: String(Math.round(r.budget * 100) / 100) }),
          row('Conversions needed', fmt(up(r.conversions), 0)),
          row('Clicks needed', fmt(up(r.clicks), 0), { copy: String(up(r.clicks)) }),
          row('Impressions needed', fmt(up(r.impressions), 0), { copy: String(up(r.impressions)) }),
          row('Cost per conversion (CPA)', m(r.cpa)),
          s.costModel === 'cpm' ? row('Works out to a CPC of', m(r.cpc, 3)) : row('Works out to a CPM of', m(r.cpm)),
          r.revenue != null ? row('Expected revenue', m(r.revenue)) : null,
          r.roas != null ? row('Expected ROAS', `${fmt(r.roas, 2)}x`) : null,
          r.profit != null ? row('Revenue minus ad spend', h('span', { class: r.profit < 0 ? 'biz-neg' : 'biz-pos' }, m(r.profit))) : null),
        h('div', { class: 'calc-formula' }, `clicks = conversions / ${fmt(val('cvr'), 2)}%, impressions = clicks / ${fmt(val('ctr'), 2)}%`),
        note('These are estimates: real CTR, conversion rate and costs change with the audience, ad and season. Plan some headroom.'));
    }
    const el = grid(card(
      segmented([['conversions', 'Target conversions'], ['revenue', 'Target revenue']], s.goal, (v) => { s.goal = v; save(); relabel(); calc(); }),
      h('div', { class: 'calc-fields two biz-top' }, target.el, curField(calc)), aov.el,
      h('div', { class: 'calc-fields two biz-top' }, inp('ctr', 'Expected CTR (%)', calc, { max: 100 }).el, inp('cvr', 'Conversion rate (%)', calc, { max: 100 }).el),
      segmented([['cpc', 'Pay per click (CPC)'], ['cpm', 'Pay per 1,000 views (CPM)']], s.costModel, (v) => { s.costModel = v; save(); relabel(); calc(); }),
      cost.el), out.el);
    relabel(); calc();
    return el;
  }

  const refView = () => card(heading('Ad metrics in plain English'),
    h('div', { class: 'mkt-ref' }, table(['Metric', 'Formula', 'What it means'], REF)),
    note(`The Metrics tab works out all ${METRICS.length} of these from whatever numbers you enter.`));

  const views = { solve: solveView, plan: planView, ref: refView };
  if (!views[s.tab]) s.tab = 'solve';
  const body = h('div', {});
  const go = (k) => { s.tab = k; save(); body.replaceChildren(views[k]()); };
  root.append(h('div', { class: 'calc mkt' }, segmented([['solve', 'Metrics'], ['plan', 'Plan backwards'], ['ref', 'Reference']], s.tab, go), body));
  go(s.tab);
}
