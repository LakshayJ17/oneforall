import { h, button, field, select, download } from '../../ui.js';
import { num, card, heading, empty, table } from '../calc/_calc-ui.js';
import { parseISO, toDays, fromDays, toISO } from '../calc/_calc-date.js';
import { writeIcs, newUid } from '../docs/_files-ics.js';

export async function mount(root) {
  const crops = [];
  const frost = h('input', { class: 'input', type: 'date', min: '0002-01-01', max: '9998-12-31', oninput: render });
  const name = h('input', { class: 'input', required: true, maxlength: 100, placeholder: 'e.g. Basil' });
  const task = select(['Sow indoors', 'Sow outdoors', 'Transplant'], 'Sow indoors');
  const lower = num('From (weeks)', 6, { min: 0, max: 52, step: 1, required: true });
  const upper = num('To (weeks)', 8, { min: 0, max: 52, step: 1, required: true });
  const direction = select(['Before frost', 'After frost'], 'Before frost');
  const message = h('p', { class: 'field-hint', role: 'status' });
  const output = h('div', { class: 'card calc-col' });
  const form = h('form', { class: 'card calc-col', onsubmit: (event) => {
    event.preventDefault();
    if (!name.value.trim() || lower.value > upper.value) {
      message.textContent = 'Enter a crop name and put the smaller number of weeks first.'; return;
    }
    const before = direction.value === 'Before frost';
    crops.push({ uid: newUid(), name: name.value.trim(), task: task.value,
      first: before ? -upper.value : lower.value, last: before ? -lower.value : upper.value });
    name.value = ''; name.focus(); message.textContent = ''; render();
  } }, field('Crop or variety', name), field('Task', task),
  h('div', { class: 'calc-fields three' }, lower.el, upper.el, field('Relative to last frost', direction)),
  button('Add to calendar', null, { type: 'submit' }), message);
  function render() {
    if (!crops.length) { output.replaceChildren(empty('Add a crop using the week range on its seed packet.')); return; }
    const anchor = parseISO(frost.value);
    if (!anchor || !frost.validity.valid) { output.replaceChildren(empty('Choose your local last frost date to see the planting windows for ' + crops.length + ' saved task(s) in this session.')); return; }
    const day = toDays(anchor);
    const schedule = [...crops].sort((a,b) => a.first - b.first || a.name.localeCompare(b.name));
    const dateAt = (week) => fromDays(day + week * 7);
    const rows = schedule.map((crop) => [crop.name, crop.task, toISO(dateAt(crop.first)), toISO(dateAt(crop.last)),
      button('Remove', () => { crops.splice(crops.indexOf(crop), 1); render(); }, { variant: 'ghost', 'aria-label': 'Remove ' + crop.name })]);
    output.replaceChildren(heading('Planting windows'), table(['Crop', 'Task', 'First day', 'Last day', ''], rows),
      button('Download calendar (.ics)', () => {
        const events = schedule.map((crop) => ({ uid: crop.uid, summary: crop.task + ' · ' + crop.name, allDay: true,
          start: dateAt(crop.first), end: fromDays(day + crop.last * 7 + 1) }));
        download(new Blob([writeIcs(events, { name: 'Seed starting calendar' })], { type: 'text/calendar;charset=utf-8' }), 'seed-calendar.ics');
      }, { variant: 'secondary', iconName: 'CalendarDays' }));
  }
  root.append(h('div', { class: 'calc' }, card(field('Local last frost date', frost)), form, output));
  render();
}
