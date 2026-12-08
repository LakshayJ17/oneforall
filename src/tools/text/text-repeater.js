import { h, field, select, input, numberInput, segmented } from '../../ui.js';
import { textInput, textOutput, split, card, job } from './_text-common.js';
import { REVERSE_MODES, MAX_REPEAT_CHARS } from './_text-lines.js';

export async function mount(root) {
  let mode = 'repeat'; let times = 3; let sep = '\\n'; let rev = 'chars';
  const out = textOutput({ label: 'Result', filename: 'text.txt', prose: true });
  const run = async () => {
    const text = inp.value;
    if (!text) { out.set(''); out.setMessage(''); return; }
    const r = await job(mode === 'repeat' ? 'repeatText' : 'reverse', mode === 'repeat' ? [text, times, sep] : [text, rev], { channel: 'rep' }, (e) => { out.set(''); out.setMessage(e.message, 'err'); });
    if (r == null) return;
    out.set(r); out.setMessage('');
  };
  const inp = textInput({ label: 'Text', prose: true, sample: 'Hello, world! 👋', onChange: run });
  const repOpts = h('div', { class: 'dv-opts' },
    field('Repeat how many times', numberInput(times, { min: 1, max: 1000000, onChange: (v) => { times = v; run(); } })),
    field('Put between copies', select([['\\n', 'New line'], [' ', 'Space'], ['', 'Nothing'], [', ', 'Comma'], ['custom', 'Custom...']], sep, (v) => { custom.hidden = v !== 'custom'; sep = v === 'custom' ? custom.querySelector('input').value : v; run(); })));
  const custom = field('Custom separator', input({ value: ' | ', oninput: (e) => { sep = e.target.value; run(); } }), 'Use \\n for a line break');
  custom.hidden = true; repOpts.append(custom);
  const revOpts = h('div', { class: 'dv-opts', hidden: true }, field('How', select(Object.entries(REVERSE_MODES).map(([id, d]) => [id, d.name]), rev, (v) => { rev = v; run(); })));
  const modeSeg = segmented([['repeat', 'Repeat'], ['reverse', 'Reverse / flip']], mode, (v) => { mode = v; repOpts.hidden = v !== 'repeat'; revOpts.hidden = v !== 'reverse'; run(); });
  root.append(h('div', { class: 'tx' }, card(modeSeg, repOpts, revOpts, h('div', { class: 'dv-muted' }, `Emoji and accented letters stay intact when reversed. Output is limited to ${MAX_REPEAT_CHARS.toLocaleString()} characters.`)), split(inp.el, out.el)));
}
