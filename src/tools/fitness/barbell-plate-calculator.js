import { h, field, select } from '../../ui.js';
import { card, num, heading, outBox, row, rows, empty, grid, fmt } from '../calc/_calc-ui.js';

const presets = {
  kg: { bar: 20, total: 60, plates: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25] },
  lb: { bar: 45, total: 135, plates: [45, 35, 25, 10, 5, 2.5, 1.25] },
};

// One step represents one matching pair of quarter-unit plates. Keep the fewest pairs for each load.
function loadPlates(capacity, inventory) {
  const cost = new Float64Array(capacity + 1).fill(Infinity);
  cost[0] = 0;
  const history = [];
  for (const { weight, pairs } of inventory) {
    const step = weight * 4;
    for (let n = 0; n < Math.min(pairs, Math.floor(capacity / step)); n++) {
      const chosen = new Uint8Array(capacity + 1);
      for (let j = capacity; j >= step; j--) {
        if (cost[j - step] + 1 < cost[j]) { cost[j] = cost[j - step] + 1; chosen[j] = 1; }
      }
      history.push({ weight, step, chosen });
    }
  }
  let target = capacity;
  while (!Number.isFinite(cost[target])) target--;
  const counts = new Map();
  for (const { weight, step, chosen } of history.reverse()) {
    if (chosen[target]) { counts.set(weight, (counts.get(weight) || 0) + 1); target -= step; }
  }
  return counts;
}

export async function mount(root) {
  const output = outBox();
  const inventory = h('div', { class: 'calc-fields' });
  const bar = num('Empty bar weight', 20, { min: 0.01, max: 2000, step: 0.01, required: true });
  const total = num('Target total weight', 60, { min: 0.01, max: 2000, step: 0.01, required: true });
  const unit = select([['kg', 'Kilograms'], ['lb', 'Pounds']], 'kg', changeUnit);
  let sizes = [];
  function changeUnit() {
    const preset = presets[unit.value];
    bar.value = preset.bar; total.value = preset.total;
    sizes = preset.plates.map((weight) => ({ weight, qty: num(weight + ' ' + unit.value + ' pairs', weight >= 20 ? 2 : 1, { min: 0, max: 20, step: 1, required: true }) }));
    inventory.replaceChildren(...sizes.map((p) => p.qty.el));
    calculate();
  }
  function calculate() {
    if (![bar, total, ...sizes.map((s) => s.qty)].every((f) => f.input.validity.valid)) {
      output.set(empty('Enter valid weights and 0–20 whole pairs per plate size.')); return;
    }
    const barCents = Math.round(bar.value * 100);
    const diff = Math.round(total.value * 100) - barCents;
    if (diff < 0) { output.set(empty('The target is lighter than the empty bar.')); return; }
    const counts = loadPlates(Math.floor(diff / 50), sizes.map(({ weight, qty }) => ({ weight, pairs: qty.value })));
    const side = [...counts].reduce((sum, [w, n]) => sum + w * n, 0);
    const result = (barCents + side * 200) / 100;
    output.set(heading(result === total.value ? 'Exact load' : 'Closest load below target'), h('div', { class: 'calc-hero' }, fmt(result) + ' ' + unit.value),
      heading('On each side'), counts.size ? rows(sizes.filter((s) => counts.has(s.weight)).map(({ weight }) => row(weight + ' ' + unit.value, counts.get(weight) + ' × plate'))) : empty('Empty bar'),
      row('Weight per side', fmt(side) + ' ' + unit.value));
  }
  const inputs = card(field('Plate set', unit), h('div', { class: 'calc-fields two' }, bar.el, total.el),
    heading('Available pairs'), empty('One pair is two plates of the same weight. Enter zero for sizes you do not have.'), inventory);
  inputs.addEventListener('input', (e) => { if (e.target !== unit) calculate(); });
  root.append(h('div', { class: 'calc' }, grid(inputs, output.el)));
  changeUnit();
}
