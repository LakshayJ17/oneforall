import { h, field, num, fmt, heading, card, grid, outBox, row, rows, empty, button, csvDownload, live } from './_calc-ui.js';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const duration = (minutes) => Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';

export async function mount(root) {
  const output = outBox();
  const shifts = days.map((day) => {
    const start = h('input', { type: 'time', class: 'input', 'aria-label': day + ' start' });
    const end = h('input', { type: 'time', class: 'input', 'aria-label': day + ' end' });
    const pause = num('Unpaid break (min)', '', { min: 0, step: 1, placeholder: '0', 'aria-label': day + ' break minutes' });
    return { day, start, end, pause };
  });
  const inputs = card(heading('Weekly shifts'), empty('Leave days off blank. An end time earlier than the start counts as the following day.'),
    shifts.map(({ day, start, end, pause }) => h('div', { class: 'timesheet-day' }, heading(day),
      h('div', { class: 'calc-fields three' }, field('Start', start), field('End', end), pause.el))));
  function calculate() {
    const entries = [];
    let total = 0;
    for (const { day, start, end, pause } of shifts) {
      if (!start.value && !end.value && !pause.input.value && !pause.input.validity.badInput && !start.validity.badInput && !end.validity.badInput) continue;
      if (!start.value || !end.value) { output.set(empty('Enter both times for ' + day + '.')); return; }
      let minutes = (end.valueAsNumber - start.valueAsNumber) / 60000;
      if (minutes < 0) minutes += 24 * 60;
      const breakMinutes = pause.input.value === '' ? 0 : pause.value;
      if (!pause.input.validity.valid || breakMinutes > minutes) {
        output.set(empty('Check the ' + day + ' break. Use whole minutes between 0 and ' + minutes + '.'));
        return;
      }
      total += minutes - breakMinutes;
      entries.push([day, start.value, end.value, breakMinutes, minutes - breakMinutes]);
    }
    if (!entries.length) { output.set(empty('Enter a start and end time to total your hours.')); return; }
    output.set(heading('Weekly total'), h('div', { class: 'calc-hero' }, duration(total)),
      row('Decimal hours', fmt(total / 60, 2)), rows(entries.map(([day, , , , minutes]) => row(day, duration(minutes)))),
      button('Download timesheet CSV', () => csvDownload('timesheet.csv',
        ['Day', 'Start', 'End', 'Unpaid break (min)', 'Worked minutes'], [...entries, ['Total', '', '', '', total]]), { variant: 'secondary', iconName: 'Download' }));
  }
  root.append(h('div', { class: 'calc' }, grid(inputs, output.el)));
  live(inputs, calculate);
}
