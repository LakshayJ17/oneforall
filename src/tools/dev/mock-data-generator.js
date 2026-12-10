import { h, button, field, select, input, icon, numberInput } from '../../ui.js';
import { card, muted, errorBox, grid, head, textarea, copyButton, downloadButton, debounce, kids, utf8Size, formatBytes } from './_dev2-common.js';
import { TYPES, defaultOpts, generate, formatRows, FORMATS, FORMAT_EXT, FORMAT_MIME, PRESETS, MAX_ROWS, jsIdent } from './_mock-data.mjs';
import { DIALECTS } from './_sql-insert.mjs';
import './_devgen.css';

const SHOW_CHARS = 400_000; // the textarea shows this much; Copy and Download always use the full text

const clone = (fields) => fields.map((f) => ({ name: f.name, type: f.type, opts: { ...defaultOpts(f.type), ...(f.opts || {}) }, blank: f.blank || 0 }));

export async function mount(root) {
  const st = { preset: 'users', fields: clone(PRESETS.users.fields), count: PRESETS.users.count, seed: String(1 + Math.floor(Math.random() * 99999)),
    format: 'json', table: PRESETS.users.table, dialect: 'postgresql', varName: PRESETS.users.table };
  let fullText = '';
  const err = errorBox();
  const stats = muted('');
  const list = h('div', { class: 'dg-fields' });
  const preview = h('div', {});
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Generated data' });
  const truncNote = muted('');
  const fmtOpts = h('div', { class: 'dg-contents' });

  const mini = (label, el, cls = 'n') => h('label', { class: `dg-mini ${cls}` }, h('span', {}, label), el);
  const numIn = (f, key, attrs = {}) => input({ type: 'number', value: f.opts[key] ?? '', ...attrs, oninput: (e) => { f.opts[key] = e.target.value === '' ? undefined : +e.target.value; runD(); } });
  const dateIn = (f, key) => input({ type: 'date', value: f.opts[key] || '', oninput: (e) => { f.opts[key] = e.target.value; runD(); } });

  function optControls(f) {
    switch (f.type) {
      case 'integer': return [mini('Min', numIn(f, 'min', { step: 1 })), mini('Max', numIn(f, 'max', { step: 1 }))];
      case 'decimal': return [mini('Min', numIn(f, 'min', { step: 'any' })), mini('Max', numIn(f, 'max', { step: 'any' })), mini('Places', numIn(f, 'places', { min: 0, max: 10, step: 1 }))];
      case 'boolean': return [mini('% true', numIn(f, 'truePct', { min: 0, max: 100, step: 1 }))];
      case 'date': case 'datetime': return [mini('From', dateIn(f, 'from'), 'd'), mini('To', dateIn(f, 'to'), 'd')];
      case 'enum': return [mini('Values (comma separated)', input({ value: f.opts.values || '', oninput: (e) => { f.opts.values = e.target.value; runD(); } }), 'w')];
      case 'sequence': return [mini('Start', numIn(f, 'start', { step: 'any' })), mini('Step', numIn(f, 'step', { step: 'any' }))];
      case 'password': return [mini('Length', numIn(f, 'length', { min: 4, max: 128, step: 1 }))];
      default: return [];
    }
  }

  const iconBtn = (name, label, onclick, disabled) => h('button', { type: 'button', class: 'dg-icon', title: label, 'aria-label': label, disabled, onclick }, icon(name, 17));

  function renderFields() {
    list.replaceChildren(...st.fields.map((f, i) => h('div', { class: 'dg-field' },
      h('label', { class: 'dg-mini dg-name' }, h('span', {}, 'Field name'), input({ value: f.name, 'aria-label': `Field ${i + 1} name`, oninput: (e) => { f.name = e.target.value.trim(); runD(); } })),
      h('label', { class: 'dg-mini dg-type' }, h('span', {}, 'Type'), select(TYPES.map(([id, l]) => [id, l]), f.type, (v) => { f.type = v; f.opts = defaultOpts(v); renderFields(); run(); })),
      h('div', { class: 'dg-opts' }, ...optControls(f), mini('Blank %', input({ type: 'number', min: 0, max: 100, step: 1, value: f.blank || 0, title: 'Share of rows where this field is null', oninput: (e) => { f.blank = Math.max(0, Math.min(100, +e.target.value || 0)); runD(); } }))),
      h('div', { class: 'dg-actions' },
        iconBtn('ArrowUp', 'Move up', () => { [st.fields[i - 1], st.fields[i]] = [st.fields[i], st.fields[i - 1]]; renderFields(); run(); }, i === 0),
        iconBtn('ArrowDown', 'Move down', () => { [st.fields[i + 1], st.fields[i]] = [st.fields[i], st.fields[i + 1]]; renderFields(); run(); }, i === st.fields.length - 1),
        iconBtn('Trash2', 'Remove field', () => { st.fields.splice(i, 1); renderFields(); run(); }, st.fields.length === 1)))));
  }

  function renderFmtOpts() {
    fmtOpts.replaceChildren(...kids(
      field('Format', select(FORMATS, st.format, (v) => { st.format = v; renderFmtOpts(); run(); })),
      st.format === 'sql' ? field('Table name', input({ value: st.table, oninput: (e) => { st.table = e.target.value; runD(); } })) : null,
      st.format === 'sql' ? field('SQL dialect', select(DIALECTS, st.dialect, (v) => { st.dialect = v; run(); })) : null,
      st.format === 'ts' || st.format === 'js' ? field('Variable name', input({ value: st.varName, oninput: (e) => { st.varName = e.target.value; runD(); } })) : null));
  }

  const countIn = numberInput(st.count, { min: 1, max: MAX_ROWS, onChange: (v) => { st.count = v; runD(); } });
  const seedIn = input({ value: st.seed, 'aria-label': 'Seed', oninput: (e) => { st.seed = e.target.value; runD(); } });
  const presetSel = select([['custom', 'Custom'], ...Object.entries(PRESETS).map(([k, p]) => [k, p.label])], st.preset, (v) => loadPreset(v));

  function loadPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    st.preset = key; st.fields = clone(p.fields); st.count = p.count; st.table = p.table; st.varName = p.table;
    countIn.value = p.count; presetSel.value = key;
    renderFields(); renderFmtOpts(); run();
  }

  function run() {
    err.clear();
    const fields = st.fields.filter((f) => f.name);
    if (!fields.length) { err.show('Give at least one field a name.'); fullText = ''; outTa.value = ''; preview.replaceChildren(); stats.textContent = ''; return; }
    const dup = fields.map((f) => f.name).find((n, i, a) => a.indexOf(n) !== i);
    const n = Math.max(1, Math.min(MAX_ROWS, Math.floor(+st.count) || 1));
    if (+st.count > MAX_ROWS) err.show(`Up to ${MAX_ROWS.toLocaleString()} rows at a time; generating ${MAX_ROWS.toLocaleString()}.`);
    else if (dup) err.show(`Two fields are named "${dup}"; the later one overwrites the earlier one.`);
    const t0 = performance.now();
    const rows = generate(fields, n, st.seed);
    fullText = formatRows(rows, fields, st.format, { table: st.table.trim() || 'mock_data', dialect: st.dialect, varName: st.varName || 'data' });
    const ms = performance.now() - t0;
    const shown = fullText.length > SHOW_CHARS ? fullText.slice(0, SHOW_CHARS) : fullText;
    outTa.value = shown;
    truncNote.textContent = shown.length < fullText.length ? `The box shows the first ${formatBytes(SHOW_CHARS)}. Copy and Download include all ${n.toLocaleString()} rows.` : '';
    truncNote.hidden = !truncNote.textContent;
    const cols = [...new Set(fields.map((f) => f.name))];
    preview.replaceChildren(grid(cols, rows.slice(0, 8).map((r) => cols.map((c) => r[c])), { max: 8 }));
    stats.textContent = `${n.toLocaleString()} row${n === 1 ? '' : 's'}, ${cols.length} field${cols.length === 1 ? '' : 's'}, ${formatBytes(utf8Size(fullText))}, ${Math.max(1, Math.round(ms))} ms`;
  }
  const runD = debounce(run, 200);
  const markCustom = () => { st.preset = 'custom'; presetSel.value = 'custom'; };
  list.addEventListener('input', markCustom); list.addEventListener('change', markCustom); list.addEventListener('click', (e) => { if (e.target.closest('.dg-icon')) markCustom(); });

  const fileName = () => `${jsIdent(st.format === 'sql' ? st.table : st.varName, 'mock-data').replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) || 'mock-data'}.${FORMAT_EXT[st.format]}`;

  renderFields(); renderFmtOpts();
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-row' }, h('h3', { class: 'd2-grow' }, 'Fields'), field('Preset', presetSel)),
      list,
      h('div', { class: 'd2-row' }, button('Add field', () => { st.fields.push({ name: `field_${st.fields.length + 1}`, type: 'fullName', opts: {}, blank: 0 }); markCustom(); renderFields(); run(); }, { variant: 'secondary', iconName: 'Plus' }))),
    card(h('div', { class: 'd2-fields' },
      field(`Rows (max ${MAX_ROWS.toLocaleString()})`, countIn),
      field('Seed', h('div', { class: 'dg-seed' }, seedIn, h('button', { type: 'button', class: 'dg-icon', title: 'New random seed', 'aria-label': 'New random seed', onclick: () => { st.seed = String(1 + Math.floor(Math.random() * 99999)); seedIn.value = st.seed; run(); } }, icon('Dices', 17)))),
      fmtOpts),
    muted('The same seed, fields and row count always give the same data.'), err.el, stats),
    card(h('h3', {}, 'Preview (first rows)'), preview),
    h('div', { class: 'dv-col' },
      head('Output', copyButton(() => fullText, { class: 'btn btn-secondary btn-sm' }), downloadButton(() => fullText, fileName, FORMAT_MIME[st.format] || 'text/plain')),
      outTa, truncNote)));
  run();
}
