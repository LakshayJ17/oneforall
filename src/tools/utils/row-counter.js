import { h, field, input, button } from '../../ui.js';
import { card, heading, num, empty } from '../calc/_calc-ui.js';
import { localEntries } from '../../lib/local-entries.js';
import { newUid } from '../docs/_files-ics.js';

const counters = localEntries('ofa-craft-counter:');

export async function mount(root) {
  const project = input({ required: true, maxlength: 80, placeholder: 'e.g. Blue scarf' });
  const name = input({ required: true, maxlength: 80, placeholder: 'e.g. Rows, squares or sleeves' });
  const start = num('Starting count', 0, { min: 0, max: 999999, step: 1, required: true });
  const repeat = num('Pattern repeat (optional)', '', { min: 1, max: 9999, step: 1 });
  const message = h('p', { class: 'field-hint', role: 'status' });
  const list = h('div', { class: 'calc-col' });
  function change(fn) {
    try { fn(); message.textContent = ''; } catch { message.textContent = 'Unable to save the counter in this browser.'; }
  }
  const form = h('form', { class: 'card calc-col', onsubmit: (e) => {
    e.preventDefault();
    if (!project.value.trim() || !name.value.trim()) { message.textContent = 'Enter a project and counter name.'; return; }
    change(() => {
      counters.save({ id: newUid(), project: project.value.trim(), name: name.value.trim(), value: start.value, repeat: repeat.value || 0, created: Date.now() });
      name.value = ''; name.focus();
    });
  } }, h('div', { class: 'calc-fields two' }, field('Project', project), field('Counter name', name)),
  h('div', { class: 'calc-fields two' }, start.el, repeat.el), button('Add counter', null, { type: 'submit' }), message);
  function render() {
    let items;
    try { items = counters.all().sort((a,b) => a.project.localeCompare(b.project) || a.created - b.created); }
    catch { list.replaceChildren(empty('Browser storage is unavailable.')); return; }
    const focusId = list.contains(document.activeElement) ? document.activeElement.dataset.control : '';
    const cards = items.map((item) => {
      const adjust = (delta) => change(() => counters.save({ ...item, value: item.value + delta }));
      return card(heading(item.project + ' · ' + item.name), h('output', { class: 'calc-hero' }, item.value),
        item.repeat ? empty('Next step ' + (item.value % item.repeat + 1) + ' of ' + item.repeat + ' · ' + Math.floor(item.value / item.repeat) + ' repeats complete') : null,
        h('div', { class: 'calc-actions' }, button('Add one', () => adjust(1), { 'data-control': item.id + '+', disabled: item.value >= 999999 }),
          button('Subtract one', () => adjust(-1), { 'data-control': item.id + '-', variant: 'secondary', disabled: item.value === 0 }),
          button('Delete', () => { if (confirm('Delete the ' + item.name + ' counter for ' + item.project + '?')) change(() => counters.remove(item.id)); }, { variant: 'ghost' })));
    });
    list.replaceChildren(...(cards.length ? cards : [empty('Add a counter to start tracking a project. Counts are saved in this browser.')]));
    if (focusId) [...list.querySelectorAll('[data-control]')].find((btn) => btn.dataset.control === focusId)?.focus({ preventScroll: true });
  }
  root.append(h('div', { class: 'calc' }, form, list));
  render();
  return counters.subscribe(render);
}
