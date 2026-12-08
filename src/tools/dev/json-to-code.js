import { h, field, select, input, checkbox } from '../../ui.js';
import { codeInput, codeOutput, card, errorBox, muted } from './_dev2-common.js';
import { LANGS, pascal } from './_dev2-jsoncode.js';
import { lineCol } from './_dev-common.js';

const SAMPLE = JSON.stringify({ id: 42, name: 'Ada Lovelace', email: 'ada@example.com', active: true, score: 98.6, tags: ['math', 'computing'],
  address: { street: '12 Analytical St', city: 'London', zip: null }, 'last-login': '2026-03-14T09:26:53Z',
  orders: [{ id: 1, total: 19.99, items: [{ sku: 'A-1', qty: 2 }] }, { id: 2, total: 5, coupon: 'WELCOME', items: [] }] }, null, 2);

export async function mount(root) {
  const st = { lang: 'ts-interface', rootName: 'Root', strict: false, draft: '2020-12' };
  const err = errorBox();
  const info = muted('');
  const out = codeOutput({ label: 'Generated code', getName: () => { const l = LANGS.find((x) => x[0] === st.lang); return `${l[2] === 'json' ? 'schema' : pascal(st.rootName || 'Root')}.${l[2]}`; } });
  const inp = codeInput({ label: 'JSON', accept: '.json,.txt,application/json,text/plain', sample: SAMPLE, onInput: run, placeholder: 'Paste a JSON sample...' });
  const strictBox = checkbox('Forbid extra properties (additionalProperties: false)', st.strict, (v) => { st.strict = v; run(); });
  const draftSel = field('Schema draft', select([['2020-12', 'Draft 2020-12'], ['07', 'Draft-07']], st.draft, (v) => { st.draft = v; run(); }));
  function run() {
    const src = inp.get();
    err.clear();
    const isSchema = st.lang === 'json-schema';
    strictBox.hidden = !isSchema; draftSel.hidden = !isSchema;
    if (!src.trim()) { out.set(''); info.textContent = ''; return; }
    let value;
    try { value = JSON.parse(src); } catch (e) {
      const m = /position (\d+)/.exec(e.message);
      const where = m ? (() => { const p = lineCol(src, Number(m[1])); return ` (line ${p.line}, column ${p.col})`; })() : '';
      out.set(''); info.textContent = ''; err.show(`Invalid JSON${where}: ${e.message}`); return;
    }
    try {
      const l = LANGS.find((x) => x[0] === st.lang);
      const code = l[3](value, { rootName: st.rootName.trim() || 'Root', strict: st.strict, draft: st.draft });
      out.set(code);
      info.textContent = Array.isArray(value) && value.length > 1 ? `Merged ${value.length} array items into one type; fields missing from some items are optional.` : '';
    } catch (e) { out.set(''); err.show(`Could not generate code: ${e.message}`); }
  }
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-fields' },
      field('Output', select(LANGS.map((l) => [l[0], l[1]]), st.lang, (v) => { st.lang = v; run(); })),
      field('Root type name', input({ value: st.rootName, 'aria-label': 'Root type name', oninput: (e) => { st.rootName = e.target.value; run(); } })), draftSel),
    strictBox,
    muted('Types are inferred from your sample: a field that is sometimes missing becomes optional, null makes it nullable, and mixed numbers become floats.')),
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col' }, out.el, info, err.el))));
  inp.set(SAMPLE);
}
