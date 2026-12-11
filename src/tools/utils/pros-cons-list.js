import { h, field, input, select, button } from '../../ui.js';
import { card, heading, empty, grid, row, rows } from '../calc/_calc-ui.js';
import { copyButton } from './_utils-common.js';
import './_decision.css';

export async function mount(root) {
  const subject = input({ maxlength: 160, placeholder: 'What are you deciding?' });
  const reason = input({ required: true, maxlength: 240, placeholder: 'Add a consideration' });
  const side = select(['Pro', 'Con'], 'Pro');
  const weights = ['1', '2', '3', '4', '5'];
  const weight = select(weights, '3');
  const entries = [];
  const list = h('div', { class: 'calc-col' });
  const summary = h('div', { class: 'calc-col', 'aria-live': 'polite' });
  const copy = copyButton(() => {
    const lines = entries.map((e) => e.side + ' (' + e.weight + '/5) · ' + e.reason);
    return [subject.value.trim() || 'Pros and cons', ...lines, summary.innerText].join('\n');
  }, { label: 'Copy list and totals' });
  function score() {
    const pro = entries.filter((e) => e.side === 'Pro').reduce((sum, e) => sum + e.weight, 0);
    const con = entries.filter((e) => e.side === 'Con').reduce((sum, e) => sum + e.weight, 0);
    copy.disabled = !entries.length;
    summary.replaceChildren(rows(row('Pros', pro), row('Cons', con)),
      empty(!entries.length ? 'Add a reason to compare the totals.' : pro === con ? 'Both sides have equal weight.' : (pro > con ? 'Pros' : 'Cons') + ' lead by ' + Math.abs(pro - con) + '.'));
  }
  function render() {
    list.replaceChildren(...entries.map((entry, index) => {
      const importance = select(weights, String(entry.weight), (value) => { entry.weight = Number(value); score(); });
      importance.setAttribute('aria-label', 'Importance of ' + entry.reason);
      importance.style.width = '5em';
      return h('div', { class: 'decision-item' }, h('span', {}, h('strong', {}, entry.side + ' · '), entry.reason), importance,
        button('Remove', () => { entries.splice(index, 1); render(); }, { variant: 'ghost', 'aria-label': 'Remove ' + entry.reason }));
    }));
    score();
  }
  const form = h('form', { class: 'card calc-col', onsubmit: (e) => {
    e.preventDefault();
    if (!reason.value.trim()) { reason.focus(); return; }
    entries.push({ reason: reason.value.trim(), side: side.value, weight: Number(weight.value) });
    reason.value = ''; reason.focus(); render();
  } }, field('Decision', subject), field('Reason', reason), h('div', { class: 'calc-fields two' }, field('Side', side), field('Importance (1–5)', weight)),
  button('Add reason', null, { type: 'submit' }));
  root.append(h('div', { class: 'calc' }, grid(form, card(heading('Weighted balance'), summary, copy)), list));
  render();
}
