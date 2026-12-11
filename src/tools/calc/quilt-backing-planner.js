import { h, num, fmt, card, heading, empty, outBox, table, live } from './_calc-ui.js';

function fabricPlan(span, length, fabric, seam) {
  // Each join consumes one seam allowance from both adjoining panels.
  const panels = Math.max(1, Math.ceil((span - 2 * seam) / (fabric - 2 * seam)));
  const inches = panels * length;
  return { panels, length, inches, buyYards: Math.ceil(inches / 4.5) / 8 };
}

export async function mount(root) {
  const measure = (label, value, min) => num(label, value, { min, max: 2000, required: true });
  const width = measure('Quilt width (in)', 60, 0.01);
  const height = measure('Quilt length (in)', 80, 0.01);
  const fabric = measure('Usable fabric width (in)', 42, 0.01);
  const margin = measure('Overhang on each edge (in)', 4, 0);
  const seam = measure('Seam allowance per edge (in)', 0.5, 0);
  const inputs = card(heading('Quilt and backing fabric'),
    h('div', { class: 'calc-fields two' }, width.el, height.el),
    h('div', { class: 'calc-fields' }, fabric.el, margin.el, seam.el));
  const output = outBox();
  function calculate() {
    if (![width, height, fabric, margin, seam].every((f) => f.input.validity.valid) || fabric.value <= 2 * seam.value) {
      output.set(empty('Check the dimensions. Usable fabric width must exceed twice the seam allowance.'));
      return;
    }
    const w = width.value + 2 * margin.value, l = height.value + 2 * margin.value;
    const vertical = fabricPlan(w, l, fabric.value, seam.value);
    const horizontal = fabricPlan(l, w, fabric.value, seam.value);
    const layouts = [['Vertical', vertical], ['Horizontal', horizontal]];
    const best = Math.min(vertical.buyYards, horizontal.buyYards);
    output.set(heading('Backing size: ' + fmt(w) + ' × ' + fmt(l) + ' in'),
      h('div', { class: 'calc-hero' }, fmt(best, 3) + ' yd'),
      empty(vertical.buyYards === horizontal.buyYards ? 'Both layouts need the same purchase length.' :
        (vertical.buyYards < horizontal.buyYards ? 'Vertical' : 'Horizontal') + ' panels need less purchased fabric.'),
      table(['Panel direction', 'Full-width cuts', 'Length per cut', 'Purchase length'], layouts.map(([name, p]) =>
        [name, p.panels, fmt(p.length, 3) + ' in', fmt(p.buyYards, 3) + ' yd'])),
      empty('Purchase lengths round up to the next ⅛ yard. Allow extra for pattern matching or shrinkage if needed.'));
  }
  root.append(h('div', { class: 'calc' }, inputs, output.el));
  live(inputs, calculate);
}
