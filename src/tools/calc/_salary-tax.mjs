// India salary and income tax maths (FY 2026-27, AY 2027-28). Pure functions, no DOM.
// New regime (Sec 115BAC, unchanged by Budget 2026): slabs of 4 lakh, standard deduction 75,000,
// Sec 87A rebate up to 60,000 when taxable income is at most 12 lakh (with marginal relief).
// Old regime: slabs by age, standard deduction 50,000, rebate up to 12,500 when taxable income is at most 5 lakh.

export const FY = '2026-27';
const L = 100000;

export const NEW_SLABS = [[4 * L, 0], [8 * L, 0.05], [12 * L, 0.10], [16 * L, 0.15], [20 * L, 0.20], [24 * L, 0.25], [Infinity, 0.30]];
export const oldSlabs = (age = 'below60') => {
  const nil = age === '80plus' ? 5 * L : age === '60to79' ? 3 * L : 2.5 * L;
  return [[nil, 0], ...(nil < 5 * L ? [[5 * L, 0.05]] : []), [10 * L, 0.20], [Infinity, 0.30]];
};

/** Tax on income by slabs [[upTo, rate], ...]. */
export function slabTax(income, slabs) {
  let tax = 0, prev = 0;
  for (const [upTo, rate] of slabs) {
    if (income <= prev) break;
    tax += (Math.min(income, upTo) - prev) * rate;
    prev = upTo;
  }
  return tax;
}

const SURCHARGE_NEW = [[50 * L, 0.10], [100 * L, 0.15], [200 * L, 0.25]];
const SURCHARGE_OLD = [[50 * L, 0.10], [100 * L, 0.15], [200 * L, 0.25], [500 * L, 0.37]];

/** Surcharge with marginal relief: tax + surcharge never rises by more than the income above a threshold. */
function surcharge(income, baseTax, table, taxAt) {
  let idx = -1;
  table.forEach(([from], i) => { if (income > from) idx = i; });
  if (idx < 0) return 0;
  const [from, rate] = table[idx];
  const prevRate = idx > 0 ? table[idx - 1][1] : 0;
  const full = baseTax * (1 + rate);
  const cap = taxAt(from) * (1 + prevRate) + (income - from);
  return Math.max(0, Math.min(full, cap) - baseTax);
}

/**
 * Tax for one regime on taxable income (after deductions).
 * Returns { taxable, slab, rebate, afterRebate, surcharge, cess, total } with total rounded to the nearest 10 (Sec 288B).
 */
export function incomeTax(taxable, regime = 'new', age = 'below60') {
  const t = Math.max(0, Math.round(taxable));
  const slabs = regime === 'new' ? NEW_SLABS : oldSlabs(age);
  const slab = slabTax(t, slabs);
  let rebate = 0;
  if (regime === 'new') {
    if (t <= 12 * L) rebate = Math.min(slab, 60000);
    else rebate = Math.max(0, slab - (t - 12 * L)); // marginal relief just above 12 lakh
  } else if (t <= 5 * L) rebate = Math.min(slab, 12500);
  const afterRebate = slab - rebate;
  const sc = surcharge(t, afterRebate, regime === 'new' ? SURCHARGE_NEW : SURCHARGE_OLD, (x) => slabTax(x, slabs));
  const cess = (afterRebate + sc) * 0.04;
  const total = Math.round((afterRebate + sc + cess) / 10) * 10;
  return { taxable: t, slab, rebate, afterRebate, surcharge: sc, cess, total };
}

/** HRA exemption (old regime): least of HRA received, rent minus 10% of basic, 50% (metro) or 40% of basic. Annual figures. */
export function hraExemption({ hra, basic, rent, metro }) {
  if (!(rent > 0) || !(hra > 0)) return 0;
  return Math.max(0, Math.min(hra, rent - 0.1 * basic, (metro ? 0.5 : 0.4) * basic));
}

const n = (x) => (Number.isFinite(+x) && +x > 0 ? +x : 0);

/**
 * Break an annual CTC into salary parts, deductions and take-home under both regimes.
 * inp: { ctc, variable, basicPct, hraPct, pf: 'full'|'capped'|'none', gratuity: bool, profTax, otherDed (annual),
 *        age, rent (annual), metro, sec80c, sec80d, nps, homeLoan, otherOld }
 */
export function salaryBreakup(inp) {
  const ctc = n(inp.ctc), variable = Math.min(n(inp.variable), ctc);
  const fixed = ctc - variable;
  const basic = fixed * Math.min(n(inp.basicPct), 100) / 100;
  const pfMonthlyBasic = inp.pf === 'capped' ? Math.min(basic / 12, 15000) : basic / 12;
  const pf = inp.pf === 'none' ? 0 : Math.round(pfMonthlyBasic * 0.12) * 12; // employer share = employee share
  const gratuity = inp.gratuity ? Math.round(basic * 0.0481) : 0;
  const gross = Math.max(0, fixed - pf - gratuity);
  const hra = Math.min(basic * Math.min(n(inp.hraPct), 100) / 100, Math.max(0, gross - basic));
  const special = Math.max(0, gross - Math.min(basic, gross) - hra);
  const profTax = n(inp.profTax), otherDed = n(inp.otherDed);
  const warnings = [];
  if (basic > gross) warnings.push('Basic pay plus PF and gratuity is more than the fixed CTC. Lower the basic %.');

  const regime = (r) => {
    const make = (withBonus) => {
      const income = gross + (withBonus ? variable : 0);
      let ded;
      if (r === 'new') ded = { standard: Math.min(75000, income), total: 0 };
      else {
        const hraEx = hraExemption({ hra, basic, rent: n(inp.rent), metro: !!inp.metro });
        const c80 = Math.min(150000, pf + n(inp.sec80c));
        ded = { standard: Math.min(50000, income), profTax, hra: hraEx, sec80c: c80, sec80d: n(inp.sec80d), nps: Math.min(50000, n(inp.nps)), homeLoan: Math.min(200000, n(inp.homeLoan)), other: n(inp.otherOld), total: 0 };
      }
      ded.total = Object.entries(ded).reduce((s, [k, v]) => (k === 'total' ? s : s + v), 0);
      return { income, ded, tax: incomeTax(income - ded.total, r, inp.age) };
    };
    const full = make(true), fixedOnly = make(false);
    const monthlyTds = fixedOnly.tax.total / 12;
    const bonusTax = full.tax.total - fixedOnly.tax.total;
    const inHandMonthly = (gross - pf - profTax - otherDed - fixedOnly.tax.total) / 12;
    return {
      regime: r, income: full.income, deductions: full.ded, tax: full.tax,
      monthlyTds, bonusTax, bonusNet: variable - bonusTax,
      inHandMonthly, takeHomeYear: gross + variable - pf - profTax - otherDed - full.tax.total,
    };
  };
  const nw = regime('new'), old = regime('old');
  return {
    ctc, variable, fixed, basic, hra, special, gross, pf, gratuity, profTax, otherDed, warnings,
    new: nw, old, better: nw.tax.total <= old.tax.total ? 'new' : 'old', saving: Math.abs(nw.tax.total - old.tax.total),
  };
}

/** Hike maths. */
export const applyHike = (current, pct) => current * (1 + pct / 100);
export const hikePct = (current, next) => (current > 0 ? (next / current - 1) * 100 : NaN);
/** Real (inflation-adjusted) change in %. */
export const realHike = (pct, inflation) => ((1 + pct / 100) / (1 + inflation / 100) - 1) * 100;
/** Salary for each of `years` years starting at `start`, growing by pct a year. */
export const projection = (start, pct, years) => Array.from({ length: years + 1 }, (_, i) => start * (1 + pct / 100) ** i);
