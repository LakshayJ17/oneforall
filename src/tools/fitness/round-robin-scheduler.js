import { h, field, button, checkbox } from '../../ui.js';
import { card, heading, empty, outBox, table, csvDownload } from '../calc/_calc-ui.js';
import { lines } from '../create/_activity-sheets.js';

function fixtures(teams) {
  const rotating = [...teams];
  if (rotating.length % 2) rotating.push(null);
  const rounds = [];
  for (let round = 1; round < rotating.length; round++) {
    const matches = [];
    for (let i = 0; i < rotating.length / 2; i++) {
      const a = rotating[i], b = rotating[rotating.length - 1 - i];
      matches.push(round % 2 ? [a, b] : [b, a]);
    }
    rounds.push(matches);
    rotating.splice(1, 0, rotating.pop());
  }
  return rounds;
}

export async function mount(root) {
  const names = h('textarea', { class: 'textarea prose', placeholder: 'One player or fixed team per line' });
  const twice = checkbox('Play each opponent twice', false);
  const output = outBox();
  function generate() {
    const teams = lines(names.value);
    if (teams.length < 2 || teams.length > 64 || new Set(teams.map((s) => s.toLowerCase())).size !== teams.length) {
      output.set(empty('Enter 2–64 distinct player or team names.')); return;
    }
    const first = fixtures(teams);
    const rounds = twice.querySelector('input').checked ? [...first, ...first.map((r) => r.map(([a, b]) => [b, a]))] : first;
    const rows = rounds.flatMap((round, index) => round.map(([a, b]) => [index + 1, a || b, a && b ? b : '—', a && b ? 'Match' : 'Bye']));
    const headers = ['Round', 'Player / team', 'Opponent', 'Type'];
    output.set(heading(rounds.length + ' rounds · ' + rows.filter((r) => r[3] === 'Match').length + ' matches'),
      button('Download fixtures CSV', () => csvDownload('round-robin.csv', headers, rows.map((r) => r.map((v) => /^[=+@-]/.test(v) ? "'" + v : v))), { variant: 'secondary' }),
      table(headers, rows, { maxHeight: 500 }));
  }
  const inputs = card(field('Players or teams', names), twice, button('Generate schedule', generate));
  inputs.addEventListener('input', () => output.set());
  root.append(h('div', { class: 'calc' }, inputs, output.el));
}
