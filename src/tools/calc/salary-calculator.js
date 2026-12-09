// CTC to in-hand salary calculator for India: salary breakup, PF, professional tax and income tax
// under the new and old regimes (FY 2026-27). All maths lives in _salary-tax.mjs.
import { salaryBreakup, FY } from './_salary-tax.mjs';
import { h, num, pick, card, outBox, grid, note, heading, table, csvDownload, prefs, copyIcon, copyText, button } from './_calc-ui.js';
import { checkbox } from '../../ui.js';

const inr = (x) => (Number.isFinite(x) ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Math.round(x)) : '-');
const plain = (x) => String(Math.round(x));

const DEFAULTS = { ctc: 1200000, variable: 0, basicPct: 50, hraPct: 50, pf: 'full', gratuity: false, profTax: 2400, otherDed: 0, age: 'below60', rent: 0, metro: true, sec80c: 0, sec80d: 0, nps: 0, homeLoan: 0, otherOld: 0 };

export async function mount(root) {
  const s = { ...DEFAULTS, ...prefs.get('salary', {}) };
  const save = () => prefs.set('salary', s);
  const out = outBox('card calc-col sal-out');

  const numIn = (key, label, opts = {}) => {
    const f = num(label, s[key] || (opts.zero ? '' : s[key]), { min: 0, step: 'any', placeholder: '0', ...opts, onInput: () => { s[key] = Number.isFinite(f.value) ? f.value : 0; calc(); } });
    f.input.dataset.key = key;
    return f;
  };
  const ctc = numIn('ctc', 'Annual CTC (₹)', { hint: 'Cost to company for one year, as written in the offer letter.' });
  const variable = numIn('variable', 'Variable pay / bonus in the CTC (₹ a year)', { zero: true, hint: 'Paid once or in parts; shown separately from the monthly salary.' });
  const basicPct = numIn('basicPct', 'Basic pay (% of fixed CTC)', { max: 100, hint: 'Usually 40% to 50%. Fixed CTC is the CTC minus variable pay.' });
  const hraPct = numIn('hraPct', 'HRA (% of basic)', { max: 100, hint: 'Often 50% in metro cities and 40% elsewhere.' });
  const pf = pick('Provident fund (PF)', [['full', '12% of full basic pay'], ['capped', '12% of basic, capped at ₹15,000 a month'], ['none', 'No PF']], s.pf, (v) => { s.pf = v; calc(); },
    'Your share and the employer share are equal. The employer share is part of the CTC.');
  const gratuity = checkbox('Gratuity is included in the CTC (4.81% of basic)', s.gratuity, (v) => { s.gratuity = v; calc(); });
  const profTax = numIn('profTax', 'Professional tax (₹ a year)', { zero: true, hint: 'Set by your state: up to ₹2,500 a year, and zero in states such as Delhi.' });
  const otherDed = numIn('otherDed', 'Other deductions (₹ a year)', { zero: true, hint: 'For example a group insurance premium or meal card, if taken from salary.' });
  const age = pick('Your age', [['below60', 'Below 60'], ['60to79', '60 to 79'], ['80plus', '80 or more']], s.age, (v) => { s.age = v; calc(); }, 'Changes the old regime slabs only.');

  const rent = numIn('rent', 'Rent paid (₹ a year)', { zero: true });
  const metro = checkbox('I live in Delhi, Mumbai, Kolkata or Chennai (metro HRA rule)', s.metro, (v) => { s.metro = v; calc(); });
  const c80 = numIn('sec80c', 'Section 80C investments (₹ a year)', { zero: true, hint: 'PPF, ELSS, life insurance, tuition fees... Your PF is added automatically; the total is capped at ₹1.5 lakh.' });
  const d80 = numIn('sec80d', 'Section 80D health insurance (₹ a year)', { zero: true });
  const nps = numIn('nps', 'Your own NPS, 80CCD(1B) (₹ a year)', { zero: true, hint: 'Up to ₹50,000.' });
  const home = numIn('homeLoan', 'Home loan interest, self-occupied (₹ a year)', { zero: true, hint: 'Up to ₹2 lakh.' });
  const otherOld = numIn('otherOld', 'Other old regime deductions (₹ a year)', { zero: true, hint: 'For example 80E education loan interest or 80G donations.' });

  const oldBox = h('details', { class: 'sal-details' }, h('summary', {}, 'Old regime deductions (optional)'),
    h('div', { class: 'calc-col sal-inner' }, rent.el, metro, c80.el, d80.el, nps.el, home.el, otherOld.el));

  function summaryText(r) {
    const b = r[r.better];
    return [`Salary breakup for an annual CTC of ${inr(r.ctc)} (FY ${FY})`,
      `In-hand a month (${b.regime} regime): ${inr(b.inHandMonthly)}`,
      `Gross salary a year: ${inr(r.gross)}`,
      `Income tax a year: new regime ${inr(r.new.tax.total)}, old regime ${inr(r.old.tax.total)}`,
      r.variable ? `Bonus after tax: ${inr(b.bonusNet)}` : '',
      `Take-home a year: ${inr(b.takeHomeYear)}`].filter(Boolean).join('\n');
  }

  function calc() {
    save();
    if (!(s.ctc > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter your annual CTC to see the in-hand salary.')); return; }
    const r = salaryBreakup(s);
    const best = r[r.better], other = r[r.better === 'new' ? 'old' : 'new'];
    const label = (k) => (k === 'new' ? 'New regime' : 'Old regime');
    const cmp = (f) => [f(r.new), f(r.old)];
    const m12 = (x) => [inr(x / 12), inr(x)];
    const tdsNote = r.variable ? ' (tax on the bonus is taken when it is paid)' : '';
    out.set(
      h('div', { class: 'calc-sub' }, `In-hand salary a month, ${label(r.better).toLowerCase()}`),
      h('div', { class: 'calc-hero', 'data-out': 'inhand' }, inr(best.inHandMonthly), copyIcon(() => plain(best.inHandMonthly))),
      r.saving > 0
        ? note(`The ${label(r.better).toLowerCase()} saves you ${inr(r.saving)} a year in tax (${inr(r.saving / 12)} a month) compared with the ${label(other.regime).toLowerCase()}.`)
        : note('Both regimes give the same tax for these figures.'),
      ...r.warnings.map((w) => note(w, true)),
      heading('New regime vs old regime'),
      table(['', 'New regime', 'Old regime'], [
        ['Taxable income', ...cmp((x) => inr(x.tax.taxable))],
        ['Deductions used', ...cmp((x) => inr(x.deductions.total))],
        ['Income tax a year', ...cmp((x) => inr(x.tax.total))],
        [`Tax a month${tdsNote}`, ...cmp((x) => inr(x.monthlyTds))],
        ['In-hand a month', ...cmp((x) => inr(x.inHandMonthly))],
        ...(r.variable ? [['Bonus after tax', ...cmp((x) => inr(x.bonusNet))]] : []),
        ['Take-home a year', ...cmp((x) => inr(x.takeHomeYear))],
      ], { numeric: [1, 2] }),
      heading('Salary breakup'),
      table(['Component', 'Monthly', 'Yearly'], [
        ['Basic pay', ...m12(r.basic)],
        ['House rent allowance (HRA)', ...m12(r.hra)],
        ['Special allowance', ...m12(r.special)],
        ['Gross salary', ...m12(r.gross)],
        ...(r.pf ? [['Employer PF (part of CTC)', ...m12(r.pf)]] : []),
        ...(r.gratuity ? [['Gratuity (part of CTC)', ...m12(r.gratuity)]] : []),
        ...(r.variable ? [['Variable pay / bonus', '-', inr(r.variable)]] : []),
        ['Cost to company (CTC)', ...m12(r.ctc)],
      ], { numeric: [1, 2] }),
      heading('Deductions from salary'),
      table(['Deduction', 'Monthly', 'Yearly'], [
        ...(r.pf ? [['Your PF contribution', ...m12(r.pf)]] : []),
        ...(r.profTax ? [['Professional tax', ...m12(r.profTax)]] : []),
        ...(r.otherDed ? [['Other deductions', ...m12(r.otherDed)]] : []),
        [`Income tax (TDS), ${label(r.better).toLowerCase()}`, inr(best.monthlyTds), inr(best.monthlyTds * 12)],
        ['In-hand salary', inr(best.inHandMonthly), inr(best.inHandMonthly * 12)],
      ], { numeric: [1, 2] }),
      h('div', { class: 'calc-actions' },
        button('Copy summary', async (e) => { const b = e.currentTarget; const ok = await copyText(summaryText(r)); b.lastChild.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => { b.lastChild.textContent = 'Copy summary'; }, 1500); }, { variant: 'secondary btn-sm', iconName: 'Copy' }),
        button('Download CSV', () => csvDownload('salary-breakup.csv', ['Item', 'Monthly', 'Yearly'], [
          ['Basic pay', r.basic / 12, r.basic], ['HRA', r.hra / 12, r.hra], ['Special allowance', r.special / 12, r.special], ['Gross salary', r.gross / 12, r.gross],
          ['Employer PF', r.pf / 12, r.pf], ['Gratuity', r.gratuity / 12, r.gratuity], ['Variable pay', '', r.variable], ['CTC', r.ctc / 12, r.ctc],
          ['Employee PF', r.pf / 12, r.pf], ['Professional tax', r.profTax / 12, r.profTax], ['Other deductions', r.otherDed / 12, r.otherDed],
          ['Income tax new regime', r.new.monthlyTds, r.new.tax.total], ['Income tax old regime', r.old.monthlyTds, r.old.tax.total],
          ['In-hand new regime', r.new.inHandMonthly, r.new.inHandMonthly * 12], ['In-hand old regime', r.old.inHandMonthly, r.old.inHandMonthly * 12],
        ].map(([a, b, c]) => [a, b === '' ? '' : Math.round(b), Math.round(c)])), { variant: 'secondary btn-sm', iconName: 'Download' })),
      note(`Tax rules for FY ${FY}: new regime slabs of ₹4 lakh with a ₹75,000 standard deduction and no tax up to ₹12 lakh of taxable income; old regime with a ₹50,000 standard deduction. Includes 4% cess, surcharge with marginal relief, and the Section 87A rebate. Your employer's payroll may differ in rounding, allowances and reimbursements, so treat this as an estimate.`),
    );
  }

  const chip = (label, v) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => { s.ctc = v; ctc.value = v; calc(); } }, label);
  root.append(h('div', { class: 'calc' }, grid(
    card(ctc.el, h('div', { class: 'calc-actions' }, chip('6 L', 600000), chip('10 L', 1000000), chip('12 L', 1200000), chip('15 L', 1500000), chip('20 L', 2000000), chip('30 L', 3000000), chip('50 L', 5000000)),
      variable.el, h('div', { class: 'calc-fields two' }, basicPct.el, hraPct.el), pf.el, gratuity, h('div', { class: 'calc-fields two' }, profTax.el, otherDed.el), age.el, oldBox,
      h('div', { class: 'calc-actions' }, button('Reset to defaults', () => { root.replaceChildren(); prefs.set('salary', {}); mount(root); }, { variant: 'ghost btn-sm', iconName: 'RotateCcw' }))),
    out.el, true)));
  calc();
}
