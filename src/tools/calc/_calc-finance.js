// Finance, percentage, tax, tip, health, grade and aspect-ratio formulas. Pure logic, no DOM.

/** Remove float noise: 0.1 + 0.2 → 0.3 (12 significant digits). */
export const clean = (x) => (Number.isFinite(x) ? parseFloat(x.toPrecision(12)) : x);
const round2 = (x) => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
export const roundTo = (x, dp = 2) => { const f = 10 ** dp; return Math.round(clean(x * f)) / f; };

/* ---------------------------- Percentages ---------------------------- */
export const pct = {
  of: (p, x) => clean((p / 100) * x),                      // p% of x
  isWhat: (a, b) => (b === 0 ? NaN : clean((a / b) * 100)), // a is what % of b
  change: (a, b) => (a === 0 ? NaN : clean(((b - a) / Math.abs(a)) * 100)), // % change from a to b
  increase: (x, p) => clean(x * (1 + p / 100)),
  decrease: (x, p) => clean(x * (1 - p / 100)),
  wholeFromPart: (a, p) => (p === 0 ? NaN : clean(a / (p / 100))), // a is p% of what
  beforeChange: (x, p) => (p === -100 ? NaN : clean(x / (1 + p / 100))), // value before a p% change gave x
  difference: (a, b) => (a + b === 0 ? NaN : clean((Math.abs(a - b) / ((Math.abs(a) + Math.abs(b)) / 2)) * 100)), // symmetric % difference
};

/* ------------------------------- Loans ------------------------------- */
/**
 * Amortizing loan. rate = nominal annual % ; periodsPerYear 12 (monthly), 26, 52...
 * extra = extra payment every period; lumps = [{period, amount}] one-off prepayments (period is 1-based).
 * Money is rounded to cents each period, like a real statement; the final payment absorbs the remainder.
 */
export function loan({ principal, rate, years, months = 0, periodsPerYear = 12, extra = 0, lumps = [] }) {
  const n = Math.round(years * periodsPerYear + (months * periodsPerYear) / 12);
  if (!(principal > 0) || !(n > 0) || rate < 0) return null;
  const r = rate / 100 / periodsPerYear;
  const exact = r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
  const payment = round2(exact);
  const lumpAt = new Map();
  for (const l of lumps) if (l.amount > 0 && l.period >= 1) lumpAt.set(Math.floor(l.period), (lumpAt.get(Math.floor(l.period)) || 0) + l.amount);
  const rows = [];
  let bal = principal, totalInterest = 0, totalPaid = 0;
  for (let k = 1; bal > 0.004 && k <= n; k++) {
    const interest = round2(bal * r);
    let pay = payment + extra + (lumpAt.get(k) || 0);
    if (pay <= interest && k < n) return { error: 'The payment does not cover the interest.' };
    // The last scheduled payment (or any payment larger than what is owed) clears the loan exactly.
    if (k >= n || pay > bal + interest) pay = round2(bal + interest);
    const princ = round2(pay - interest);
    bal = round2(bal - princ);
    totalInterest = round2(totalInterest + interest); totalPaid = round2(totalPaid + pay);
    rows.push({ k, payment: pay, principal: princ, interest, balance: Math.max(0, bal) });
  }
  // Baseline (no prepayments) for the "you save" figures
  let base = null;
  if (extra > 0 || lumpAt.size) base = loan({ principal, rate, years, months, periodsPerYear });
  return { payment, exactPayment: exact, n, periods: rows.length, rows, totalInterest, totalPaid,
    interestSaved: base ? round2(base.totalInterest - totalInterest) : 0, periodsSaved: base ? base.periods - rows.length : 0 };
}

/* ---------------------------- Investments ---------------------------- */
/**
 * Growth of a lump sum plus regular contributions.
 * rate: nominal annual %, compounded `compound` times a year. contribFreq: contributions per year (12, 4, 1...).
 * timing 'end' (ordinary annuity) or 'begin'. stepUp: yearly % increase of the contribution. inflation: % for real value.
 * Simulated month by month with the monthly-equivalent rate (1 + r/n)^(n/12) − 1.
 */
export function invest({ initial = 0, contribution = 0, contribFreq = 12, rate = 0, compound = 12, years = 0, timing = 'end', stepUp = 0, inflation = 0 }) {
  const months = Math.round(years * 12);
  if (!(months >= 0) || months > 1200) return null;
  const rm = compound === 0 ? Math.expm1(rate / 100 / 12) : (1 + rate / 100 / compound) ** (compound / 12) - 1; // compound 0 = continuous
  const every = 12 / contribFreq; // months between contributions
  let bal = initial, invested = initial, contrib = contribution;
  const rows = [];
  for (let m = 1; m <= months; m++) {
    const due = Number.isInteger((m - (timing === 'begin' ? 1 : 0)) / every) ;
    if (timing === 'begin' && due) { bal += contrib; invested += contrib; }
    bal *= 1 + rm;
    if (timing === 'end' && due) { bal += contrib; invested += contrib; }
    if (m % 12 === 0 || m === months) {
      const yr = m / 12;
      rows.push({ year: clean(yr), invested: clean(invested), interest: clean(bal - invested), balance: clean(bal), real: clean(bal / (1 + inflation / 100) ** yr) });
      if (m % 12 === 0) contrib *= 1 + stepUp / 100;
    }
  }
  return { rows, balance: clean(bal), invested: clean(invested), interest: clean(bal - invested), real: clean(bal / (1 + inflation / 100) ** (months / 12)),
    effectiveRate: clean(((1 + rm) ** 12 - 1) * 100) };
}
/** Compound annual growth rate in %. */
export const cagr = (start, end, years) => (start > 0 && end >= 0 && years > 0 ? clean(((end / start) ** (1 / years) - 1) * 100) : NaN);
/** Years to double at a rate (exact), plus the rule-of-72 estimate. */
export const doubling = (rate) => (rate > 0 ? { exact: clean(Math.log(2) / Math.log(1 + rate / 100)), rule72: clean(72 / rate) } : null);

/* ------------------------- Tax, discount, margin ------------------------- */
export const tax = {
  /** amount excludes tax → add it */
  add(net, rate) { const t = roundTo((net * rate) / 100); return { net: roundTo(net), tax: t, gross: roundTo(net + t) }; },
  /** amount includes tax → take it out */
  remove(gross, rate) { const net = roundTo(gross / (1 + rate / 100)); return { net, tax: roundTo(gross - net), gross: roundTo(gross) }; },
};
/** Successive discounts (e.g. 20% then extra 10%), optional tax applied after. */
export function discount(price, percents, taxRate = 0) {
  let p = price; const steps = [];
  for (const d of percents.filter((x) => x)) { const off = roundTo((p * d) / 100); p = roundTo(p - off); steps.push({ percent: d, off, price: p }); }
  const saved = roundTo(price - p);
  const t = roundTo((p * taxRate) / 100);
  return { steps, price: p, saved, effective: price ? clean((saved / price) * 100) : 0, tax: t, total: roundTo(p + t) };
}
/** Any two of cost, price, margin %, markup % → the rest. */
export function margin({ cost, price, marginPct, markupPct }) {
  const has = (x) => x != null && !Number.isNaN(x);
  if (has(cost) && has(price)) { /* both given */ }
  else if (has(cost) && has(marginPct)) price = marginPct >= 100 ? NaN : cost / (1 - marginPct / 100);
  else if (has(cost) && has(markupPct)) price = cost * (1 + markupPct / 100);
  else if (has(price) && has(marginPct)) cost = price * (1 - marginPct / 100);
  else if (has(price) && has(markupPct)) cost = markupPct <= -100 ? NaN : price / (1 + markupPct / 100);
  else return null;
  const profit = price - cost;
  return { cost: clean(cost), price: clean(price), profit: clean(profit), marginPct: price ? clean((profit / price) * 100) : NaN, markupPct: cost ? clean((profit / cost) * 100) : NaN };
}

/* ------------------------------ Tip split ------------------------------ */
/**
 * bill (before tip), tipPct, people, optional tax (added to the bill, tip is on the pre-tax amount unless tipOnTax),
 * round: 'none' | 'total' (round the total up to a whole unit) | 'person' (round each share up).
 * shares: optional weights per person for uneven splits.
 */
export function tipSplit({ bill, tipPct = 0, people = 1, taxAmount = 0, tipOnTax = false, round = 'none', shares = null }) {
  people = Math.max(1, Math.floor(people));
  let tip = roundTo(((bill + (tipOnTax ? taxAmount : 0)) * tipPct) / 100);
  let total = roundTo(bill + taxAmount + tip);
  if (round === 'total') { const up = Math.ceil(clean(total)); tip = roundTo(tip + (up - total)); total = up; }
  const w = shares && shares.length === people && shares.some((x) => x > 0) ? shares.map((x) => Math.max(0, x)) : Array(people).fill(1);
  const wsum = w.reduce((a, b) => a + b, 0);
  // Split in cents so the shares add up exactly to the total (largest remainders get the extra cents).
  const cents = Math.round(total * 100);
  let per = w.map((x) => Math.floor((cents * x) / wsum));
  let left = cents - per.reduce((a, b) => a + b, 0);
  const order = w.map((x, i) => [((cents * x) / wsum) % 1, i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; left > 0; i = (i + 1) % people, left--) per[order[i][1]] += 1;
  per = per.map((c) => c / 100);
  if (round === 'person') { per = per.map((x) => Math.ceil(clean(x))); const newTotal = per.reduce((a, b) => a + b, 0); tip = roundTo(tip + (newTotal - total)); total = newTotal; }
  return { tip, total, perPerson: per, tipPerPerson: roundTo(tip / people), effectiveTipPct: bill ? clean((tip / bill) * 100) : 0 };
}

/* -------------------------------- Health -------------------------------- */
export const bmiCategory = (b) => (b < 16 ? 'Severely underweight' : b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy weight' : b < 30 ? 'Overweight' : b < 35 ? 'Obesity class I' : b < 40 ? 'Obesity class II' : 'Obesity class III');
export function health({ sex = 'male', age, heightCm, weightKg, activity = 1.2, neckCm, waistCm, hipCm }) {
  const hm = heightCm / 100;
  const out = {};
  if (heightCm > 0 && weightKg > 0) {
    out.bmi = clean(weightKg / (hm * hm));
    out.category = bmiCategory(out.bmi);
    out.bmiPrime = clean(out.bmi / 25);
    out.ponderal = clean(weightKg / hm ** 3);
  }
  if (heightCm > 0) {
    out.healthyRange = [clean(18.5 * hm * hm), clean(25 * hm * hm)];
    const inchesOver5ft = Math.max(0, heightCm / 2.54 - 60);
    const m = sex === 'male';
    out.ideal = {
      devine: clean((m ? 50 : 45.5) + 2.3 * inchesOver5ft), robinson: clean((m ? 52 : 49) + (m ? 1.9 : 1.7) * inchesOver5ft),
      miller: clean((m ? 56.2 : 53.1) + (m ? 1.41 : 1.36) * inchesOver5ft), hamwi: clean((m ? 48 : 45.5) + (m ? 2.7 : 2.2) * inchesOver5ft),
    };
  }
  if (heightCm > 0 && weightKg > 0 && age > 0) {
    out.bmr = clean(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)); // Mifflin-St Jeor
    out.tdee = clean(out.bmr * activity);
    if (out.bmi) out.bodyFatBmi = clean(1.2 * out.bmi + 0.23 * age - (sex === 'male' ? 16.2 : 5.4)); // Deurenberg
  }
  // US Navy circumference method
  if (heightCm > 0 && neckCm > 0 && waistCm > 0) {
    if (sex === 'male' && waistCm > neckCm) out.bodyFatNavy = clean(495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450);
    if (sex !== 'male' && hipCm > 0 && waistCm + hipCm > neckCm) out.bodyFatNavy = clean(495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450);
  }
  return out;
}

/* -------------------------------- Grades -------------------------------- */
export const GPA_SCALES = {
  us4: { name: 'US 4.0 (A = 4.0)', max: 4, grades: [['A+', 4], ['A', 4], ['A-', 3.7], ['B+', 3.3], ['B', 3], ['B-', 2.7], ['C+', 2.3], ['C', 2], ['C-', 1.7], ['D+', 1.3], ['D', 1], ['D-', 0.7], ['F', 0]] },
  us43: { name: 'US 4.3 (A+ = 4.3)', max: 4.3, grades: [['A+', 4.3], ['A', 4], ['A-', 3.7], ['B+', 3.3], ['B', 3], ['B-', 2.7], ['C+', 2.3], ['C', 2], ['C-', 1.7], ['D+', 1.3], ['D', 1], ['D-', 0.7], ['F', 0]] },
  in10: { name: '10-point (O = 10)', max: 10, grades: [['O', 10], ['A+', 9], ['A', 8], ['B+', 7], ['B', 6], ['C', 5], ['P', 4], ['F', 0]] },
  num: { name: 'Enter grade points directly', max: null, grades: null },
};
/** courses: [{points, credits}] → credit-weighted average. */
export function gpa(courses) {
  const ok = courses.filter((c) => Number.isFinite(c.points) && c.credits > 0);
  const credits = ok.reduce((s, c) => s + c.credits, 0);
  return { gpa: credits ? clean(ok.reduce((s, c) => s + c.points * c.credits, 0) / credits) : NaN, credits, courses: ok.length };
}
/** Combine an existing cumulative GPA with this term. */
export const cumulative = (prevGpa, prevCredits, termGpa, termCredits) => (prevCredits + termCredits > 0 ? clean((prevGpa * prevCredits + termGpa * termCredits) / (prevCredits + termCredits)) : NaN);
/** items: [{score (0-100), weight}] → weighted average over the weights entered, plus the total weight. */
export function weighted(items) {
  const ok = items.filter((i) => Number.isFinite(i.score) && i.weight > 0);
  const w = ok.reduce((s, i) => s + i.weight, 0);
  return { average: w ? clean(ok.reduce((s, i) => s + i.score * i.weight, 0) / w) : NaN, weight: clean(w) };
}
/** Score needed on a final worth finalWeight % to end with target %, given the current grade on the rest. */
export const finalNeeded = (current, target, finalWeight) => (finalWeight > 0 && finalWeight <= 100 ? clean((target - current * (1 - finalWeight / 100)) / (finalWeight / 100)) : NaN);
export const cgpaToPercent = (cgpa, multiplier = 9.5) => clean(cgpa * multiplier);

/* ----------------------------- Aspect ratio ----------------------------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
/** Simplify w:h. Works for decimals by scaling to integers (up to 4 decimals). */
export function ratio(w, h) {
  if (!(w > 0) || !(h > 0)) return null;
  const W = Math.round(w * 1e4), H = Math.round(h * 1e4);
  const g = gcd(W, H);
  return { w: W / g, h: H / g, decimal: clean(w / h), megapixels: clean((w * h) / 1e6), orientation: w === h ? 'Square' : w > h ? 'Landscape' : 'Portrait' };
}
export const scaleHeight = (rw, rh, width) => clean((width * rh) / rw);
export const scaleWidth = (rw, rh, height) => clean((height * rw) / rh);
/** Pixels per inch and physical size for a screen with a given diagonal. */
export function screen(w, h, diagonalIn) {
  if (!(w > 0 && h > 0 && diagonalIn > 0)) return null;
  const dpx = Math.hypot(w, h);
  return { ppi: clean(dpx / diagonalIn), widthIn: clean((w / dpx) * diagonalIn), heightIn: clean((h / dpx) * diagonalIn) };
}
