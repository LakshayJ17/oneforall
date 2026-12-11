import { h, field, button } from '../../ui.js';
import './_typing.css';

const passages = [
  'The morning train pulled into the station just as the rain stopped. A girl by the window folded her map and watched the platform fill with people. Somewhere beyond the hills, her sister was waiting.',
  'When our library opened its doors on Saturday, a small crowd was already waiting. By noon, the reading room was full. The last visitor to leave carried a book about the stars and a promise to return.',
  'On the way home, we took a different street and found a garden behind the old bakery. Someone had planted mint beside the gate. We sat on the steps for a while and listened to the wind in the trees.',
];

export async function mount(root) {
  let passage = 0;
  let started = null;
  let timer;
  const prompt = h('p', { class: 'typing-passage', 'aria-label': 'Practice passage' });
  const input = h('textarea', { class: 'textarea prose', rows: 4, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off' });
  const elapsed = h('strong'), speed = h('strong'), accuracy = h('strong');
  const status = h('p', { class: 'field-hint', role: 'status' });
  const metric = (label, value) => h('div', {}, h('span', { class: 'field-label' }, label), value);

  function updateStats() {
    const seconds = started === null ? 0 : (performance.now() - started) / 1000;
    const typed = input.value;
    let correct = 0;
    for (let i = 0; i < typed.length; i++) if (typed[i] === passages[passage][i]) correct++;
    elapsed.textContent = Math.floor(seconds) + ' s';
    speed.textContent = seconds >= 1 ? String(Math.round(correct * 12 / seconds)) : '—';
    accuracy.textContent = typed.length ? Math.round(correct / typed.length * 100) + '%' : '—';
  }

  function highlight() {
    const target = passages[passage];
    const typed = input.value;
    const parts = [];
    let from = 0;
    while (from < typed.length) {
      const correct = typed[from] === target[from];
      let to = from + 1;
      while (to < typed.length && (typed[to] === target[to]) === correct) to++;
      parts.push(h('span', { class: correct ? 'typing-match' : 'typing-miss' }, target.slice(from, to)));
      from = to;
    }
    prompt.replaceChildren(...parts, h('span', { class: 'typing-next' }, target.slice(from, from + 1)), target.slice(from + 1));
  }

  function reset(index, focus = true) {
    clearInterval(timer);
    started = null;
    passage = index;
    input.value = '';
    input.readOnly = false;
    input.maxLength = passages[passage].length;
    status.textContent = 'The timer starts with your first character.';
    highlight();
    updateStats();
    if (focus) input.focus();
  }

  input.addEventListener('input', (event) => {
    if (event.isComposing || input.readOnly) return;
    if (started === null && input.value.length) {
      started = performance.now();
      timer = setInterval(updateStats, 250);
      status.textContent = 'Type to the end of the passage to finish.';
    }
    highlight();
    updateStats();
    if (input.value.length === passages[passage].length) {
      clearInterval(timer);
      input.readOnly = true;
      status.textContent = 'Finished with ' + speed.textContent + ' WPM and ' + accuracy.textContent + ' accuracy.';
    }
  });
  for (const type of ['paste', 'drop']) input.addEventListener(type, (event) => {
    event.preventDefault();
    status.textContent = 'Type the passage yourself to measure your speed.';
  });
  root.append(h('div', { class: 'card typing-test' },
    h('div', { class: 'typing-metrics' }, metric('Words per minute', speed), metric('Accuracy', accuracy), metric('Elapsed time', elapsed)),
    prompt, field('Type the passage', input), status,
    h('div', { class: 'typing-actions' },
      button('Try again', () => reset(passage), { variant: 'secondary', iconName: 'RotateCcw' }),
      button('Next passage', () => reset((passage + 1) % passages.length), { variant: 'secondary' }))));
  reset(0, false);
  return () => clearInterval(timer);
}
