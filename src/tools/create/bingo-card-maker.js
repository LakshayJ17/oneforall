import { h, field, button, checkbox, select } from '../../ui.js';
import { num, text, card, outBox, empty } from '../calc/_calc-ui.js';
import { shuffle } from '../calc/_calc-random.js';
import { lines, sheetGrid, printSheets } from './_activity-sheets.js';

const sample = 'Robin Sparrow Finch Owl Heron Lark Eagle Hawk Wren Crane Gull Raven Duck Swan Swift Stork Jay Dove Ibis Loon Tern Puffin Pelican Parrot Osprey Falcon Thrush Magpie Pigeon Starling'.split(' ');

export async function mount(root) {
  const title = text('Card title', 'Bird bingo', { maxlength: 80 });
  const words = h('textarea', { class: 'textarea prose', rows: 6, value: sample.join('\n') });
  const size = select(['3', '5'], '5');
  const count = num('Number of cards', 6, { min: 1, max: 300, step: 1, required: true });
  const free = checkbox('Free centre square', true);
  const out = outBox();
  function generate() {
    const entries = [...new Set(lines(words.value))];
    const n = Number(size.value);
    const centre = free.querySelector('input').checked;
    const needed = n * n - Number(centre);
    if (entries.length < needed) { out.set(empty('Enter at least ' + needed + ' different words or phrases.')); return; }
    if (!count.input.validity.valid) { out.set(empty('Choose between 1 and 300 cards.')); return; }
    const label = title.value.trim() || 'Bingo';
    const cards = [], seen = new Set();
    while (cards.length < count.value) {
      const cells = shuffle(entries).slice(0, needed);
      const key = JSON.stringify(cells);
      if (seen.has(key)) continue;
      seen.add(key);
      if (centre) cells.splice(Math.floor(n * n / 2), 0, 'FREE');
      cards.push(cells);
    }
    let index = 0;
    const preview = h('div', {});
    const previous = button('Previous card', () => show(index - 1), { variant: 'secondary' });
    const next = button('Next card', () => show(index + 1), { variant: 'secondary' });
    function sheet(i) {
      return h('div', {}, h('h3', {}, label + ' · Card ' + (i + 1)), sheetGrid(cards[i], n));
    }
    function show(i) {
      index = i;
      previous.disabled = i === 0; next.disabled = i === cards.length - 1;
      preview.replaceChildren(sheet(i));
    }
    show(0);
    const caller = h('div', {}, h('h3', {}, label + ' · Caller sheet'), h('ol', {}, entries.map((word) => h('li', {}, word))));
    out.set(preview, h('div', { class: 'calc-actions' }, previous, next,
      button('Print cards and caller sheet', () => printSheets(label, [...cards.map((_, i) => sheet(i)), caller]), { iconName: 'Printer' })));
  }
  const inputs = card(title.el, field('Words or phrases', words, 'Enter one per line. Extra words give cards more variety.'),
    h('div', { class: 'calc-fields two' }, field('Grid width', size), count.el), free, button('Generate cards', generate));
  inputs.addEventListener('input', () => out.set());
  root.append(h('div', { class: 'calc' }, inputs, out.el));
  generate();
}
