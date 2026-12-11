import { h, field, input, button, checkbox } from '../../ui.js';
import { card, heading, num, empty } from '../calc/_calc-ui.js';
import { localEntries } from '../../lib/local-entries.js';
import { newUid } from '../docs/_files-ics.js';
import { copyButton } from './_utils-common.js';

const packing = localEntries('ofa-packing-item:');

export async function mount(root) {
  const name = input({ required: true, placeholder: 'e.g. Phone charger', maxlength: 120 });
  const category = input({ value: 'Essentials', required: true, list: 'packing-groups', maxlength: 80 });
  const suggestions = h('datalist', { id: 'packing-groups' });
  const quantity = num('Quantity', 1, { min: 1, max: 999, step: 1, required: true });
  const view = h('select', { class: 'input', 'aria-label': 'Show category', onchange: render });
  const message = h('p', { class: 'field-hint', role: 'status' });
  const list = h('div', { class: 'calc-col' });
  function change(fn) {
    try { fn(); message.textContent = ''; } catch { message.textContent = 'Unable to save your packing list in this browser.'; }
  }
  const form = h('form', { class: 'card calc-col', onsubmit: (e) => {
    e.preventDefault();
    if (!name.value.trim() || !category.value.trim()) { message.textContent = 'Enter an item and category.'; return; }
    change(() => {
      packing.save({ id: newUid(), name: name.value.trim(), category: category.value.trim(), qty: quantity.value, packed: false, created: Date.now() });
      name.value = ''; quantity.value = 1; name.focus();
    });
  } }, field('Item', name), h('div', { class: 'calc-fields two' }, field('Category or packing cube', category), quantity.el),
  suggestions, button('Add item', null, { type: 'submit' }), message);
  let batching = false;
  function render() {
    if (batching) return;
    let items;
    try { items = packing.all().sort((a,b) => a.created - b.created); } catch { list.replaceChildren(empty('Browser storage is unavailable.')); return; }
    const groups = [...new Set(items.map((it) => it.category))].sort();
    const selected = view.value;
    view.replaceChildren(h('option', { value: '' }, 'All categories'), ...groups.map((g) => h('option', { value: g, selected: g === selected }, g)));
    suggestions.replaceChildren(...[...new Set(['Essentials','Clothing','Toiletries','Electronics',...groups])].map((value) => h('option', { value })));
    if (!items.length) { list.replaceChildren(empty('Add your first item. Your checklist is saved in this browser.')); return; }
    const shown = items.filter((it) => !view.value || it.category === view.value);
    const packed = shown.filter((it) => it.packed).length;
    list.replaceChildren(heading(packed + ' of ' + shown.length + ' items packed'),
      ...groups.filter((g) => !view.value || g === view.value).map((group) => card(heading(group),
        shown.filter((it) => it.category === group).map((it) => h('div', { class: 'calc-row' },
          checkbox(it.name + ' × ' + it.qty, it.packed, (packed) => change(() => packing.save({ ...it, packed }))),
          button('Remove', () => change(() => packing.remove(it.id)), { variant: 'ghost', 'aria-label': 'Remove ' + it.name }))))),
      h('div', { class: 'calc-actions' }, copyButton(() => shown.map((it) => (it.packed ? '[x] ' : '[ ] ') + it.category + ' · ' + it.name + ' × ' + it.qty).join('\n'), { label: 'Copy visible list' }),
        button('Unpack all for next trip', () => {
          if (!confirm('Uncheck every packed item across all categories?')) return;
          change(() => {
            batching = true;
            try { for (const it of items) if (it.packed) packing.save({ ...it, packed: false }); }
            finally { batching = false; render(); }
          });
        }, { variant: 'secondary', disabled: !items.some((it) => it.packed) })));
  }
  root.append(h('div', { class: 'calc' }, form, field('Show category', view), list));
  render();
  return packing.subscribe(render);
}
