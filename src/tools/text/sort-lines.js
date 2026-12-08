import { h, field, select, input, checkbox, numberInput } from '../../ui.js';
import { textInput, textOutput, split, optsRow, card, job, fmt } from './_text-common.js';

const SAMPLE = 'banana\nApple\ncherry\napple\nitem 10\nitem 9\nitem 2\n  Banana  \n\nÉclair\nzebra\ncherry';

export async function mount(root) {
  const o = { order: 'az', ignoreCase: true, column: 0, delimiter: '', trim: true, removeEmpty: true, dedupe: 'none', dedupeIgnoreCase: true, count: false, number: false, numberStart: 1, numberSep: '. ' };
  const out = textOutput({ label: 'Result', filename: 'sorted.txt' });
  const run = async () => {
    const text = inp.value;
    if (!text) { out.set(''); out.setMessage(''); return; }
    const r = await job('sortLines', [text, o], {}, (e) => out.setMessage(e.message, 'err'));
    if (!r) return;
    out.set(r.text);
    const s = r.stats;
    out.setMessage([`${fmt(s.input)} lines in, ${fmt(s.output)} out`, s.removedDuplicates ? `${fmt(s.removedDuplicates)} duplicate${s.removedDuplicates === 1 ? '' : 's'} removed` : '', s.removedEmpty ? `${fmt(s.removedEmpty)} empty removed` : ''].filter(Boolean).join(' · '));
  };
  const inp = textInput({ label: 'Lines', sample: SAMPLE, onChange: run, placeholder: 'One item per line...' });
  const set = (k) => (v) => { o[k] = v; run(); };
  const colWrap = h('div', { class: 'dv-opts' },
    field('Sort by column', numberInput(0, { min: 0, max: 999, onChange: (v) => set('column')(Number.isFinite(v) ? v : 0) }), '0 = whole line'),
    field('Column separator', input({ value: '', placeholder: 'spaces', oninput: (e) => set('delimiter')(e.target.value) }), 'e.g. , or \\t'));
  const numWrap = h('div', { class: 'dv-opts', hidden: true },
    field('Start at', numberInput(1, { onChange: (v) => set('numberStart')(Number.isFinite(v) ? v : 1) })),
    field('After the number', input({ value: '. ', oninput: (e) => set('numberSep')(e.target.value) })));
  const opts = card(
    optsRow(
      field('Order', select([['az', 'A → Z'], ['za', 'Z → A'], ['natural', 'Natural (item 2 before item 10)'], ['natural-desc', 'Natural, descending'], ['numeric', 'By number, smallest first'], ['numeric-desc', 'By number, largest first'],
        ['length', 'Shortest first'], ['length-desc', 'Longest first'], ['shuffle', 'Shuffle (random)'], ['reverse', 'Reverse current order'], ['none', 'Keep order']], o.order, set('order'))),
      field('Duplicates', select([['none', 'Keep all'], ['first', 'Remove (keep first)'], ['last', 'Remove (keep last)'], ['unique', 'Keep only lines that appear once'], ['dups', 'Show only the duplicated lines']], o.dedupe, set('dedupe')))),
    optsRow(checkbox('Ignore upper/lower case', o.ignoreCase, (v) => { o.ignoreCase = v; o.dedupeIgnoreCase = v; run(); }), checkbox('Trim spaces', o.trim, set('trim')), checkbox('Remove empty lines', o.removeEmpty, set('removeEmpty')),
      checkbox('Show how often each line occurs', o.count, set('count')), checkbox('Number the lines', o.number, (v) => { numWrap.hidden = !v; set('number')(v); })),
    colWrap, numWrap);
  root.append(h('div', { class: 'tx' }, opts, split(inp.el, out.el)));
}
