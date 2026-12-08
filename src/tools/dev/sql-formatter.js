import { h, field, select, segmented, checkbox } from '../../ui.js';
import { codeInput, codeOutput, card, errorBox, utf8Size, formatBytes, muted } from './_dev2-common.js';

const SAMPLE = `select u.id, u.name, count(o.id) as orders, sum(o.total) total from users u left join orders o on o.user_id = u.id and o.status in ('paid','shipped') where u.created_at >= '2026-01-01' and (u.country = 'IN' or u.country = 'US') group by u.id, u.name having count(o.id) > 3 order by total desc limit 20; -- top customers
insert into audit(user_id, action) values (1, 'it''s done');`;
const DIALECTS = [['sql', 'Standard SQL'], ['mysql', 'MySQL'], ['mariadb', 'MariaDB'], ['postgresql', 'PostgreSQL'], ['sqlite', 'SQLite'], ['transactsql', 'SQL Server (T-SQL)'], ['plsql', 'Oracle PL/SQL'],
  ['bigquery', 'BigQuery'], ['snowflake', 'Snowflake'], ['redshift', 'Amazon Redshift'], ['spark', 'Spark SQL'], ['hive', 'Hive'], ['trino', 'Trino / Presto'], ['db2', 'IBM DB2'], ['clickhouse', 'ClickHouse'], ['duckdb', 'DuckDB'], ['tidb', 'TiDB'], ['singlestoredb', 'SingleStore'], ['n1ql', 'Couchbase N1QL']];

/** Minify SQL: drop comments and collapse whitespace, leaving strings, quoted identifiers and dollar-quoted bodies untouched. */
export function minifySQL(sql) {
  let out = ''; let i = 0; const n = sql.length; let space = false;
  const push = (s) => { if (space && out && !/[(,;]$/.test(out) && !/^[(),;]/.test(s)) out += ' '; space = false; out += s; };
  while (i < n) {
    const c = sql[i];
    if (c === '-' && sql[i + 1] === '-') { while (i < n && sql[i] !== '\n') i++; space = true; continue; }
    if (c === '#' && (i === 0 || /\s/.test(sql[i - 1]))) { const nl = sql.indexOf('\n', i); const line = sql.slice(i, nl < 0 ? n : nl); if (/^#\s/.test(line) || line === '#') { i += line.length; space = true; continue; } }
    if (c === '/' && sql[i + 1] === '*') { const e = sql.indexOf('*/', i + 2); const stop = e < 0 ? n : e + 2; if (sql[i + 2] === '+' || sql[i + 2] === '!') push(sql.slice(i, stop)); else space = true; i = stop; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < n) { if (sql[j] === '\\' && c !== '`' && j + 1 < n) { j += 2; continue; } if (sql[j] === c) { if (sql[j + 1] === c) { j += 2; continue; } break; } j++; }
      push(sql.slice(i, Math.min(n, j + 1))); i = j + 1; continue;
    }
    if (c === '[') { const m = /^\[[^\]\n]*\]/.exec(sql.slice(i)); if (m && /^\[[A-Za-z_ #@$][^\]]*\]$/.test(m[0])) { push(m[0]); i += m[0].length; continue; } }
    if (c === '$') { const m = /^\$([A-Za-z_]\w*)?\$/.exec(sql.slice(i)); if (m) { const e = sql.indexOf(m[0], i + m[0].length); const stop = e < 0 ? n : e + m[0].length; push(sql.slice(i, stop)); i = stop; continue; } }
    if (/\s/.test(c)) { space = true; i++; continue; }
    let j = i + 1;
    if (/[\w$@]/.test(c)) while (j < n && /[\w$@.]/.test(sql[j])) j++;
    push(sql.slice(i, j)); i = j;
  }
  return out.trim();
}

export async function mount(root) {
  const { format } = await import('sql-formatter');
  const st = { language: 'sql', keywordCase: 'upper', indent: '2', mode: 'format', dense: false, commaStart: false };
  const err = errorBox();
  const sizes = muted('');
  const out = codeOutput({ label: 'Result', getName: () => (st.mode === 'minify' ? 'query.min.sql' : 'query.sql'), type: 'application/sql' });
  const inp = codeInput({ label: 'SQL', accept: '.sql,.txt,text/plain', sample: SAMPLE, onInput: run, placeholder: 'Paste SQL here...' });
  function run() {
    const src = inp.get();
    err.clear();
    if (!src.trim()) { out.set(''); sizes.textContent = ''; return; }
    try {
      let res;
      if (st.mode === 'minify') res = minifySQL(src);
      else res = format(src, { language: st.language, keywordCase: st.keywordCase, dataTypeCase: st.keywordCase === 'preserve' ? 'preserve' : st.keywordCase, functionCase: 'preserve',
        tabWidth: st.indent === 'tab' ? 2 : Number(st.indent), useTabs: st.indent === 'tab', denseOperators: st.dense, linesBetweenQueries: 1 });
      out.set(res);
      sizes.textContent = `${formatBytes(utf8Size(src))} → ${formatBytes(utf8Size(res))} · ${res.split('\n').length} lines`;
    } catch (e) {
      out.set('');
      err.show(`This SQL could not be parsed as ${DIALECTS.find((d) => d[0] === st.language)[1]}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`);
    }
  }
  root.append(h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-fields' },
      field('Action', segmented([['format', 'Format'], ['minify', 'Minify']], st.mode, (v) => { st.mode = v; run(); })),
      field('Dialect', select(DIALECTS, st.language, (v) => { st.language = v; run(); })),
      field('Keywords', select([['upper', 'UPPERCASE'], ['lower', 'lowercase'], ['preserve', 'Keep as written']], st.keywordCase, (v) => { st.keywordCase = v; run(); })),
      field('Indent', select([['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']], st.indent, (v) => { st.indent = v; run(); }))),
    checkbox('Compact operators (a=b instead of a = b)', st.dense, (v) => { st.dense = v; run(); })),
    h('div', { class: 'dv-split' }, inp.el, h('div', { class: 'dv-col' }, out.el, sizes, err.el))));
  inp.set(SAMPLE);
}
