import { h, field, button, select, download } from '../../ui.js';
import { reminders, dueTime, byDueTime, completeReminder } from '../../lib/reminders.js';
import { newUid, writeIcs } from '../docs/_files-ics.js';
import { card, heading, empty } from '../calc/_calc-ui.js';

const repeats = { once: 'Once', daily: 'Daily', weekly: 'Weekly' };

function calendarFile(item) {
  const d = new Date(item.scheduled);
  const start = { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), hh: d.getHours(), mm: d.getMinutes() };
  const event = { uid: item.id, summary: item.title, start, alarms: [0], rrule: item.repeat === 'once' ? '' : 'FREQ=' + item.repeat.toUpperCase() };
  download(new Blob([writeIcs([event])], { type: 'text/calendar;charset=utf-8' }), 'reminder.ics');
}

export async function mount(root) {
  const title = h('input', { class: 'input', required: true, maxlength: 180, placeholder: 'What would you like to remember?' });
  const when = h('input', { class: 'input', type: 'datetime-local', required: true });
  const repeat = select(Object.entries(repeats), 'once');
  const status = h('p', { class: 'field-hint', role: 'status' });
  const list = h('div', { class: 'calc-col' });
  function change(fn) {
    try { fn(); }
    catch { status.textContent = 'Unable to save changes in this browser. Check your browser storage settings.'; }
  }
  const form = h('form', { class: 'card calc-col', onsubmit: (event) => {
    event.preventDefault();
    const scheduled = new Date(when.value).getTime();
    if (!title.value.trim()) { title.focus(); status.textContent = 'Enter a reminder name.'; return; }
    if (!(scheduled > Date.now())) { when.focus(); status.textContent = 'Choose a future date and time.'; return; }
    change(() => {
      reminders.save({ id: newUid(), title: title.value.trim(), scheduled, repeat: repeat.value });
      form.reset();
      status.textContent = 'Reminder saved.';
      title.focus();
    });
  } }, field('Reminder', title), h('div', { class: 'calc-fields two' }, field('Local date and time', when), field('Repeat', repeat)),
  button('Add reminder', null, { type: 'submit', iconName: 'BellPlus' }), status);

  function render() {
    let items;
    try { items = reminders.all().sort(byDueTime); }
    catch { list.replaceChildren(empty('Browser storage is unavailable.')); return; }
    if (!items.length) { list.replaceChildren(empty('Your scheduled reminders will appear here.')); return; }
    list.replaceChildren(...items.map((item) => {
      const due = dueTime(item);
      const date = new Date(due).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      const state = due <= Date.now() ? 'Due now' : item.snooze ? 'Snoozed' : 'Scheduled';
      return h('article', { class: 'calc-col reminder-entry' }, heading(item.title),
        h('p', { class: 'field-hint' }, [state, date, repeats[item.repeat]].join(' · ')),
        h('div', { class: 'calc-actions' },
          button('Done', () => change(() => completeReminder(item)), { variant: 'secondary' }),
          due <= Date.now() ? button('Snooze 10 min', () => change(() => reminders.save({ ...item, snooze: Date.now() + 600000 })), { variant: 'secondary' }) : null,
          button('Export schedule (.ics)', () => calendarFile(item), { variant: 'secondary' }),
          button('Delete', () => change(() => reminders.remove(item.id)), { variant: 'ghost' })));
    }));
  }
  root.append(h('div', { class: 'calc' }, form, card(heading('Your reminders'),
    empty('Alerts appear while OneForAll is open. Import the schedule into your calendar for alerts when the site is closed.'), list)));
  const unsubscribe = reminders.subscribe(render);
  window.addEventListener('ofa-reminder-due', render);
  render();
  return () => { unsubscribe(); window.removeEventListener('ofa-reminder-due', render); };
}
