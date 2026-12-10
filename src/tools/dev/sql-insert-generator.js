import { h, field, select, input, checkbox, segmented, numberInput } from '../../ui.js';
import { card, muted, errorBox, head, textarea, copyButton, downloadButton, debounce, kids, loadTextFile, utf8Size, formatBytes } from './_dev2-common.js';
import { DIALECTS, parseInput, buildSQL, describeColumns, splitList, inClause, snakeCase } from './_sql-insert.mjs';
import './_devgen.css';

const SAMPLE = `id,name,email,signup_date,last_login,score,is_admin,notes
1,Ada Lovelace,ada@example.com,2026-01-15,2026-12-01T09:30:00Z,98.5,true,"Says ""hello"", often"
2,Rahul Sharma,rahul@example.com,2026-02-03,2026-11-28T18:05:00Z,87.25,false,O'Brien's friend
3,Lena Muller,lena@example.com,2026-03-21,,91,false,
4,Mateo Garcia,mateo@example.com,2026-04-09,2026-12-05T07:45:00Z,76,false,"Multi-line
note"`;
const LIST_SAMPLE = `ada@example.com
rahul@example.com
o'brien@example.com
lena@example.com
ada@example.com`;
const SHOW_CHARS = 400_000;

export async function mount(root) {
  const st = { mode: 'insert', dialect: 'postgresql', table: 'users', batch: 100, delimiter: 'auto', createTable: true, emptyAsNull: true, cleanNames: false, transaction: false, dropTable: false,
    quote: 'auto', split: 'auto', column: '', perLine: 0, dedupe: true, trim: true, stripQuotes: true };
  let fullText = '';
  const err = errorBox();
  const stats = muted('');
  const colsEl = h('div', { class: 'dg-cols' });
  const optsEl = h('div', { class: 'd2-stack', style: { gap: '12px' } });
  const inTa = textarea({ class: 'textarea dv-ta', 'aria-label': 'Input data' });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'SQL output' });
  const truncNote = muted(''); truncNote.hidden = true;
  const inTitle = h('h3', {}, 'JSON or CSV');
  const tableIn = input({ value: st.table, oninput: (e) => { st.table = e.target.value; runD(); } });

  function renderOpts() {
    const dial = field('SQL dialect', select(DIALECTS, st.dialect, (v) => { st.dialect = v; renderOpts(); run(); }));
    if (st.mode === 'insert') {
      optsEl.replaceChildren(
        h('div', { class: 'd2-fields' }, dial, field('Table name', tableIn),
          field('Rows per INSERT', numberInput(st.batch, { min: 1, max: 100000, onChange: (v) => { st.batch = v; runD(); } }), st.dialect === 'sqlserver' ? 'SQL Server allows up to 1000' : '1 = one statement per row'),
          field('CSV delimiter', select([['auto', 'Auto-detect'], [',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab'], ['|', 'Pipe']], st.delimiter, (v) => { st.delimiter = v; run(); }))),
        h('div', { class: 'd2-row' },
          checkbox('Include CREATE TABLE', st.createTable, (v) => { st.createTable = v; run(); }),
          checkbox('Empty values as NULL', st.emptyAsNull, (v) => { st.emptyAsNull = v; run(); }),
          checkbox('snake_case column names', st.cleanNames, (v) => { st.cleanNames = v; run(); }),
          checkbox('Wrap in a transaction', st.transaction, (v) => { st.transaction = v; run(); }),
          checkbox('DROP TABLE IF EXISTS first', st.dropTable, (v) => { st.dropTable = v; run(); })));
    } else {
      optsEl.replaceChildren(
        h('div', { class: 'd2-fields' }, dial,
          field('Quote values', select([['auto', 'Auto (numbers unquoted)'], ['always', 'Always quote'], ['never', 'Never quote']], st.quote, (v) => { st.quote = v; run(); })),
          field('Split on', select([['auto', 'Auto'], ['lines', 'New lines'], ['comma', 'Commas'], ['whitespace', 'Any whitespace']], st.split, (v) => { st.split = v; run(); })),
          field('Column (optional)', input({ value: st.column, placeholder: 'e.g. email', oninput: (e) => { st.column = e.target.value; runD(); } }), 'Adds WHERE column IN'),
          field('Values per line', numberInput(st.perLine, { min: 0, max: 1000, onChange: (v) => { st.perLine = v || 0; runD(); } }), '0 = all on one line')),
        h('div', { class: 'd2-row' },
          checkbox('Remove duplicates', st.dedupe, (v) => { st.dedupe = v; run(); }),
          checkbox('Trim spaces', st.trim, (v) => { st.trim = v; run(); }),
          checkbox('Strip surrounding quotes', st.stripQuotes, (v) => { st.stripQuotes = v; run(); })));
    }
  }

  function setOut(text) {
    fullText = text;
    outTa.value = text.length > SHOW_CHARS ? text.slice(0, SHOW_CHARS) : text;
    truncNote.hidden = text.length <= SHOW_CHARS;
    truncNote.textContent = truncNote.hidden ? '' : `The box shows the first ${formatBytes(SHOW_CHARS)}. Copy and Download include everything.`;
  }

  function run() {
    err.clear(); colsEl.replaceChildren(); stats.textContent = '';
    const text = inTa.value;
    if (!text.trim()) { setOut(''); return; }
    try {
      if (st.mode === 'in') {
        const vals = splitList(text, st);
        setOut(vals.length ? `${inClause(vals, st)}\n` : '');
        stats.textContent = `${vals.length.toLocaleString()} value${vals.length === 1 ? '' : 's'}`;
        return;
      }
      const data = parseInput(text, { delimiter: st.delimiter });
      if (!data.columns.length) { setOut(''); err.show('No columns found. Paste a JSON array of objects, or CSV with a header row.'); return; }
      const sql = buildSQL(data, { ...st, table: st.table.trim() || 'my_table' });
      setOut(sql);
      const cols = describeColumns(data, st);
      colsEl.replaceChildren(...cols.map((c) => h('span', { class: 'dg-col', title: `${c.name} ${c.type}` }, `${c.name} `, h('b', {}, c.type))));
      const stmts = data.rows.length ? Math.ceil(data.rows.length / Math.max(1, st.dialect === 'sqlserver' ? Math.min(1000, st.batch || 1) : st.batch || 1)) : 0;
      stats.textContent = `${data.source === 'csv' ? 'CSV' : 'JSON'}, ${data.rows.length.toLocaleString()} row${data.rows.length === 1 ? '' : 's'}, ${data.columns.length} column${data.columns.length === 1 ? '' : 's'}, ${stmts.toLocaleString()} INSERT statement${stmts === 1 ? '' : 's'}, ${formatBytes(utf8Size(sql))}`;
    } catch (e) { setOut(''); err.show(e.message); }
  }
  const runD = debounce(run, 200);
  inTa.addEventListener('input', runD);

  const setMode = (m) => {
    st.mode = m;
    inTitle.textContent = m === 'insert' ? 'JSON or CSV' : 'Values (one per line, or comma separated)';
    inTa.placeholder = m === 'insert' ? 'Paste a JSON array of objects, NDJSON, or CSV with a header row...' : 'Paste values, one per line or separated by commas...';
    inTa.value = m === 'insert' ? SAMPLE : LIST_SAMPLE;
    renderOpts(); run();
  };
  const fileOpen = loadTextFile('.json,.ndjson,.jsonl,.csv,.tsv,.txt,application/json,text/csv,text/plain', (t, f) => {
    inTa.value = t;
    if (st.mode === 'insert') { st.table = snakeCase(f.name.replace(/\.[^.]+$/, ''), new Set()); tableIn.value = st.table; }
    run();
  }, 'Open file');

  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'dg-tabs' }, segmented([['insert', 'Rows to INSERT'], ['in', 'List to IN clause']], st.mode, setMode)), optsEl),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' },
        h('div', { class: 'dv-head' }, inTitle, fileOpen,
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { inTa.value = st.mode === 'insert' ? SAMPLE : LIST_SAMPLE; run(); } }, 'Sample'),
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { inTa.value = ''; run(); } }, 'Clear')),
        inTa, err.el, stats, colsEl),
      h('div', { class: 'dv-col' },
        head('SQL', copyButton(() => fullText, { class: 'btn btn-secondary btn-sm' }), downloadButton(() => fullText, () => `${(st.mode === 'in' ? 'in-list' : snakeCase(st.table || 'insert', new Set()))}.sql`, 'application/sql')),
        outTa, truncNote))));
  void kids;
  setMode('insert');
}
