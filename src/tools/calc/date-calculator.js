import * as D from './_calc-date.js';
import { h, date, num, fmt, card, row, rows, outBox, grid, fields, note, heading, text } from './_calc-ui.js';
import { segmented, checkbox } from '../../ui.js';

const long = (d) => new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(Date.UTC(d.y, d.m - 1, d.d)));
const pl = (n, w) => `${fmt(n, 0)} ${w}${Math.abs(n) === 1 ? '' : 's'}`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Weekend + holiday controls shared by both modes. */
function workOptions(onChange) {
  const off = new Set([0, 6]);
  const hol = text('Holidays to skip (optional)', '', { onInput: onChange, placeholder: '2026-12-25, 2027-01-01', hint: 'Dates as YYYY-MM-DD, separated by commas or spaces.' });
  const el = h('div', { class: 'calc-col' },
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Days off each week'),
      h('div', { class: 'calc-actions' }, DAYS.map((n, i) => checkbox(n, off.has(i), (v) => { if (v) off.add(i); else off.delete(i); onChange(); })))),
    hol.el);
  return { el, get: () => ({ weekend: [...off], holidays: new Set((hol.value.match(/\d{4}-\d{2}-\d{2}/g) || []).filter((x) => D.parseISO(x))) }) };
}

function between() {
  const out = outBox();
  const t = D.today();
  const a = date('Start date', D.toISO(t), { onInput: calc }), b = date('End date', D.toISO(D.addDays(t, 30)), { onInput: calc });
  let incEnd = false;
  const work = workOptions(calc);
  function calc() {
    const A = D.parseISO(a.value), B = D.parseISO(b.value);
    if (!A || !B) { out.set(h('p', { class: 'calc-sub' }, 'Choose both dates.')); return; }
    const df = D.diffYMD(A, B);
    const extra = incEnd ? 1 : 0;
    const total = df.totalDays + extra;
    const w = work.get();
    const wd = Math.abs(D.workingDays(A, B, { ...w, includeStart: incEnd, includeEnd: true }));
    const ymd = incEnd ? D.diffYMD(df.sign > 0 ? A : B, D.addDays(df.sign > 0 ? B : A, 1)) : df;
    out.set(
      h('div', { class: 'calc-sub' }, df.sign < 0 ? 'The end date is before the start date. Counting backwards:' : `From ${long(A)} to ${long(B)}`),
      h('div', { class: 'calc-hero' }, pl(total, 'day')),
      rows(row('Years, months, days', `${pl(ymd.years, 'year')}, ${pl(ymd.months, 'month')}, ${pl(ymd.days, 'day')}`),
        row('Weeks and days', `${pl(Math.floor(total / 7), 'week')}, ${pl(total % 7, 'day')}`),
        row('Working days', fmt(wd, 0), { copy: String(wd) }), row('Days off (weekends and holidays)', fmt(total - wd, 0)),
        row('Hours', fmt(total * 24, 0)), row('Minutes', fmt(total * 1440, 0))));
  }
  const el = grid(card(fields(a, b), checkbox('Count the end date too (inclusive)', false, (v) => { incEnd = v; calc(); }), work.el), out.el);
  calc();
  return el;
}

function addSub() {
  const out = outBox();
  const start = date('Start date', D.toISO(D.today()), { onInput: calc });
  let sign = 1, business = false;
  const y = num('Years', 0, { onInput: calc, step: 1 }), m = num('Months', 0, { onInput: calc, step: 1 }), w = num('Weeks', 0, { onInput: calc, step: 1 }), d = num('Days', 30, { onInput: calc, step: 1 });
  const work = workOptions(calc);
  const workWrap = h('div', { hidden: true }, work.el);
  function calc() {
    const S = D.parseISO(start.value);
    const v = (x) => (Number.isFinite(x.value) ? Math.trunc(x.value) : 0);
    if (!S) { out.set(h('p', { class: 'calc-sub' }, 'Choose a start date.')); return; }
    let r;
    if (business) r = D.addWorkingDays(S, sign * v(d), work.get());
    else r = D.addDuration(S, { years: v(y), months: v(m), weeks: v(w), days: v(d) }, sign);
    if (r.y < 1 || r.y > 9999) { out.set(note('The result is outside the supported range (years 1 to 9999).', true)); return; }
    const wk = D.isoWeek(r);
    out.set(h('div', { class: 'calc-sub' }, 'Result'), h('div', { class: 'calc-hero' }, long(r)),
      rows(row('ISO date', D.toISO(r), { copy: true }), row('Day of the week', D.WEEKDAYS[D.weekday(r)]), row('Week number (ISO)', `Week ${wk.week} of ${wk.year}`),
        row('Day of the year', `${D.dayOfYear(r)} of ${D.isLeap(r.y) ? 366 : 365}`), row('Days from start', pl(D.toDays(r) - D.toDays(S), 'day'))));
  }
  const dur = h('div', { class: 'calc-fields' }, y.el, m.el, w.el, d.el);
  const el = grid(card(start.el,
    segmented([[1, 'Add'], [-1, 'Subtract']], 1, (v) => { sign = v; calc(); }),
    dur,
    checkbox('Count working days only', false, (v) => { business = v; workWrap.hidden = !v; for (const f of [y, m, w]) f.el.hidden = v; calc(); }),
    workWrap), out.el);
  calc();
  return el;
}

function info() {
  const out = outBox();
  const dt = date('Date', D.toISO(D.today()), { onInput: calc });
  function calc() {
    const A = D.parseISO(dt.value);
    if (!A) { out.set(h('p', { class: 'calc-sub' }, 'Choose a date.')); return; }
    const wk = D.isoWeek(A), t = D.today(), diff = D.toDays(A) - D.toDays(t);
    const left = (D.isLeap(A.y) ? 366 : 365) - D.dayOfYear(A);
    out.set(h('div', { class: 'calc-hero' }, long(A)),
      rows(row('Week number (ISO 8601)', `Week ${wk.week} of ${wk.year}`, { copy: String(wk.week) }), row('Day of the year', `${D.dayOfYear(A)} (${pl(left, 'day')} left)`),
        row('Quarter', `Q${Math.ceil(A.m / 3)}`), row('Days in this month', D.daysInMonth(A.y, A.m)), row('Leap year', D.isLeap(A.y) ? 'Yes' : 'No'),
        row('Relative to today', diff === 0 ? 'Today' : diff > 0 ? `In ${pl(diff, 'day')}` : `${pl(-diff, 'day')} ago`),
        row('Unix time (00:00 UTC)', String(D.toDays(A) * 86400), { copy: true })));
  }
  const el = grid(card(dt.el), out.el);
  calc();
  return el;
}

export async function mount(root) {
  const body = h('div', {});
  const views = { between, add: addSub, info };
  const show = (k) => body.replaceChildren(views[k]());
  root.append(h('div', { class: 'calc' },
    segmented([['between', 'Days between dates'], ['add', 'Add or subtract'], ['info', 'Week number & date facts']], 'between', show), body));
  show('between');
}
