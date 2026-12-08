import { loan } from './_calc-finance.js';
import { h, num, fmt, money, moneyAscii, card, row, rows, outBox, grid, note, heading, table, csvDownload, tablePdf, currencySelect, defaultCurrency, pick, button, field } from './_calc-ui.js';
import { checkbox } from '../../ui.js';

export async function mount(root) {
  let cur = defaultCurrency(), yearly = true, last = null;
  const out = outBox(), sched = outBox();
  const P = num('Loan amount', 250000, { onInput: calc, min: 0 });
  const rate = num('Interest rate (% per year)', 6.5, { onInput: calc, min: 0 });
  const years = num('Years', 30, { onInput: calc, min: 0, step: 1 }), months = num('Months', 0, { onInput: calc, min: 0, step: 1 });
  const freq = pick('Payments', [[12, 'Monthly'], [26, 'Every 2 weeks'], [52, 'Weekly'], [4, 'Quarterly'], [1, 'Yearly']], 12, calc);
  const extra = num('Extra payment every period', '', { onInput: calc, min: 0, placeholder: '0' });
  const lumpAmt = num('One-off prepayment', '', { onInput: calc, min: 0, placeholder: '0' }), lumpAt = num('Paid with payment no.', 12, { onInput: calc, min: 1, step: 1 });
  const start = h('input', { class: 'input', type: 'month', oninput: calc, value: new Date().toISOString().slice(0, 7) });
  const m = (x) => money(x, cur);

  function calc() {
    const ppy = +freq.value;
    const args = { principal: P.value, rate: rate.value, years: years.value || 0, months: months.value || 0, periodsPerYear: ppy, extra: extra.value || 0,
      lumps: lumpAmt.value > 0 ? [{ period: lumpAt.value || 1, amount: lumpAmt.value }] : [] };
    last = null;
    if (!(args.principal > 0) || !(args.rate >= 0) || !(args.years * 12 + args.months > 0)) { out.set(h('p', { class: 'calc-sub' }, 'Enter the loan amount, the interest rate and the term.')); sched.set(); return; }
    if (args.years * ppy > 5200) { out.set(note('That term is too long to calculate.', true)); sched.set(); return; }
    const r = loan(args);
    if (!r || r.error) { out.set(note(r?.error || 'Check the values.', true)); sched.set(); return; }
    const per = { 12: 'month', 26: '2 weeks', 52: 'week', 4: 'quarter', 1: 'year' }[ppy];
    const pInt = r.totalPaid ? (r.totalInterest / r.totalPaid) * 100 : 0;
    // dates for each payment (monthly/quarterly/yearly follow the calendar, weekly ones count days)
    const sm = /^(\d{4})-(\d{2})$/.exec(start.value);
    const when = (k) => {
      if (!sm) return `#${k}`;
      const d = ppy === 26 || ppy === 52 ? new Date(Date.UTC(+sm[1], +sm[2] - 1, 1 + k * (ppy === 26 ? 14 : 7))) : new Date(Date.UTC(+sm[1], +sm[2] - 1 + k * (12 / ppy), 1));
      return new Intl.DateTimeFormat(undefined, ppy === 26 || ppy === 52 ? { dateStyle: 'medium', timeZone: 'UTC' } : { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    };
    out.set(h('div', { class: 'calc-sub' }, `Payment every ${per}`), h('div', { class: 'calc-hero' }, m(r.payment + args.extra)),
      args.extra > 0 ? h('div', { class: 'calc-sub' }, `${m(r.payment)} scheduled + ${m(args.extra)} extra`) : null,
      h('div', { class: 'calc-bar', role: 'img', 'aria-label': `Interest is ${fmt(pInt, 1)}% of everything you pay` }, h('span', { class: 'k1', style: { width: `${100 - pInt}%` } }), h('span', { class: 'k2', style: { width: `${pInt}%` } })),
      h('div', { class: 'calc-legend' }, h('span', {}, h('i', { class: 'k1' }), `Principal ${fmt(100 - pInt, 1)}%`), h('span', {}, h('i', { class: 'k2' }), `Interest ${fmt(pInt, 1)}%`)),
      rows(row('Total interest', m(r.totalInterest)), row('Total of all payments', m(r.totalPaid)), row('Number of payments', fmt(r.periods, 0)), row('Paid off', when(r.periods)),
        r.periodsSaved > 0 || r.interestSaved > 0 ? row('Prepayments save you', `${m(r.interestSaved)} and ${fmt(r.periodsSaved, 0)} payments`) : null),
      h('div', { class: 'calc-formula' }, `payment = P × r ÷ (1 − (1 + r)^−n), r = ${rate.value}% ÷ ${ppy}, n = ${r.n}`));
    const body = r.rows.map((x) => [x.k, when(x.k), x.payment, x.principal, x.interest, x.balance]);
    last = { r, body, args };
    let tHead, tBody;
    if (yearly && ppy > 1) {
      const groups = [];
      for (let i = 0; i < r.rows.length; i += ppy) { const g = r.rows.slice(i, i + ppy); groups.push([`Year ${i / ppy + 1}`, m(g.reduce((s, x) => s + x.payment, 0)), m(g.reduce((s, x) => s + x.principal, 0)), m(g.reduce((s, x) => s + x.interest, 0)), m(g.at(-1).balance)]); }
      tHead = ['Year', 'Paid', 'Principal', 'Interest', 'Balance']; tBody = groups;
    } else { tHead = ['No.', 'Date', 'Payment', 'Principal', 'Interest', 'Balance']; tBody = body.map((b) => [b[0], b[1], m(b[2]), m(b[3]), m(b[4]), m(b[5])]); }
    sched.set(h('div', { class: 'panel-head' }, heading('Amortization schedule'),
      h('div', { class: 'calc-actions' },
        button('CSV', () => csvDownload('loan-schedule.csv', ['No', 'Date', 'Payment', 'Principal', 'Interest', 'Balance'], body.map((b) => [b[0], b[1], ...b.slice(2).map((v) => v.toFixed(2))])), { variant: 'secondary', iconName: 'Download' }),
        button('PDF', pdf, { variant: 'secondary', iconName: 'FileText' }))),
      checkbox('Group by year', yearly, (v) => { yearly = v; calc(); }),
      table(tHead, tBody, { numeric: tHead.map((_, i) => i).filter((i) => i > (tHead.length === 5 ? 0 : 1)), maxHeight: 460 }));
  }
  async function pdf() {
    if (!last) return;
    const { r, body, args } = last;
    const en = (ms) => ms; // dates in the PDF use ASCII month names
    await tablePdf({ title: 'Loan amortization schedule', filename: 'loan-schedule.pdf',
      lines: [`Loan amount: ${moneyAscii(args.principal, cur)}    Rate: ${args.rate}% per year    Payments: ${r.periods}`,
        `Payment: ${moneyAscii(r.payment + args.extra, cur)}    Total interest: ${moneyAscii(r.totalInterest, cur)}    Total paid: ${moneyAscii(r.totalPaid, cur)}`],
      cols: [{ title: 'No.', width: 8 }, { title: 'Date', width: 18 }, { title: 'Payment', width: 18, align: 'right' }, { title: 'Principal', width: 18, align: 'right' }, { title: 'Interest', width: 18, align: 'right' }, { title: 'Balance', width: 20, align: 'right' }],
      body: body.map((b) => [String(b[0]), en(b[1]), ...b.slice(2).map((v) => moneyAscii(v, ''))]) });
  }

  root.append(h('div', { class: 'calc' },
    grid(card(h('div', { class: 'calc-fields two' }, P.el, field('Currency', currencySelect(cur, (v) => { cur = v; calc(); }))), rate.el,
      h('div', { class: 'calc-fields two' }, years.el, months.el), h('div', { class: 'calc-fields two' }, freq.el, field('First payment month', start)),
      heading('Pay it off faster (optional)'), extra.el, h('div', { class: 'calc-fields two' }, lumpAmt.el, lumpAt.el)), out.el),
    sched.el,
    note('Interest is calculated per payment period on the remaining balance and rounded to the cent, as lenders do. Fees, insurance and taxes are not included.')));
  calc();
}
