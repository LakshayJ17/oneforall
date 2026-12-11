import { h, field, button } from '../../ui.js';
import { card, heading, empty, table } from '../calc/_calc-ui.js';
import { copyButton } from './_utils-common.js';
import './_decision.css';

export async function mount(root) {
  const input = h('textarea', { class: 'textarea prose', rows: 5, maxlength: 1600, placeholder: 'One option per line' });
  const setup = card(field('Options to rank', input, 'Enter 2–12 distinct options.'), button('Start comparing', start));
  const panel = h('div', { class: 'card calc-col', hidden: true });
  const status = h('div', { class: 'field-hint', role: 'status' });
  let options = [], pairs = [], scores = [], votes = [];
  function start() {
    options = input.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (options.length < 2 || options.length > 12 || new Set(options.map((s) => s.toLowerCase())).size !== options.length) {
      status.textContent = 'Enter between 2 and 12 different options.'; return;
    }
    pairs = [];
    for (let a = 0; a < options.length; a++) {
      for (let b = a + 1; b < options.length; b++) pairs.push([a, b]);
    }
    scores = options.map(() => 0); votes = [];
    setup.hidden = true; panel.hidden = false; status.textContent = '';
    draw();
  }
  function apply(vote, direction) {
    const [a, b] = pairs[votes.length];
    scores[a] += direction * (vote === 'tie' ? 0.5 : Number(vote === a));
    scores[b] += direction * (vote === 'tie' ? 0.5 : Number(vote === b));
  }
  function choose(vote) { apply(vote, 1); votes.push(vote); draw(); }
  function undo() { const vote = votes.pop(); apply(vote, -1); draw(); }
  function draw() {
    const actions = h('div', { class: 'calc-actions' }, button('Undo last comparison', undo, { disabled: !votes.length, variant: 'secondary' }),
      button('Edit options', () => { setup.hidden = false; panel.hidden = true; input.focus(); }, { variant: 'ghost' }));
    if (votes.length === pairs.length) {
      const ranked = options.map((name, i) => ({ name, score: scores[i] })).sort((a, b) => b.score - a.score);
      let rank = 1;
      const rows = ranked.map(({ name, score }, i) => {
        if (i && score !== ranked[i - 1].score) rank = i + 1;
        return [rank, name, score];
      });
      panel.replaceChildren(heading('Your ranking'), table(['Rank', 'Option', 'Points'], rows),
        copyButton(() => rows.map(([rank, name, score]) => rank + '. ' + name + ' (' + score + ' points)').join('\n'), { label: 'Copy ranking' }), actions);
      status.textContent = 'All ' + pairs.length + ' comparisons complete.';
      panel.querySelector('button').focus({ preventScroll: true });
      return;
    }
    const [a, b] = pairs[votes.length];
    status.textContent = 'Comparison ' + (votes.length + 1) + ' of ' + pairs.length + '.';
    const duel = h('div', { class: 'calc-fields two decision-duel' }, button(options[a], () => choose(a)), button(options[b], () => choose(b)));
    panel.replaceChildren(heading('Which do you prefer?'), duel, button('Tie', () => choose('tie'), { variant: 'secondary' }),
      empty('A win earns one point. A tie gives each option half a point.'), actions);
    duel.firstElementChild.focus({ preventScroll: true });
  }
  root.append(h('div', { class: 'calc' }, setup, status, panel));
}
