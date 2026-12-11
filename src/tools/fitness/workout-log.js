import { h, field, select, button } from '../../ui.js';
import { num, card, heading, empty, table, csvDownload } from '../calc/_calc-ui.js';
import { localEntries } from '../../lib/local-entries.js';
import { newUid } from '../docs/_files-ics.js';
import { today, toISO } from '../calc/_calc-date.js';

const log = localEntries('ofa-workout:');

export async function mount(root) {
  const day = h('input', { class: 'input', type: 'date', required: true, value: toISO(today()) });
  const exercise = h('input', { class: 'input', required: true, maxlength: 100, placeholder: 'e.g. Seated row' });
  const sets = num('Sets', 1, { min: 1, max: 999, step: 1, required: true });
  const reps = num('Reps per set', '', { min: 1, max: 9999, step: 1, required: true });
  const weight = num('Weight (optional)', '', { min: 0, step: 'any' });
  const unit = select(['kg', 'lb'], 'kg');
  const status = h('p', { class: 'field-hint', role: 'status' });
  const history = h('div', { class: 'calc-col' });
  const form = h('form', { class: 'card calc-col', onsubmit: (event) => {
    event.preventDefault();
    if (!exercise.value.trim()) { status.textContent = 'Enter an exercise name.'; exercise.focus(); return; }
    try {
      log.save({ id: newUid(), created: Date.now(), day: day.value, exercise: exercise.value.trim(), sets: sets.value,
        reps: reps.value, weight: weight.input.value === '' ? null : weight.value, unit: unit.value });
      status.textContent = exercise.value.trim() + ' saved.';
      exercise.focus();
      exercise.select();
    } catch { status.textContent = 'Unable to save this entry. Check your browser storage settings.'; }
  } }, h('div', { class: 'calc-fields two' }, field('Workout date', day), field('Exercise', exercise)),
  h('div', { class: 'calc-fields two' }, sets.el, reps.el), h('div', { class: 'calc-fields two' }, weight.el, field('Weight unit', unit)),
  button('Save exercise', null, { type: 'submit', iconName: 'Plus' }), status);
  function render() {
    let entries;
    try { entries = log.all().sort((a, b) => b.day.localeCompare(a.day) || b.created - a.created); }
    catch { history.replaceChildren(empty('Browser storage is unavailable.')); return; }
    if (!entries.length) { history.replaceChildren(empty('Your saved exercises will appear here.')); return; }
    const headers = ['Date', 'Exercise', 'Sets', 'Reps per set', 'Weight'];
    const rows = entries.map((e) => [e.day, e.exercise, e.sets, e.reps, e.weight === null ? '—' : e.weight + ' ' + e.unit]);
    history.replaceChildren(table([...headers, ''], rows.map((data, i) => [...data, button('Remove', () => {
      try { log.remove(entries[i].id); } catch { status.textContent = 'Unable to remove the entry.'; }
    }, { variant: 'ghost', 'aria-label': 'Remove ' + entries[i].exercise })])),
    button('Download workout CSV', () => csvDownload('workout-log.csv', [...headers.slice(0, 4), 'Weight', 'Unit'],
      entries.map((e) => [e.day, /^[=+@\-\t\r]/.test(e.exercise) ? "'" + e.exercise : e.exercise, e.sets, e.reps, e.weight ?? '', e.weight === null ? '' : e.unit])),
    { variant: 'secondary', iconName: 'Download' }));
  }
  root.append(h('div', { class: 'calc' }, form, card(heading('Workout history'), empty('Entries are saved in this browser.'), history)));
  const unsubscribe = log.subscribe(render);
  render();
  return unsubscribe;
}
