import { h, field, select, segmented, button } from '../../ui.js';
import { num, card, heading, empty, grid, outBox, rows, row, live } from '../calc/_calc-ui.js';

const mile = 1.609344;
const races = [['5K', 5], ['10K', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]];

function parseTime(text) {
  if (!/^\d{1,4}:[0-5]\d(?::[0-5]\d)?$/.test(text.trim())) return NaN;
  return text.trim().split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
}
function clock(seconds) {
  const value = Math.round(seconds), minutes = Math.floor(value / 60);
  const last = String(value % 60).padStart(2, '0');
  return minutes < 60 ? minutes + ':' + last : Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') + ':' + last;
}

export async function mount(root) {
  let mode = 'pace';
  const distance = num('Distance', 5, { min: 0, step: 'any' });
  const unit = select([['km', 'Kilometres'], ['mi', 'Miles']], 'km');
  const elapsed = h('input', { class: 'input', type: 'text', value: '30:00' });
  const pace = h('input', { class: 'input', type: 'text', value: '6:00' });
  const per = select([['km', 'Per kilometre'], ['mi', 'Per mile']], 'km');
  const elapsedField = field('Elapsed time', elapsed, 'Use m:ss or h:mm:ss.');
  const paceFields = h('div', { class: 'calc-fields two' }, field('Pace (m:ss)', pace), field('Pace unit', per));
  const output = outBox();
  const tabs = segmented([['pace', 'Find pace'], ['time', 'Find finish time']], mode, (value) => {
    mode = value;
    calculate();
  });
  function calculate() {
    elapsedField.hidden = mode !== 'pace';
    paceFields.hidden = mode !== 'time';
    const km = distance.value * (unit.value === 'mi' ? mile : 1);
    const seconds = parseTime(mode === 'pace' ? elapsed.value : pace.value);
    const perKm = mode === 'pace' ? seconds / km : seconds / (per.value === 'mi' ? mile : 1);
    if (!(km > 0 && seconds > 0 && Number.isFinite(perKm) && Number.isSafeInteger(Math.round(perKm * Math.max(km, 42.195))))) {
      output.set(empty('Enter a positive distance and a time such as 6:30.')); return;
    }
    output.set(heading(mode === 'pace' ? 'Average pace' : 'Estimated finish time'),
      h('div', { class: 'calc-hero' }, mode === 'pace' ? clock(perKm * (unit.value === 'mi' ? mile : 1)) + ' / ' + unit.value : clock(perKm * km)),
      rows(row('Pace per kilometre', clock(perKm)), row('Pace per mile', clock(perKm * mile))),
      heading('At the same pace'), rows(races.map(([label, length]) => row(label, clock(perKm * length)))));
  }
  const inputs = card(tabs, h('div', { class: 'calc-fields two' }, distance.el, field('Distance unit', unit)),
    h('div', { class: 'calc-actions' }, races.map(([label, length]) => button(label, () => {
      distance.value = length; unit.value = 'km'; calculate();
    }, { variant: 'secondary' }))), elapsedField, paceFields);
  root.append(h('div', { class: 'calc' }, grid(inputs, output.el)));
  live(inputs, calculate);
}
