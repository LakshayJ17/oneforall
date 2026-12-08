// Schema Markup (JSON-LD) Generator: per-type forms with required/recommended hints, live output and validation.
import { h, field, select, input, checkbox, button, icon } from '../../ui.js';
import { card, codeBox, debounce, badge, saved, save } from './_web-common.js';
import { SCHEMAS, buildSchema, validate, toScript } from './_web-schema.mjs';

const KEY = 'ofa-web-schema';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function localOffset() {
  const o = -new Date().getTimezoneOffset(); const s = o >= 0 ? '+' : '-'; const a = Math.abs(o);
  return `${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
const OFFSETS = ['-12:00', '-11:00', '-10:00', '-09:00', '-08:00', '-07:00', '-06:00', '-05:00', '-04:00', '-03:30', '-03:00', '-02:00', '-01:00', '+00:00', '+01:00', '+02:00', '+03:00', '+03:30', '+04:00', '+04:30', '+05:00', '+05:30', '+05:45', '+06:00', '+06:30', '+07:00', '+08:00', '+09:00', '+09:30', '+10:00', '+11:00', '+12:00', '+13:00', '+14:00'];

export async function mount(root) {
  const st = saved(KEY, { type: 'Article', values: {} });
  if (!SCHEMAS[st.type]) st.type = 'Article';
  if (!st.values || typeof st.values !== 'object') st.values = {};
  const out = codeBox('JSON-LD', { filename: () => `schema-${st.type.toLowerCase()}.html`, type: 'text/html' });
  const report = h('div', { class: 'wb-msgs' });
  const formEl = h('div', { class: 'wb-stack' });
  const vals = () => (st.values[st.type] ||= { __tz: localOffset() });

  const update = debounce(() => {
    save(KEY, st);
    const v = vals();
    const obj = buildSchema(st.type, v);
    const script = toScript(obj);
    out.set(script);
    const r = validate(st.type, v);
    let jsonOk = true;
    try { JSON.parse(script.replace(/^<script[^>]*>\n/, '').replace(/\n<\/script>$/, '').replace(/<\\\//g, '</')); } catch { jsonOk = false; }
    const rows = [];
    rows.push(h('div', { class: 'wb-row' }, badge(r.missing.length || r.problems.length || !jsonOk ? 'bad' : 'ok', r.missing.length ? `${r.missing.length} required missing` : r.problems.length ? `${r.problems.length} problem${r.problems.length === 1 ? '' : 's'}` : 'Required fields complete'), r.recommended.length ? badge('warn', `${r.recommended.length} recommended missing`) : null));
    if (!jsonOk) rows.push(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, 'Internal error: output is not valid JSON.')));
    if (r.missing.length) rows.push(h('div', { class: 'wb-msg err', 'data-missing': r.missing.length }, icon('CircleX', 16), h('span', {}, `Required: ${r.missing.join(', ')}`)));
    r.problems.forEach((p) => rows.push(h('div', { class: 'wb-msg err' }, icon('CircleX', 16), h('span', {}, p))));
    if (r.recommended.length) rows.push(h('div', { class: 'wb-msg warn' }, icon('TriangleAlert', 16), h('span', {}, `Recommended: ${r.recommended.join(', ')}`)));
    if (!r.missing.length && !r.problems.length) rows.push(h('div', { class: 'wb-msg ok' }, icon('CircleCheck', 16), h('span', {}, 'Paste the script into the <head> or <body> of the page it describes. The markup must match what visitors can see on that page.')));
    report.replaceChildren(...rows.filter(Boolean));
  }, 120);

  const mark = (f) => (f.req === 'R' ? h('span', { class: 'wb-req', title: 'Required' }, ' *') : f.req === 'r' ? h('span', { class: 'wb-rec', title: 'Recommended' }, ' ○') : null);
  const label = (f) => h('span', {}, f.label, mark(f));

  function control(f, obj) {
    const set = (v) => { obj[f.k] = v; update(); };
    if (f.type === 'select') return select(f.options, obj[f.k] ?? (obj[f.k] = Array.isArray(f.options[0]) ? f.options[0][0] : f.options[0]), set);
    if (f.type === 'textarea') { const t = h('textarea', { class: 'textarea prose', rows: 3, style: { minHeight: '76px' }, placeholder: f.ph || '', oninput: (e) => set(e.target.value) }); t.value = obj[f.k] ?? ''; return t; }
    if (f.type === 'checkbox') return checkbox(f.label, !!obj[f.k], set);
    if (f.type === 'days') {
      const cur = new Set(obj[f.k] || []);
      return h('div', { class: 'wb-row' }, DAYS.map((d) => checkbox(d.slice(0, 3), cur.has(d), (on) => { if (on) cur.add(d); else cur.delete(d); set(DAYS.filter((x) => cur.has(x))); })));
    }
    return input({ type: f.type === 'number' ? 'number' : f.type, step: f.step, value: obj[f.k] ?? '', placeholder: f.ph || (f.type === 'url' ? 'https://' : ''), maxlength: f.type === 'text' ? 2000 : null, oninput: (e) => set(e.target.value) });
  }

  function renderForm() {
    const def = SCHEMAS[st.type]; const v = vals();
    const simple = []; const blocks = [];
    for (const f of def.fields) {
      if (f.type === 'group') {
        const wrap = h('div', { class: 'wb-list' });
        const rows = (v[f.k] ||= Array.from({ length: f.min || 0 }, () => ({})));
        const draw = () => wrap.replaceChildren(...rows.map((row, i) => h('div', { class: 'wb-group' },
          h('div', { class: 'wb-group-head' }, h('span', {}, `#${i + 1}`), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Remove ${f.label} ${i + 1}`, onclick: () => { rows.splice(i, 1); draw(); update(); } }, icon('Trash2', 14), 'Remove')),
          h('div', { class: 'wb-grid' }, f.fields.map((sf) => h('div', { class: sf.type === 'textarea' || sf.type === 'days' ? 'wb-wide' : '' }, sf.type === 'checkbox' ? control(sf, row) : field(label(sf), control(sf, row))))))));
        draw();
        blocks.push(card(h('span', {}, f.label, mark(f)), wrap, h('div', {}, button(`Add ${f.label.replace(/s$/, '').replace(/ \(.*\)$/, '').toLowerCase()}`, () => { rows.push({}); draw(); update(); }, { variant: 'secondary', iconName: 'Plus', class: 'btn btn-secondary btn-sm' }))));
      } else simple.push(h('div', { class: f.type === 'textarea' ? 'wb-wide' : '' }, f.type === 'checkbox' ? control(f, v) : field(label(f), control(f, v))));
    }
    const needsTz = def.fields.some((f) => f.type === 'datetime-local');
    formEl.replaceChildren(...[
      def.note ? h('div', { class: 'note' }, def.note) : null,
      simple.length ? card('Details', h('div', { class: 'wb-grid' }, simple, needsTz ? field('Time zone (UTC offset)', select(OFFSETS.includes(v.__tz) ? OFFSETS : [v.__tz, ...OFFSETS], v.__tz || '+00:00', (x) => { v.__tz = x; update(); })) : null)) : null,
      ...blocks,
      h('p', { class: 'dv-muted' }, h('span', { class: 'wb-req' }, '*'), ' required for Google rich results   ', h('span', { class: 'wb-rec' }, '○'), ' recommended')].filter(Boolean));
    update();
  }

  root.append(h('div', { class: 'wb-two' },
    h('div', { class: 'wb-stack' },
      card(null, field('What does the page describe?', select(Object.entries(SCHEMAS).map(([k, d]) => [k, d.label]), st.type, (v) => { st.type = v; renderForm(); })),
        h('div', { class: 'wb-row' }, button('Clear this form', () => { delete st.values[st.type]; renderForm(); }, { variant: 'ghost', iconName: 'RotateCcw', class: 'btn btn-ghost btn-sm' }))),
      formEl),
    h('div', { class: 'wb-stack' }, card(null, out.el), card('Check', report))));
  renderForm();
}
