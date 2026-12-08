import './_docs.css';
import './_docs2.css';
import { h, button, createStatus, errorMessage, download, dropzone, input, field } from '../../ui.js';
import { fileBar } from './_docs2-common.js';

let sqlP;
function getSql() {
  if (!sqlP) {
    sqlP = Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]).then(async ([m, w]) => {
      const init = m.default || m;
      return init({ locateFile: () => w.default });
    });
    sqlP.catch(() => { sqlP = null; });
  }
  return sqlP;
}

const q = (name) => `"${String(name).replace(/"/g, '""')}"`;
const PAGE = 100;
const MAX_RESULT_ROWS = 2000;

function cellNode(v) {
  if (v === null || v === undefined) return h('span', { class: 'd2-null' }, 'NULL');
  if (v instanceof Uint8Array) return h('span', { class: 'd2-null' }, `BLOB (${v.length.toLocaleString()} bytes)`);
  const s = String(v);
  return s.length > 200 ? `${s.slice(0, 200)}...` : s;
}
const csvVal = (v) => {
  if (v == null) return '';
  if (v instanceof Uint8Array) return `0x${Array.from(v.subarray(0, 1e6), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const jsonVal = (v) => (v instanceof Uint8Array ? { $blob_base64: btoa(String.fromCharCode(...v.subarray(0, 65536))) } : v);

async function exportRows(columns, rows, format, base) {
  if (format === 'csv') return download(new Blob([`﻿${[columns.map(csvVal).join(','), ...rows.map((r) => r.map(csvVal).join(','))].join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }), `${base}.csv`);
  if (format === 'json') return download(new Blob([JSON.stringify(rows.map((r) => Object.fromEntries(columns.map((c, i) => [c, jsonVal(r[i])]))), null, 2)], { type: 'application/json' }), `${base}.json`);
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([columns, ...rows.map((r) => r.map((v) => (v instanceof Uint8Array ? `BLOB (${v.length} bytes)` : typeof v === 'string' && v.length > 32767 ? v.slice(0, 32767) : v)))]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, base.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet1');
  download(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array', compression: true })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}.xlsx`);
}

function resultTable(columns, rows, { onSort, sortCol, sortDir } = {}) {
  return h('div', { class: 'table-wrap' },
    h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, columns.map((c, i) => h('th', onSort ? { style: { cursor: 'pointer' }, title: 'Sort', onclick: () => onSort(i) } : {}, String(c), sortCol === i ? (sortDir === 'DESC' ? ' ▼' : ' ▲') : '')))),
      h('tbody', {}, rows.map((r) => h('tr', {}, r.map((v) => h('td', {}, cellNode(v))))))));
}

export async function mount(root) {
  const status = createStatus();
  const wrap = h('div', { class: 'dx-wrap' });
  root.append(wrap);
  let db = null;
  let fileName = 'database.sqlite';
  let modified = false;

  const start = () => {
    if (db) { db.close(); db = null; }
    status.clear();
    wrap.replaceChildren(
      dropzone({ accept: '.db,.sqlite,.sqlite3,.db3,.s3db,.sl3,.gpkg,.mbtiles,application/vnd.sqlite3,application/x-sqlite3', label: 'Drop a SQLite database', hint: '.db, .sqlite, .sqlite3, .db3, also GeoPackage and MBTiles. Opened entirely in your browser.', onFiles: ([f]) => open(f) }),
      h('div', { class: 'run-row' }, button('Start with an empty database', () => open(null), { variant: 'ghost', iconName: 'Plus' })),
      status.el);
  };

  async function open(file) {
    wrap.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), file ? `Opening ${file.name}...` : 'Starting SQLite...'), status.el);
    try {
      const SQL = await getSql();
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const head = new TextDecoder().decode(bytes.subarray(0, 15));
        if (head !== 'SQLite format 3') throw new Error(`"${file.name}" is not a SQLite 3 database${bytes.length === 0 ? ' (the file is empty)' : ''}. Encrypted (SQLCipher) databases cannot be opened.`);
        db = new SQL.Database(bytes);
        db.exec('SELECT count(*) FROM sqlite_master');
        fileName = file.name;
      } else {
        db = new SQL.Database();
        fileName = 'database.sqlite';
      }
      modified = false;
      render(file);
    } catch (e) {
      console.warn(e);
      start();
      status.error(errorMessage(e));
    }
  }

  function objects() {
    const res = db.exec("SELECT name, type, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name");
    return res.length ? res[0].values.map(([name, type, sql]) => ({ name, type, sql })) : [];
  }

  function render(file) {
    const objs = objects();
    let current = objs[0] ? objs[0].name : null;
    let page = 0; let sortCol = null; let sortDir = 'ASC'; let filter = '';
    const list = h('ul', { class: 'd2-tables' });
    const main = h('div', { class: 'stack', style: { minWidth: 0 } });
    const tabs = h('div', { class: 'd2-tabs' });
    let tab = current ? 'browse' : 'sql';
    const dlBtn = button('Download database', () => {
      const data = db.export();
      const name = modified ? fileName.replace(/(\.[^.]+)?$/, (m) => `-edited${m || '.sqlite'}`) : fileName;
      download(new Blob([data], { type: 'application/vnd.sqlite3' }), name);
    }, { variant: 'secondary', iconName: 'Download' });
    const modNote = h('span', { class: 'muted small' });
    const markModified = () => { modified = true; modNote.textContent = 'Changed. Download to keep your edits.'; };

    const countOf = (o) => { if (o.type !== 'table') return 'view'; try { return `${db.exec(`SELECT count(*) FROM ${q(o.name)}`)[0].values[0][0].toLocaleString()} rows`; } catch { return '?'; } };
    const listHead = h('h3', {});
    const renderList = () => {
      const now = objects();
      listHead.textContent = `Tables & views (${now.length})`;
      list.replaceChildren(...(now.length ? now.map((o) => h('li', {}, h('button', { type: 'button', class: o.name === current ? 'active' : '', title: o.name, onclick: () => { current = o.name; page = 0; sortCol = null; filter = ''; tab = 'browse'; renderList(); renderMain(); } }, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, o.name), h('span', { class: 'd2-kind' }, countOf(o))))) : [h('li', { class: 'muted small' }, 'No tables yet')]));
    };
    const columnsOf = (name) => { try { return db.exec(`PRAGMA table_info(${q(name)})`)[0].values.map((r) => ({ name: r[1], type: r[2], notnull: r[3], dflt: r[4], pk: r[5] })); } catch { return []; } };

    const renderBrowse = () => {
      if (!current) { main.append(h('p', { class: 'muted' }, 'This database has no tables. Use the SQL tab to create one.')); return; }
      const cols = columnsOf(current);
      const where = filter && cols.length ? ` WHERE ${cols.map((c) => `CAST(${q(c.name)} AS TEXT) LIKE $f`).join(' OR ')}` : '';
      const params = filter ? { $f: `%${filter}%` } : {};
      let total = 0;
      try { const st = db.prepare(`SELECT count(*) FROM ${q(current)}${where}`); st.bind(params); st.step(); total = st.get()[0]; st.free(); } catch (e) { main.append(h('p', { class: 'dz-error' }, e.message)); return; }
      const order = sortCol != null && cols[sortCol] ? ` ORDER BY ${q(cols[sortCol].name)} ${sortDir}` : '';
      const stmt = db.prepare(`SELECT * FROM ${q(current)}${where}${order} LIMIT ${PAGE} OFFSET ${page * PAGE}`);
      stmt.bind(params);
      const rows = [];
      let names = stmt.getColumnNames();
      while (stmt.step()) rows.push(stmt.get());
      names = stmt.getColumnNames();
      stmt.free();
      const pages = Math.max(1, Math.ceil(total / PAGE));
      const search = input({ value: filter, placeholder: 'Filter rows (any column contains...)', 'aria-label': 'Filter rows', onkeydown: (e) => { if (e.key === 'Enter') { filter = e.target.value.trim(); page = 0; renderMain(); } } });
      main.append(
        h('div', { class: 'd2-pager' },
          h('strong', {}, current),
          h('span', {}, `${total.toLocaleString()} row${total === 1 ? '' : 's'}${filter ? ' match' : ''}`),
          h('span', { style: { flex: 1 } }),
          button('CSV', () => exportTable('csv'), { variant: 'ghost', iconName: 'Download' }),
          button('JSON', () => exportTable('json'), { variant: 'ghost', iconName: 'Download' }),
          button('Excel', () => exportTable('xlsx'), { variant: 'ghost', iconName: 'Download' })),
        search,
        rows.length ? resultTable(names, rows, { sortCol, sortDir, onSort: (i) => { if (sortCol === i) sortDir = sortDir === 'ASC' ? 'DESC' : 'ASC'; else { sortCol = i; sortDir = 'ASC'; } page = 0; renderMain(); } }) : h('p', { class: 'muted' }, filter ? 'No rows match.' : 'This table is empty.'),
        h('div', { class: 'd2-pager' },
          button('Previous', () => { page = Math.max(0, page - 1); renderMain(); }, { variant: 'ghost', iconName: 'ChevronLeft', disabled: page === 0 }),
          h('span', {}, `Page ${page + 1} of ${pages}`),
          button('Next', () => { page = Math.min(pages - 1, page + 1); renderMain(); }, { variant: 'ghost', iconName: 'ChevronRight', disabled: page >= pages - 1 })));
      async function exportTable(fmt) {
        try {
          const st = db.prepare(`SELECT * FROM ${q(current)}${where}${order}`);
          st.bind(params);
          const all = [];
          while (st.step()) all.push(st.get());
          const cn = st.getColumnNames();
          st.free();
          await exportRows(cn, all, fmt, current);
        } catch (e) { status.error(errorMessage(e)); }
      }
    };

    const renderSchema = () => {
      const all = db.exec("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'view' THEN 1 WHEN 'index' THEN 2 ELSE 3 END, name");
      const items = all.length ? all[0].values : [];
      if (!items.length) { main.append(h('p', { class: 'muted' }, 'The database is empty.')); return; }
      for (const [type, name, tbl, sql] of items) {
        const cols = type === 'table' ? columnsOf(name) : [];
        main.append(h('div', { class: 'stack' },
          h('div', { class: 'd2-pager' }, h('strong', {}, name), h('span', { class: 'd2-kind' }, type === 'index' ? `index on ${tbl}` : type)),
          cols.length ? resultTable(['Column', 'Type', 'Not null', 'Default', 'Primary key'], cols.map((c) => [c.name, c.type || '-', c.notnull ? 'yes' : '', c.dflt, c.pk ? `#${c.pk}` : ''])) : null,
          h('pre', { class: 'd2-schema' }, `${sql};`)));
      }
    };

    const editor = h('textarea', { class: 'textarea d2-editor', spellcheck: 'false', 'aria-label': 'SQL', placeholder: 'SELECT * FROM ...', value: current ? `SELECT * FROM ${q(current)} LIMIT 50;` : 'CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);\nINSERT INTO notes (title) VALUES (\'Hello\'), (\'World\');\nSELECT * FROM notes;' });
    const sqlOut = h('div', { class: 'stack' });
    const runSql = () => {
      sqlOut.replaceChildren();
      const sql = editor.value.trim();
      if (!sql) return;
      const t0 = performance.now();
      try {
        const changesBefore = db.exec('SELECT total_changes()')[0].values[0][0];
        const res = db.exec(sql);
        const ms = (performance.now() - t0).toFixed(1);
        const changes = db.exec('SELECT total_changes()')[0].values[0][0] - changesBefore;
        const ddl = /\b(create|drop|alter)\b/i.test(sql);
        if (changes > 0 || ddl) { markModified(); renderList(); }
        sqlOut.append(h('p', { class: 'note' }, `Done in ${ms} ms.${changes > 0 ? ` ${changes.toLocaleString()} row${changes === 1 ? '' : 's'} changed.` : ''}${res.length > 1 ? ` ${res.length} result sets.` : ''}`));
        res.forEach((r, i) => {
          const shown = r.values.slice(0, MAX_RESULT_ROWS);
          sqlOut.append(h('div', { class: 'stack' },
            h('div', { class: 'd2-pager' }, h('strong', {}, res.length > 1 ? `Result ${i + 1}` : 'Result'), h('span', {}, `${r.values.length.toLocaleString()} row${r.values.length === 1 ? '' : 's'}${r.values.length > MAX_RESULT_ROWS ? ` (first ${MAX_RESULT_ROWS} shown)` : ''}`), h('span', { style: { flex: 1 } }),
              button('CSV', () => exportRows(r.columns, r.values, 'csv', 'query-result'), { variant: 'ghost', iconName: 'Download' }),
              button('JSON', () => exportRows(r.columns, r.values, 'json', 'query-result'), { variant: 'ghost', iconName: 'Download' }),
              button('Excel', () => exportRows(r.columns, r.values, 'xlsx', 'query-result'), { variant: 'ghost', iconName: 'Download' })),
            resultTable(r.columns, shown)));
        });
        if (!res.length && !changes && !ddl) sqlOut.append(h('p', { class: 'muted small' }, 'The statement returned no rows.'));
      } catch (e) {
        sqlOut.append(h('div', { class: 'dz-error', role: 'alert' }, `SQL error: ${e.message}`));
      }
    };
    editor.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runSql(); } });
    const renderSql = () => {
      main.append(
        field('SQL', editor, 'Run several statements separated by ;. Press Ctrl/⌘ + Enter to run. Changes stay in memory until you download the database.'),
        h('div', { class: 'run-row' }, button('Run SQL', runSql, { iconName: 'Play' })),
        sqlOut);
    };

    const renderMain = () => {
      main.replaceChildren();
      tabs.replaceChildren(...[['browse', 'Browse'], ['schema', 'Schema'], ['sql', 'SQL']].map(([k, label]) => h('button', { type: 'button', class: `d2-tab${tab === k ? ' active' : ''}`, onclick: () => { tab = k; renderMain(); } }, label)));
      main.append(tabs);
      try {
        if (tab === 'browse') renderBrowse(); else if (tab === 'schema') renderSchema(); else renderSql();
      } catch (e) { main.append(h('p', { class: 'dz-error' }, errorMessage(e))); }
    };

    renderList();
    renderMain();
    const info = (() => { try { const v = db.exec('PRAGMA user_version; PRAGMA page_size; PRAGMA page_count; PRAGMA encoding;').map((r) => r.values[0][0]); return `SQLite · ${v[3]} · ${(v[1] * v[2]).toLocaleString()} bytes in ${v[2].toLocaleString()} pages`; } catch { return ''; } })();
    wrap.replaceChildren(
      file ? fileBar(file, start, [dlBtn]) : h('div', { class: 'dx-bar' }, h('div', { class: 'dx-bar-left' }, h('strong', {}, 'New database')), h('div', { class: 'dx-bar-right' }, dlBtn, button('Open a file instead', start, { variant: 'ghost', iconName: 'RefreshCw' }))),
      h('div', { class: 'd2-pager' }, h('span', { class: 'muted small' }, info), modNote),
      h('div', { class: 'd2-sql' },
        h('div', { class: 'd2-panel' }, listHead, list),
        h('div', { class: 'd2-panel', style: { minWidth: 0 } }, main)),
      status.el);
  }

  start();
  return () => { if (db) { db.close(); db = null; } };
}
