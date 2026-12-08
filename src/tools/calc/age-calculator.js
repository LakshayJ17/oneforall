import { parseISO, toISO, today, age, zodiac, WEEKDAYS, isLeap } from './_calc-date.js';
import { h, date, fmt, card, row, rows, outBox, grid, fields, note, heading } from './_calc-ui.js';

const long = (d) => new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(Date.UTC(d.y, d.m - 1, d.d)));
const pl = (n, w) => `${fmt(n, 0)} ${w}${n === 1 ? '' : 's'}`;

export async function mount(root) {
  const out = outBox();
  const more = outBox();
  const birth = date('Date of birth', '', { onInput: calc, max: '9999-12-31' });
  const on = date('Age on this date', toISO(today()), { onInput: calc, max: '9999-12-31' });

  function calc() {
    const b = parseISO(birth.value), o = parseISO(on.value);
    if (!b || !o) { out.set(h('p', { class: 'calc-sub' }, 'Choose a date of birth.')); more.set(); return; }
    const a = age(b, o);
    if (!a) { out.set(note('The date of birth is after the date you are checking.', true)); more.set(); return; }
    const hours = a.totalDays * 24;
    out.set(
      h('div', { class: 'calc-sub' }, 'Age'),
      h('div', { class: 'calc-hero' }, `${pl(a.years, 'year')}, ${pl(a.months, 'month')}, ${pl(a.days, 'day')}`),
      a.isBirthday && a.years > 0 ? note(`Happy birthday! Turning ${a.years} today.`) : null,
      rows(
        row('Next birthday', a.isBirthday ? 'Today' : `${long(a.nextBirthday)}`),
        a.isBirthday ? null : row('Days until then', `${pl(a.daysToNext, 'day')} (turning ${a.turning})`),
        row('Born on a', WEEKDAYS[a.bornWeekday])));
    more.set(heading('The same age in other units'),
      rows(row('Months', `${fmt(a.totalMonths, 0)} months, ${pl(a.days, 'day')}`), row('Weeks', `${fmt(a.totalWeeks, 0)} weeks, ${pl(a.weekRemainder, 'day')}`),
        row('Days', fmt(a.totalDays, 0), { copy: String(a.totalDays) }), row('Hours', fmt(hours, 0)), row('Minutes', fmt(hours * 60, 0)), row('Seconds', fmt(hours * 3600, 0)),
        row('Zodiac sign', zodiac(b)), row('Born in a leap year', isLeap(b.y) ? 'Yes' : 'No')),
      b.m === 2 && b.d === 29 ? note('Born on 29 February: in years without a leap day the birthday is counted on 28 February.') : null);
  }
  root.append(h('div', { class: 'calc' }, grid(card(fields(birth, on)), out.el), more.el));
  calc();
}
