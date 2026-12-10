// Business and marketing maths. Pure functions, no DOM, so they can be unit tested in Node.
// Every function returns { error } with a plain-English message instead of NaN or Infinity.

const fin = (x) => typeof x === 'number' && Number.isFinite(x);
const opt = (x) => (fin(x) ? x : 0);

/** Break-even point. fixed costs, price and variable cost per unit, optional target profit. */
export function breakEven({ fixed, price, variable, target } = {}) {
  if (!fin(fixed) || fixed < 0) return { error: 'Enter your fixed costs (0 or more).' };
  if (!fin(price) || price <= 0) return { error: 'Enter a selling price per unit above 0.' };
  if (!fin(variable) || variable < 0) return { error: 'Enter the variable cost per unit (0 or more).' };
  const cm = price - variable;
  if (cm <= 0) return { error: 'The price per unit must be higher than the variable cost per unit. Otherwise every sale loses money and there is no break-even point.' };
  const units = fixed / cm;
  const r = { cm, cmPct: (cm / price) * 100, units, unitsWhole: Math.ceil(units - 1e-9), revenue: units * price };
  if (fin(target) && target !== 0) {
    r.targetUnits = (fixed + target) / cm;
    r.targetUnitsWhole = Math.max(0, Math.ceil(r.targetUnits - 1e-9));
    r.targetRevenue = r.targetUnits * price;
  }
  return r;
}

/** Profit at a sales volume. */
export const profitAt = ({ fixed, price, variable }, units) => {
  const revenue = units * price, costs = fixed + units * variable;
  return { units, revenue, costs, profit: revenue - costs };
};

/** Unit volumes for the break-even table: around the break-even point (and the target, if any). */
export function volumeSteps(beUnits, targetUnits) {
  const base = Math.max(1, Math.ceil(beUnits));
  const set = new Set([0.5, 0.75, 1, 1.25, 1.5, 2].map((f) => Math.round(base * f)));
  if (fin(targetUnits) && targetUnits > 0) set.add(Math.ceil(targetUnits - 1e-9));
  return [...set].filter((u) => u >= 0).sort((a, b) => a - b);
}

/** Return on investment. Give returned (final value) or gain (profit). years is optional. */
export function roi({ invested, returned, gain, years } = {}) {
  if (!fin(invested) || invested <= 0) return { error: 'Enter the amount invested (above 0).' };
  const back = fin(returned) ? returned : fin(gain) ? invested + gain : NaN;
  if (!fin(back)) return { error: 'Enter the amount returned or the gain.' };
  const net = back - invested;
  const r = { returned: back, net, roiPct: (net / invested) * 100, multiple: back / invested };
  if (fin(years) && years > 0) {
    if (back < 0) r.annualNote = 'An annualised rate cannot be worked out when the amount returned is below 0.';
    else r.annualPct = ((back / invested) ** (1 / years) - 1) * 100;
  }
  return r;
}

/** Flat commission. */
export function commissionFlat({ sale, rate, base } = {}) {
  if (!fin(sale) || sale < 0) return { error: 'Enter the sale amount (0 or more).' };
  if (!fin(rate) || rate < 0) return { error: 'Enter the commission rate (0 or more).' };
  const commission = (sale * rate) / 100;
  return { commission, effectivePct: rate, left: sale - commission, pay: opt(base) + commission, parts: [{ from: 0, to: sale, rate, amount: sale, commission }] };
}

/**
 * Tiered (slab) commission, marginal like tax slabs.
 * tiers: [{ upTo, rate }] in order; upTo empty/NaN/Infinity on the last tier means "and above".
 */
export function commissionTiered({ sale, tiers = [], base } = {}) {
  if (!fin(sale) || sale < 0) return { error: 'Enter the sale amount (0 or more).' };
  const list = tiers.filter((t) => fin(t.rate) || fin(t.upTo));
  if (!list.length) return { error: 'Add at least one tier with a rate.' };
  let prev = 0;
  const slabs = [];
  for (let i = 0; i < list.length; i++) {
    const t = list[i], last = i === list.length - 1;
    if (!fin(t.rate) || t.rate < 0) return { error: `Enter a rate (0 or more) for tier ${i + 1}.` };
    const upTo = fin(t.upTo) ? t.upTo : last ? Infinity : NaN;
    if (Number.isNaN(upTo)) return { error: `Enter the "up to" amount for tier ${i + 1}. Only the last tier can be left open.` };
    if (upTo <= prev) return { error: `Tier ${i + 1} must end above ${prev}: each tier's "up to" amount must be higher than the one before.` };
    slabs.push({ from: prev, to: upTo, rate: t.rate });
    prev = upTo;
  }
  const parts = [];
  let commission = 0;
  for (const s of slabs) {
    if (sale <= s.from) break;
    const amount = Math.min(sale, s.to) - s.from, c = (amount * s.rate) / 100;
    commission += c;
    parts.push({ from: s.from, to: Math.min(sale, s.to), rate: s.rate, amount, commission: c });
  }
  const uncovered = sale > prev ? sale - prev : 0;
  return { commission, effectivePct: sale > 0 ? (commission / sale) * 100 : 0, left: sale - commission, pay: opt(base) + commission, parts, uncovered };
}

/**
 * Freelance rate. income: take-home a year after tax; costs: business costs a year; taxPct on profit;
 * hoursWeek billable; weeksOff a year; marginPct extra on top of costs and tax.
 */
export function freelanceRate({ income, costs, taxPct, hoursWeek, weeksOff, marginPct, hoursDay = 8 } = {}) {
  if (!fin(income) || income <= 0) return { error: 'Enter the yearly income you want to take home (above 0).' };
  if (fin(costs) && costs < 0) return { error: 'Business costs cannot be negative.' };
  const t = opt(taxPct);
  if (t < 0 || t >= 100) return { error: 'The tax rate must be from 0 up to (but not including) 100%.' };
  if (!fin(hoursWeek) || hoursWeek <= 0 || hoursWeek > 168) return { error: 'Enter billable hours a week (above 0).' };
  const off = opt(weeksOff);
  if (off < 0 || off >= 52) return { error: 'Weeks off must be from 0 to less than 52.' };
  const mg = opt(marginPct);
  if (mg < 0) return { error: 'The profit margin cannot be negative.' };
  const weeks = 52 - off;
  const hours = hoursWeek * weeks;
  const preTax = income / (1 - t / 100);
  const tax = preTax - income;
  const base = preTax + opt(costs);
  const margin = (base * mg) / 100;
  const revenue = base + margin;
  const hourly = revenue / hours;
  return { weeks, hours, preTax, tax, costs: opt(costs), margin, revenue, hourly, daily: hourly * hoursDay, monthly: revenue / 12, weekly: revenue / weeks };
}

/** Units for the unit price comparison: group and factor to the group's base unit (g, ml, piece). */
export const UNITS = {
  mg: { group: 'mass', f: 0.001, label: 'mg' },
  g: { group: 'mass', f: 1, label: 'g' },
  kg: { group: 'mass', f: 1000, label: 'kg' },
  oz: { group: 'mass', f: 28.349523125, label: 'oz' },
  lb: { group: 'mass', f: 453.59237, label: 'lb' },
  ml: { group: 'volume', f: 1, label: 'ml' },
  cl: { group: 'volume', f: 10, label: 'cl' },
  l: { group: 'volume', f: 1000, label: 'l' },
  'fl oz': { group: 'volume', f: 29.5735295625, label: 'fl oz (US)' },
  pcs: { group: 'count', f: 1, label: 'pieces' },
  dozen: { group: 'count', f: 12, label: 'dozen' },
};
/** Common unit each group is priced in. */
export const PER = { mass: { unit: 'kg', f: 1000 }, volume: { unit: 'l', f: 1000 }, count: { unit: 'piece', f: 1 } };

/**
 * Compare products. items: [{ name, price, qty, unit }].
 * Returns { items: [{ ...item, valid, group, per, error }], groups: { mass: { cheapest, per } ... }, mixed }.
 */
export function unitPrices(items = []) {
  const out = items.map((it, i) => {
    const u = UNITS[it.unit];
    const name = (it.name || '').trim() || `Product ${i + 1}`;
    if (!u) return { ...it, name, valid: false, error: 'Pick a unit' };
    if (!fin(it.price) || it.price < 0) return { ...it, name, valid: false, group: u.group, error: 'Enter a price' };
    if (!fin(it.qty) || it.qty <= 0) return { ...it, name, valid: false, group: u.group, error: 'Enter a quantity' };
    const base = it.qty * u.f;
    return { ...it, name, valid: true, group: u.group, per: (it.price / base) * PER[u.group].f };
  });
  const groups = {};
  out.forEach((it, i) => {
    if (!it.valid) return;
    const g = groups[it.group] || (groups[it.group] = { cheapest: i, count: 0 });
    g.count++;
    if (it.per < out[g.cheapest].per) g.cheapest = i;
  });
  out.forEach((it) => {
    if (!it.valid) return;
    const g = groups[it.group], best = out[g.cheapest].per;
    it.cheapest = it.per === best;
    it.vsBest = best > 0 ? ((it.per - best) / best) * 100 : it.per === 0 ? 0 : null;
  });
  return { items: out, groups, mixed: Object.keys(groups).length > 1 };
}

/** Inflation: future cost of the same thing, and today's value of a future amount. */
export function inflation({ amount, rate, years } = {}) {
  if (!fin(amount) || amount < 0) return { error: 'Enter an amount (0 or more).' };
  if (!fin(rate) || rate <= -100) return { error: 'Enter an inflation rate above -100%.' };
  if (!fin(years) || years < 0 || years > 200) return { error: 'Enter a number of years from 0 to 200.' };
  const k = (1 + rate / 100) ** years;
  return { future: amount * k, today: amount / k, factor: k, powerLossPct: (1 - 1 / k) * 100 };
}

/** Rule of 72 and the exact figures. */
export function rule72({ rate, years } = {}) {
  const r = {};
  if (fin(rate) && rate > 0) { r.years72 = 72 / rate; r.yearsExact = Math.log(2) / Math.log(1 + rate / 100); }
  if (fin(years) && years > 0) { r.rate72 = 72 / years; r.rateExact = (2 ** (1 / years) - 1) * 100; }
  return r;
}

/* ---------- Marketing ---------- */

export const METRIC_INPUTS = { spend: 'Spend', impressions: 'Impressions', clicks: 'Clicks', conversions: 'Conversions', revenue: 'Revenue' };

/** Every metric: key, name, inputs needed, compute(v) -> number. */
export const METRICS = [
  { key: 'cpm', name: 'CPM (cost per 1,000 impressions)', needs: ['spend', 'impressions'], f: (v) => (v.spend / v.impressions) * 1000, money: true },
  { key: 'cpc', name: 'CPC (cost per click)', needs: ['spend', 'clicks'], f: (v) => v.spend / v.clicks, money: true },
  { key: 'ctr', name: 'CTR (click-through rate)', needs: ['clicks', 'impressions'], f: (v) => (v.clicks / v.impressions) * 100, pct: true },
  { key: 'cvr', name: 'Conversion rate', needs: ['conversions', 'clicks'], f: (v) => (v.conversions / v.clicks) * 100, pct: true },
  { key: 'cpa', name: 'CPA / CAC (cost per conversion)', needs: ['spend', 'conversions'], f: (v) => v.spend / v.conversions, money: true },
  { key: 'roas', name: 'ROAS (return on ad spend)', needs: ['revenue', 'spend'], f: (v) => v.revenue / v.spend, times: true },
  { key: 'rpc', name: 'Revenue per click', needs: ['revenue', 'clicks'], f: (v) => v.revenue / v.clicks, money: true },
  { key: 'aov', name: 'Average order value', needs: ['revenue', 'conversions'], f: (v) => v.revenue / v.conversions, money: true },
  { key: 'profit', name: 'Profit (revenue - spend)', needs: ['revenue', 'spend'], f: (v) => v.revenue - v.spend, money: true, allowZeroDiv: true },
  { key: 'roi', name: 'ROI', needs: ['revenue', 'spend'], f: (v) => ((v.revenue - v.spend) / v.spend) * 100, pct: true },
];

/** Solve every metric from whatever inputs are given. Missing or invalid inputs are NaN. */
export function solveMetrics(v = {}) {
  const val = {};
  for (const k of Object.keys(METRIC_INPUTS)) val[k] = fin(v[k]) && v[k] >= 0 ? v[k] : NaN;
  const bad = Object.keys(METRIC_INPUTS).filter((k) => fin(v[k]) && v[k] < 0);
  return {
    bad,
    metrics: METRICS.map((m) => {
      const missing = m.needs.filter((k) => !fin(val[k]));
      if (missing.length) return { ...m, value: null, missing };
      const x = m.f(val);
      if (!fin(x)) return { ...m, value: null, missing: [], zero: m.needs.find((k) => val[k] === 0) };
      return { ...m, value: x, missing: [] };
    }),
  };
}

/**
 * Plan backwards. goal: 'conversions' | 'revenue'; target; aov (needed for revenue goals); ctr and cvr in %;
 * costModel 'cpc' | 'cpm' with cost.
 */
export function planBackwards({ goal = 'conversions', target, aov, ctr, cvr, costModel = 'cpc', cost } = {}) {
  if (!fin(target) || target <= 0) return { error: goal === 'revenue' ? 'Enter the revenue you want (above 0).' : 'Enter the number of conversions you want (above 0).' };
  const hasAov = fin(aov) && aov > 0;
  if (goal === 'revenue' && !hasAov) return { error: 'Enter the average order value to turn a revenue target into conversions.' };
  if (!fin(cvr) || cvr <= 0 || cvr > 100) return { error: 'Enter the expected conversion rate (above 0 and up to 100%).' };
  if (!fin(ctr) || ctr <= 0 || ctr > 100) return { error: 'Enter the expected click-through rate (above 0 and up to 100%).' };
  if (!fin(cost) || cost < 0) return { error: costModel === 'cpm' ? 'Enter the expected CPM (0 or more).' : 'Enter the expected CPC (0 or more).' };
  const conversions = goal === 'revenue' ? target / aov : target;
  const clicks = conversions / (cvr / 100);
  const impressions = clicks / (ctr / 100);
  const budget = costModel === 'cpm' ? (impressions / 1000) * cost : clicks * cost;
  const r = { conversions, clicks, impressions, budget, cpa: budget / conversions, cpc: budget / clicks, cpm: (budget / impressions) * 1000 };
  if (hasAov) {
    r.revenue = conversions * aov;
    r.roas = budget > 0 ? r.revenue / budget : null;
    r.profit = r.revenue - budget;
  }
  return r;
}
