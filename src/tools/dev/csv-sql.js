import { h, button, field, checkbox, formatBytes, download, dropzone, tick, segmented } from '../../ui.js';
import { card, muted, errorBox, grid, textarea, kids } from './_dev2-common.js';
import { readTables, typeRows, sqlIdent, csvEscape } from './_dev2-tables.js';

const KEYWORDS = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'JOIN', 'LEFT JOIN', 'INNER JOIN', 'CROSS JOIN', 'ON', 'AS', 'AND', 'OR', 'NOT', 'IN', 'IS NULL', 'IS NOT NULL',
  'LIKE', 'BETWEEN', 'DISTINCT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'ROUND', 'LOWER', 'UPPER', 'LENGTH', 'SUBSTR', 'REPLACE', 'TRIM', 'COALESCE', 'CAST', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'UNION', 'UNION ALL', 'WITH', 'DESC', 'ASC', 'STRFTIME', 'DATE', 'GROUP_CONCAT', 'INSERT INTO', 'UPDATE', 'DELETE FROM', 'CREATE TABLE', 'OVER', 'PARTITION BY', 'ROW_NUMBER', 'RANK', 'NULLIF', 'IFNULL', 'TOTAL', 'printf', 'json_extract'];
const MAX_SHOW = 1000;

let sqlP;
async function getSQL() {
  if (!sqlP) {
    sqlP = Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]).then(([m, w]) => (m.default || m)({ locateFile: () => w.default }));
    sqlP.catch(() => { sqlP = null; });
  }
  return sqlP;
}

export async function mount(root) {
  const SQL = await getSQL();
  let db = new SQL.Database();
  const tables = []; // {name, columns, rows, file}
  const taken = new Set();
  let result = null; // {columns, values}
  const err = errorBox();
  const status = muted('');
  const listEl = h('div', { class: 'd2-tables' });
  const outEl = h('div', { class: 'd2-stack' });
  const header = { on: true };

  const editor = textarea({ class: 'textarea dv-ta-sm', 'aria-label': 'SQL query', spellcheck: 'false', placeholder: 'SELECT * FROM my_table LIMIT 100', autocomplete: 'off' });
  const ac = h('div', { class: 'd2-ac', hidden: true, role: 'listbox' });
  const edWrap = h('div', { class: 'd2-editor' }, editor, ac);

  async function addFiles(files) {
    err.clear();
    for (const f of files) {
      try {
        status.textContent = `Reading ${f.name} (${formatBytes(f.size)})...`; await tick();
        const raws = await readTables(f);
        for (const raw of raws) {
          const t = typeRows(raw.rows, { header: header.on });
          const name = sqlIdent(raw.name, taken);
          const cols = t.columns.map((c) => `"${c.name}" ${c.type}`).join(', ');
          db.run(`CREATE TABLE "${name}" (${cols})`);
          const stmt = db.prepare(`INSERT INTO "${name}" VALUES (${t.columns.map(() => '?').join(',')})`);
          db.run('BEGIN');
          for (let i = 0; i < t.rows.length; i++) {
            stmt.run(t.rows[i]);
            if (i % 25000 === 24999) { status.textContent = `Loading ${name}: ${(i + 1).toLocaleString()} / ${t.rows.length.toLocaleString()} rows...`; await tick(); }
          }
          db.run('COMMIT'); stmt.free();
          tables.push({ name, columns: t.columns, count: t.rows.length, file: f.name });
        }
      } catch (e) { try { db.run('ROLLBACK'); } catch { /* none open */ } err.show(`${f.name}: ${e.message}`); }
    }
    status.textContent = '';
    renderTables();
    if (!editor.value.trim() && tables.length) { editor.value = `SELECT *\nFROM ${tables[0].name}\nLIMIT 100;`; run(); }
  }
  function renderTables() {
    listEl.replaceChildren(...(tables.length ? tables.map((t) => h('details', { class: 'd2-table-item', open: tables.length <= 3 },
      h('summary', {}, `${t.name}  `, h('span', { class: 'dv-muted' }, `${t.count.toLocaleString()} rows · ${t.columns.length} columns · from ${t.file}`)),
      h('ul', {}, t.columns.map((c) => h('li', { title: 'Click to insert', style: { cursor: 'pointer' }, onclick: () => insert(c.name) }, `${c.name} `, h('small', {}, c.type.toLowerCase())))),
      h('div', { class: 'd2-row' }, button('Preview', () => { editor.value = `SELECT * FROM ${t.name} LIMIT 100;`; run(); }, { variant: 'ghost' }),
        button('Remove', () => { db.run(`DROP TABLE IF EXISTS "${t.name}"`); tables.splice(tables.indexOf(t), 1); taken.delete(t.name); renderTables(); }, { variant: 'ghost' }))))
      : [muted('No tables yet. Add CSV, TSV, Excel, JSON or NDJSON files above: each file (or sheet) becomes a table you can query.')]));
  }
  function insert(text) {
    const a = editor.selectionStart; const b = editor.selectionEnd;
    editor.setRangeText(text, a, b, 'end'); editor.focus();
  }
  function run() {
    const q = editor.value.trim();
    err.clear(); hideAc();
    if (!q) return;
    const t0 = performance.now();
    try {
      const res = db.exec(q);
      const ms = performance.now() - t0;
      const last = res[res.length - 1];
      result = last ? { columns: last.columns, values: last.values } : null;
      const changes = db.getRowsModified();
      if (!last) { outEl.replaceChildren(muted(`Done in ${ms.toFixed(1)} ms.${changes ? ` ${changes.toLocaleString()} rows changed.` : ''}`)); refreshSchema(); return; }
      outEl.replaceChildren(...kids(
        h('div', { class: 'd2-row' }, h('span', { class: 'dv-ok' }, `${last.values.length.toLocaleString()} row${last.values.length === 1 ? '' : 's'} · ${last.columns.length} column${last.columns.length === 1 ? '' : 's'} · ${ms.toFixed(1)} ms`),
          h('span', { class: 'd2-grow' }), button('CSV', () => exportAs('csv'), { variant: 'secondary', iconName: 'Download' }), button('Excel', () => exportAs('xlsx'), { variant: 'secondary', iconName: 'Download' }), button('JSON', () => exportAs('json'), { variant: 'secondary', iconName: 'Download' })),
        last.values.length > MAX_SHOW ? muted(`Showing the first ${MAX_SHOW.toLocaleString()} rows. Downloads include all ${last.values.length.toLocaleString()}.`) : null,
        grid(last.columns, last.values, { max: MAX_SHOW })));
    } catch (e) { result = null; outEl.replaceChildren(); err.show(`SQL error: ${e.message}`); }
  }
  function refreshSchema() {
    // Pick up tables created or dropped by the user's own SQL.
    const res = db.exec("SELECT name FROM sqlite_master WHERE type IN ('table','view') ORDER BY rowid");
    const names = res.length ? res[0].values.map((r) => r[0]) : [];
    for (const n of names) if (!tables.some((t) => t.name === n)) {
      const cols = db.exec(`PRAGMA table_info("${n.replace(/"/g, '""')}")`)[0];
      const count = db.exec(`SELECT COUNT(*) FROM "${n.replace(/"/g, '""')}"`)[0].values[0][0];
      tables.push({ name: n, columns: cols ? cols.values.map((r) => ({ name: r[1], type: r[2] || 'ANY' })) : [], count, file: 'your query' }); taken.add(n);
    }
    for (const t of [...tables]) if (!names.includes(t.name)) tables.splice(tables.indexOf(t), 1);
    renderTables();
  }
  async function exportAs(kind) {
    if (!result) return;
    const { columns, values } = result;
    if (kind === 'csv') download(new Blob([`﻿${[columns.map(csvEscape).join(','), ...values.map((r) => r.map(csvEscape).join(','))].join('\r\n')}\r\n`], { type: 'text/csv' }), 'query-result.csv');
    else if (kind === 'json') download(new Blob([JSON.stringify(values.map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] instanceof Uint8Array ? `[${r[i].length} bytes]` : r[i]]))), null, 2)], { type: 'application/json' }), 'query-result.json');
    else {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.aoa_to_sheet([columns, ...values.map((r) => r.map((v) => (v instanceof Uint8Array ? `[${v.length} bytes]` : v)))]);
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Result');
      download(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'query-result.xlsx');
    }
  }

  // ---- autocomplete ----
  let items = []; let on = 0;
  function hideAc() { ac.hidden = true; items = []; }
  function wordBefore() { const v = editor.value.slice(0, editor.selectionStart); const m = /([A-Za-z_][\w]*)(\.)?([A-Za-z_]\w*)?$/.exec(v); return m; }
  function suggest() {
    const m = wordBefore();
    if (!m) { hideAc(); return; }
    let cands;
    let prefix;
    if (m[2]) { // table.col
      const t = tables.find((x) => x.name.toLowerCase() === m[1].toLowerCase());
      prefix = (m[3] || '').toLowerCase();
      cands = t ? t.columns.map((c) => [c.name, c.type.toLowerCase()]) : [];
    } else {
      prefix = m[1].toLowerCase();
      if (prefix.length < 1) { hideAc(); return; }
      cands = [...tables.map((t) => [t.name, 'table']), ...tables.flatMap((t) => t.columns.map((c) => [c.name, t.name])), ...KEYWORDS.map((k) => [k, 'keyword'])];
    }
    const seen = new Set();
    items = cands.filter(([n]) => n.toLowerCase().startsWith(prefix) && n.toLowerCase() !== prefix && !seen.has(n) && seen.add(n)).slice(0, 12);
    if (!items.length) { hideAc(); return; }
    on = 0;
    ac.replaceChildren(...items.map(([n, k], i) => h('div', { class: i === on ? 'on' : '', role: 'option', onmousedown: (e) => { e.preventDefault(); accept(i); } }, n, h('small', {}, k))));
    ac.hidden = false;
    // place under the caret's line
    const lines = editor.value.slice(0, editor.selectionStart).split('\n').length;
    ac.style.left = '12px'; ac.style.top = `${Math.min(editor.clientHeight, 14 + lines * 20) - editor.scrollTop}px`;
  }
  function accept(i) {
    const m = wordBefore(); const [name] = items[i];
    const len = m[2] ? (m[3] || '').length : m[1].length;
    const pos = editor.selectionStart;
    editor.setRangeText(name, pos - len, pos, 'end'); hideAc(); editor.focus();
  }
  editor.addEventListener('input', suggest);
  editor.addEventListener('blur', () => setTimeout(hideAc, 100));
  editor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); return; }
    if (ac.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; [...ac.children].forEach((c, i) => c.classList.toggle('on', i === on)); return; }
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); accept(on); return; }
    if (e.key === 'Escape') { e.preventDefault(); hideAc(); }
  });

  const dz = dropzone({ accept: '.csv,.tsv,.txt,.json,.ndjson,.jsonl,.geojson,.xlsx,.xlsm,.xlsb,.xls,.ods', multiple: true, label: 'Add CSV, Excel or JSON files', hint: 'Each file or sheet becomes a table. Add several to JOIN them.', onFiles: addFiles, compact: true });
  root.append(h('div', { class: 'd2-stack' },
    card(dz, checkbox('First row is a header', true, (v) => { header.on = v; }), status, listEl),
    card(h('div', { class: 'd2-row' }, h('h3', { class: 'd2-grow' }, 'SQL'), muted('SQLite dialect · Ctrl/⌘ + Enter to run · Tab to autocomplete')),
      edWrap, h('div', { class: 'd2-row' }, button('Run query', run, { iconName: 'Play' }), button('Reset database', () => { db.close(); db = new SQL.Database(); tables.length = 0; taken.clear(); renderTables(); outEl.replaceChildren(); }, { variant: 'ghost', iconName: 'RotateCcw' }))),
    err.el, outEl));
  renderTables();
  void kids; void segmented; void field;
  return () => { try { db.close(); } catch { /* closed */ } };
}
