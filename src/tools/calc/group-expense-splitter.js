import { h, text, field, fmt, card, grid, heading, outBox, row, rows, empty, button, live } from './_calc-ui.js';
import { copyButton } from '../utils/_utils-common.js';

const money = (cents) => fmt(cents / 100, 2, 2);

export async function mount(root) {
  const people = [];
  const list = h('div', { class: 'calc-col' });
  const output = outBox();

  function addPerson(focus) {
    const name = text('Name', '', { placeholder: 'Name' });
    const paid = h('input', { class: 'input', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Total paid' });
    const person = { name, paid };
    const remove = button('Remove', () => {
      const index = people.indexOf(person);
      people.splice(index, 1);
      person.el.remove();
      (people[index] || people[index - 1])?.name.input.focus();
      calculate();
    }, { variant: 'secondary', 'aria-label': 'Remove person' });
    person.el = h('div', { class: 'calc-inline' }, name.el, field('Total paid', paid), remove);
    list.append(person.el);
    people.push(person);
    if (focus) name.input.focus();
  }

  function calculate() {
    if (people.length < 2) { output.set(empty('Add at least two people to split expenses.')); return; }
    const members = [];
    const names = new Set();
    for (const [i, { name, paid }] of people.entries()) {
      const label = name.value.trim();
      if (!label) { output.set(empty('Enter a name for person ' + (i + 1) + '.')); return; }
      if (names.has(label.toLowerCase())) { output.set(empty('Give each person a distinct name.')); return; }
      names.add(label.toLowerCase());
      const value = paid.value.trim() || '0';
      if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) {
        output.set(empty('Enter a nonnegative amount with up to two decimal places for ' + label + '.')); return;
      }
      const [whole, fraction = ''] = value.split('.');
      const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
      members.push({ name: label, cents });
    }
    const total = members.reduce((sum, person) => sum + person.cents, 0);
    if (!Number.isSafeInteger(total)) { output.set(empty('The total is too large to split accurately.')); return; }
    const base = Math.floor(total / members.length);
    const remainder = total % members.length;
    const creditors = [], debtors = [];
    members.forEach(({ name, cents }, i) => {
      const balance = cents - base - (i < remainder ? 1 : 0);
      if (balance > 0) creditors.push({ name, remaining: balance });
      if (balance < 0) debtors.push({ name, remaining: -balance });
    });
    const transfers = [];
    let next = 0;
    for (const debtor of debtors) {
      while (debtor.remaining > 0) {
        const creditor = creditors[next];
        const payment = Math.min(debtor.remaining, creditor.remaining);
        transfers.push([debtor.name + ' pays ' + creditor.name, money(payment)]);
        debtor.remaining -= payment;
        creditor.remaining -= payment;
        if (creditor.remaining === 0) next++;
      }
    }
    output.set(heading('Settle up'), row('Group total', money(total)),
      row('Equal share', remainder ? money(base) + '–' + money(base + 1) : money(base)),
      remainder ? empty('The first ' + remainder + (remainder === 1 ? ' person covers' : ' people cover') + ' one extra cent each.') : null,
      transfers.length ? rows(transfers.map(([label, value]) => row(label, value))) : empty('Everyone is settled.'),
      transfers.length ? copyButton(() => transfers.map(([label, value]) => label + ' ' + value).join('\n'), { label: 'Copy payments' }) : null);
  }

  const inputs = card(heading('Who paid?'), empty('Enter each person’s total across all shared expenses in the same currency. Leave the amount blank for anyone who paid nothing.'),
    list, button('Add person', () => { addPerson(true); calculate(); }, { variant: 'secondary', iconName: 'Plus' }));
  addPerson(false);
  addPerson(false);
  root.append(h('div', { class: 'calc' }, grid(inputs, output.el)));
  live(inputs, calculate);
}
