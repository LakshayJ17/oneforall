import { h, field, button } from '../../ui.js';
import { num, card, heading, empty } from '../calc/_calc-ui.js';
import { shuffle } from '../calc/_calc-random.js';
import { lines, sheetGrid, printSheets } from './_activity-sheets.js';

export async function mount(root) {
  const names = h('textarea', { class: 'textarea prose', rows: 5, placeholder: 'One name per line' });
  const columns = num('Seats per row', 4, { min: 1, max: 10, step: 1, required: true });
  const output = h('div', { class: 'card calc-col', hidden: true });
  let seats = [], width = 4;
  const pinned = new Set();
  function build() {
    const roster = lines(names.value);
    output.hidden = false;
    if (!columns.input.validity.valid || !roster.length || roster.length > 200) {
      output.replaceChildren(empty('Enter 1–200 names and choose 1–10 seats per row.')); return;
    }
    width = columns.value;
    seats = [...roster];
    while (seats.length % width) seats.push('');
    pinned.clear();
    draw();
  }
  function draw() {
    const map = h('div', { class: 'seat-map', style: { gridTemplateColumns: 'repeat(' + width + ', minmax(54px, 1fr))' } });
    seats.forEach((name, i) => {
      const seat = button('', () => {
        if (pinned.has(i)) pinned.delete(i); else pinned.add(i);
        update();
      }, { variant: 'secondary', 'aria-label': 'Pin seat ' + (i + 1) + ', ' + (name || 'empty') });
      function update() {
        seat.textContent = (pinned.has(i) ? '✓ ' : '') + (name || 'Empty');
        seat.setAttribute('aria-pressed', String(pinned.has(i)));
      }
      update(); map.append(seat);
    });
    const mix = button('Shuffle unpinned seats', () => {
      const pool = shuffle(seats.filter((_, i) => !pinned.has(i)));
      seats = seats.map((name, i) => pinned.has(i) ? name : pool.pop());
      draw();
    });
    const print = button('Print chart', () => printSheets('Seating chart', [h('div', {}, h('h2', {}, 'Front of room'), sheetGrid(seats.map((n) => n || 'Empty'), width))]), { variant: 'secondary' });
    output.replaceChildren(heading('Front of room'), empty('Select a seat to pin its occupant or keep it empty during shuffles.'), h('div', { style: { overflowX: 'auto' } }, map), h('div', { class: 'calc-actions' }, mix, print));
  }
  const inputs = card(field('Class roster', names, 'List students in the starting seat order, one per line.'), columns.el, button('Build chart', build));
  inputs.addEventListener('input', () => { output.hidden = true; });
  root.append(h('div', { class: 'calc' }, inputs, output));
}
