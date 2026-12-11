import { h, field, button } from '../../ui.js';
import { card, num, heading, empty, table, outBox } from '../calc/_calc-ui.js';
import { copyButton } from '../utils/_utils-common.js';
import { printSheets } from '../create/_activity-sheets.js';

function duration(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
function showTime(seconds) {
  const day = Math.floor(seconds / 86400);
  const hour = Math.floor(seconds / 3600) % 24;
  return String(hour).padStart(2, '0') + ':' + String(Math.floor(seconds / 60) % 60).padStart(2, '0') +
    ':' + String(seconds % 60).padStart(2, '0') + (day ? ' (+' + day + 'd)' : '');
}

export async function mount(root) {
  const songs = h('textarea', { class: 'textarea prose', rows: 7, maxlength: 24000, value: '3:40 Opening song\n4:15 Second song\n2:55 Encore' });
  const start = h('input', { class: 'input', type: 'time', value: '20:00', required: true });
  const gap = num('Transition between songs (seconds)', 20, { required: true, min: 0, max: 3600, step: 1 });
  const slot = num('Available set time (minutes)', 15, { required: true, min: 1, max: 1440, step: 1 });
  const inputs = card(field('Setlist in playing order', songs, 'Enter a duration and title on each line, such as 3:45 Opening song. Move lines to reorder the set.'),
    h('div', { class: 'calc-fields' }, field('Show starts at', start), gap.el, slot.el));
  const output = outBox();
  function calculate() {
    if (!start.validity.valid || !gap.input.validity.valid || !slot.input.validity.valid) {
      output.set(empty('Check the show start, transition length and available set time.')); return;
    }
    const rows = [];
    let elapsed = 0;
    const startSeconds = start.valueAsNumber / 1000;
    for (const [index, line] of songs.value.split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const match = /^(\d{1,3}):([0-5]\d)\s+(.+)$/.exec(line.trim());
      if (!match || Number(match[1]) * 60 + Number(match[2]) === 0) {
        output.set(empty('Check line ' + (index + 1) + '. Enter a positive m:ss duration followed by a song title.')); return;
      }
      const length = Number(match[1]) * 60 + Number(match[2]);
      if (rows.length) elapsed += gap.value;
      rows.push([rows.length + 1, showTime(startSeconds + elapsed), match[3], duration(length)]);
      elapsed += length;
    }
    if (!rows.length) { output.set(empty('Enter a song to plan the set.')); return; }
    const spare = slot.value * 60 - elapsed;
    const finish = 'Finish ' + showTime(startSeconds + elapsed);
    const head = ['#', 'Start', 'Song', 'Duration'];
    const body = table(head, rows);
    const summary = duration(elapsed) + ' total · ' + finish;
    output.set(heading(summary), empty(spare === 0 ? 'Exactly fills the slot.' : duration(Math.abs(spare)) + (spare > 0 ? ' left in the slot.' : ' over the slot.')),
      body, h('div', { class: 'calc-actions' }, copyButton(() => rows.map((r) => r.join(' · ')).concat(summary).join('\n'), { label: 'Copy setlist' }),
        button('Print setlist', () => printSheets('Setlist', [h('div', {}, h('h2', {}, 'Setlist'), h('p', {}, summary), body.cloneNode(true))]), { variant: 'secondary' })));
  }
  root.append(h('div', { class: 'calc' }, inputs, output.el));
  inputs.addEventListener('input', calculate);
  calculate();
}
