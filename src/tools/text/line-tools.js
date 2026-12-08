import { h, field, select, input, checkbox, numberInput } from '../../ui.js';
import { textInput, textOutput, split, card, job } from './_text-common.js';
import { LINE_OPS } from './_text-lines.js';

// Parameter editors per operation: [key, label, type, extra]
const PARAMS = {
  affix: [['prefix', 'Prefix', 'text', '- '], ['suffix', 'Suffix', 'text', ''], ['skipEmpty', 'Skip empty lines', 'bool']],
  quote: [['quote', 'Quote style', 'select', [['"', '"double"'], ["'", "'single'"], ['`', '`backtick`'], ['“”', '“curly”'], ['()', '(round)'], ['[]', '[square]'], ['{}', '{curly}'], ['<>', '<angle>']]], ['comma', 'Add a comma after each line', 'bool'], ['escape', 'Escape quotes inside', 'bool'], ['skipEmpty', 'Skip empty lines', 'bool']],
  join: [['delimiter', 'Join with', 'text', ', '], ['trim', 'Trim each line', 'bool'], ['skipEmpty', 'Skip empty lines', 'bool']],
  split: [['delimiter', 'Split at', 'text', ','], ['regex', 'Treat as a regular expression', 'bool'], ['trim', 'Trim each piece', 'bool'], ['skipEmpty', 'Skip empty pieces', 'bool']],
  columns: [['delimiter', 'Column separator', 'text', ','], ['columns', 'Columns to keep (in this order)', 'text', '1'], ['outDelimiter', 'Output separator', 'text', ''], ['quoted', 'Understand "quoted, cells"', 'bool']],
  wrap: [['width', 'Line width (characters)', 'number', 80], ['breakLong', 'Break words longer than the width', 'bool']],
  unwrap: [['fixHyphens', 'Rejoin words split by a hyphen', 'bool']],
  indent: [['size', 'Amount', 'number', 2], ['useTabs', 'Use tabs instead of spaces', 'bool'], ['skipEmpty', 'Skip empty lines', 'bool']],
  dedent: [['mode', 'Remove', 'select', [['common', 'Shared indentation only'], ['all', 'All indentation'], ['size', 'One level']]], ['size', 'Level size (spaces)', 'number', 2]],
  tabs2spaces: [['size', 'Tab width', 'number', 4], ['align', 'Keep columns aligned (tab stops)', 'bool']],
  spaces2tabs: [['size', 'Spaces per tab', 'number', 4]],
  align: [['delimiter', 'Column separator', 'text', ','], ['outDelimiter', 'Output separator', 'text', ' | '], ['alignRight', 'Right-align everything', 'bool'], ['trim', 'Trim cells', 'bool']],
  json: [['pretty', 'Pretty-print', 'bool'], ['numbers', 'Write numbers as numbers', 'bool'], ['trim', 'Trim each line', 'bool'], ['skipEmpty', 'Skip empty lines', 'bool']],
  fromJson: [],
  sqlIn: [['numbers', 'Leave numbers unquoted', 'bool'], ['dedupe', 'Remove duplicates', 'bool'], ['perLine', 'Values per line (0 = one line)', 'number', 0]],
};
const HINTS = { affix: 'Use \\t for a tab and \\n for a line break.', join: 'Use \\n for a line break, \\t for a tab.', split: 'Use \\n or \\t, or tick the box and enter a pattern such as \\s*;\\s*', columns: 'Examples: 1,3 · 2-4 · -1 (last column) · 3- (third to the end). Leave the separator empty to split at spaces.', align: 'Leave the separator empty to split at spaces. Number columns are right-aligned.' };
const SAMPLES = { columns: 'name,city,age\nAda,London,36\n"Smith, John",Paris,41', align: 'name,city,age\nAda,London,36\nGrace,New York,45', fromJson: '["apple", "banana", 3]', split: 'red, green, blue,yellow', unwrap: 'This paragraph was hard-\nwrapped at a narrow width and\nshould be one line again.\n\nSecond paragraph\nhere.', dedent: '    if (x) {\n        y();\n    }' };
const DEFAULT_SAMPLE = 'apple\nbanana\ncherry\n42';

export async function mount(root) {
  let op = 'affix';
  const params = {};
  const state = (id) => (params[id] ||= { ...LINE_OPS[id].defaults, ...Object.fromEntries((PARAMS[id] || []).filter((p) => p[2] === 'text' && p[3] != null).map((p) => [p[0], p[3]])) });
  const out = textOutput({ label: 'Result', filename: 'lines.txt' });
  const run = async () => {
    const text = inp.value;
    if (!text) { out.set(''); out.setMessage(''); return; }
    const r = await job('runLineOp', [text, op, state(op)], { channel: 'line' }, (e) => { out.setMessage(e.message, 'err'); });
    if (r == null) return;
    out.set(r); out.setMessage('');
  };
  const inp = textInput({ label: 'Text', sample: () => SAMPLES[op] || DEFAULT_SAMPLE, onChange: run });
  const paramBox = h('div', { class: 'dv-opts' });
  const hint = h('div', { class: 'dv-muted' });
  const renderParams = () => {
    const st = state(op);
    paramBox.replaceChildren(...(PARAMS[op] || []).map(([key, label, type, extra]) => {
      const set = (v) => { st[key] = v; run(); };
      if (type === 'bool') return checkbox(label, !!st[key], set);
      if (type === 'number') return field(label, numberInput(st[key], { min: 0, max: 10000, onChange: (v) => set(Number.isFinite(v) ? v : 0) }));
      if (type === 'select') return field(label, select(extra, st[key], set));
      return field(label, input({ value: st[key] ?? '', oninput: (e) => set(e.target.value), spellcheck: 'false' }));
    }));
    hint.textContent = HINTS[op] || '';
  };
  const opSel = select(Object.entries(LINE_OPS).map(([id, d]) => [id, d.name]), op, (v) => { op = v; renderParams(); run(); });
  renderParams();
  root.append(h('div', { class: 'tx' }, card(field('What do you want to do?', opSel), paramBox, hint), split(inp.el, out.el)));
}
