// Email List Cleaner: parse, validate, de-duplicate and tidy email addresses. Offline: it checks format and known
// patterns only, never contacts mail servers.
import { h, field, checkbox, button, extOf, formatBytes } from '../../ui.js';
import { card, debounce, downloadText, copyButton, toCsv, note, fmt, kids } from './_email-common.js';
import { parseList, classify, counts, STATUSES, STATUS_LABEL } from './_email-validate.js';

const SAMPLE = `Alice Brown <alice@example.com>, bob.smith@example.org; "Carol Jones" <carol@company.co.uk>
ALICE@example.com
dave@gmial.com
erin@hotmial.con
info@acme-widgets.com
temp1@mailinator.com
frank..lee@example.com
grace@example
heidi.example.com
Smith, John <john.smith@example.com>
ivan@yaho.com`;
const SHOW = 1000;

/** Read a csv / txt / xlsx file into rows of cells. */
async function readRows(file) {
  const ext = extOf(file.name);
  if (ext === 'txt') return { text: await file.text() };
  const XLSX = await import('xlsx');
  const wb = ext === 'csv' ? XLSX.read(await file.text(), { type: 'string', raw: true }) : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: false }).map((r) => r.map((c) => String(c ?? '')));
  return { rows };
}
const colName = (i) => { let s = ''; i += 1; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

export async function mount(root) {
  const o = { lowerLocal: false, gmail: false, includeRole: true, includeDisposable: false };
  const fixes = new Map(); // original input → corrected input
  let results = []; let filter = 'all'; let fileRows = null;

  const ta = h('textarea', { class: 'textarea tx-ta', spellcheck: 'false', placeholder: 'Paste addresses here: one per line, or separated by commas or semicolons. "Name <name@example.com>" is fine too.', 'aria-label': 'Email addresses', oninput: () => { fileRows = null; colBox.hidden = true; later(); } });
  const fileInfo = h('div', { class: 'tx-stats' });
  const colSel = h('select', { class: 'input', 'aria-label': 'Column', onchange: () => useColumn() });
  const colBox = h('div', { class: 'dv-opts', hidden: true }, field('Column with the addresses', colSel));
  const fileIn = h('input', { type: 'file', accept: '.csv,.txt,.xlsx,text/csv,text/plain', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); } });

  async function openFile(f) {
    try {
      const r = await readRows(f);
      fileInfo.textContent = `${f.name} · ${formatBytes(f.size)}`;
      if (r.text != null) { fileRows = null; colBox.hidden = true; ta.value = r.text; run(); return; }
      fileRows = r.rows;
      const width = Math.max(0, ...fileRows.map((x) => x.length));
      const header = fileRows.length > 1 && !fileRows[0].some((c) => c.includes('@')) && fileRows.slice(1).some((row) => row.some((c) => c.includes('@')));
      fileRows.header = header;
      const atCount = Array.from({ length: width }, (_, i) => fileRows.filter((row) => (row[i] || '').includes('@')).length);
      const best = atCount.indexOf(Math.max(...atCount));
      colSel.replaceChildren(h('option', { value: 'all' }, 'All columns'), ...Array.from({ length: width }, (_, i) => h('option', { value: i, selected: i === best }, `Column ${colName(i)}${header && fileRows[0][i] ? `: ${fileRows[0][i]}` : ''}${atCount[i] ? ` (${atCount[i]} with @)` : ''}`)));
      colBox.hidden = width < 2;
      useColumn();
    } catch (e) { fileInfo.textContent = `Could not read ${f.name}: ${e.message || e}`; }
  }
  function useColumn() {
    if (!fileRows) return;
    const body = fileRows.header ? fileRows.slice(1) : fileRows;
    const c = colSel.value;
    ta.value = body.map((row) => (c === 'all' || c === '' ? row.filter(Boolean).join(', ') : row[+c] || '')).filter((x) => x.trim()).join('\n');
    run();
  }

  const summary = h('div', { class: 'em-summary' });
  const chips = h('div', { class: 'em-filters', role: 'radiogroup', 'aria-label': 'Show' });
  const tableBox = h('div');
  const status = h('div', { class: 'tx-msg', role: 'status' });
  const fixAllBtn = button('Apply all suggested fixes', () => { results.filter((r) => r.status === 'typo').forEach((r) => fixes.set(r.input, r.suggestion)); run(); }, { variant: 'secondary', iconName: 'Wand2', 'data-action': 'fix-all' });

  const clean = () => results.filter((r) => r.status === 'valid' || (o.includeRole && r.status === 'role') || (o.includeDisposable && r.status === 'disposable'));
  const exportsRow = h('div', { class: 'em-actions' },
    copyButton(() => clean().map((r) => r.email).join('\n'), { label: 'Copy clean list', variant: 'primary', 'data-action': 'copy-clean' }),
    button('Clean list (.txt)', () => { const c = clean(); if (c.length) downloadText(`${c.map((r) => r.email).join('\n')}\n`, 'clean-emails.txt'); }, { variant: 'secondary', iconName: 'Download', 'data-action': 'clean-txt' }),
    button('Clean list (.csv)', () => { const c = clean(); if (!c.length) return; const names = c.some((r) => r.name); downloadText(toCsv([names ? ['email', 'name'] : ['email'], ...c.map((r) => (names ? [r.email, r.name] : [r.email]))]), 'clean-emails.csv', 'text/csv'); }, { variant: 'secondary', iconName: 'Download', 'data-action': 'clean-csv' }),
    button('Invalid (.txt)', () => { const b = results.filter((r) => r.status === 'invalid'); if (b.length) downloadText(`${b.map((r) => r.input).join('\n')}\n`, 'invalid-emails.txt'); }, { variant: 'ghost', iconName: 'Download', 'data-action': 'invalid-txt' }),
    button('Full report (.csv)', () => { if (!results.length) return; downloadText(toCsv([['line', 'input', 'email', 'status', 'reason', 'suggestion', 'role_account', 'disposable', 'duplicate_of'], ...results.map((r) => [r.n, r.raw, r.email, r.status, r.reason, r.suggestion, r.role ? 'yes' : 'no', r.disposable ? 'yes' : 'no', r.dupOf || ''])]), 'email-list-report.csv', 'text/csv'); }, { variant: 'ghost', iconName: 'Download', 'data-action': 'report-csv' }));
  const resultsCard = card(h('div', { class: 'dv-head' }, h('h3', {}, 'Results')), status, summary, chips, tableBox, h('div', { class: 'em-row' }, fixAllBtn), exportsRow);
  resultsCard.hidden = true;

  function run() {
    const { entries, skipped } = parseList(ta.value);
    for (const e of entries) if (fixes.has(e.input)) { e.fixedFrom = e.input; e.input = fixes.get(e.input); }
    results = classify(entries, o);
    results.forEach((r, i) => { if (entries[i].fixedFrom && r.status !== 'invalid') r.reason = kids(r.reason, `Corrected from ${entries[i].fixedFrom}`).join('. '); });
    resultsCard.hidden = !results.length && !skipped.length;
    const c = counts(results);
    const cl = clean().length;
    status.textContent = results.length ? `${fmt(results.length)} address${results.length === 1 ? '' : 'es'} found, ${fmt(cl)} in the clean list.${skipped.length ? ` ${fmt(skipped.length)} piece${skipped.length === 1 ? '' : 's'} of text without an address skipped (${skipped.slice(0, 3).map((s) => `"${s.length > 30 ? `${s.slice(0, 30)}...` : s}"`).join(', ')}${skipped.length > 3 ? ', ...' : ''}).` : ''}` : 'No addresses found yet.';
    summary.replaceChildren(...[['Total', results.length], ['Clean list', cl], ...STATUSES.map((s) => [STATUS_LABEL[s], c[s]])].map(([l, v]) => h('div', { class: 'em-stat' }, h('div', { class: 'em-stat-v' }, fmt(v)), h('div', { class: 'em-stat-l' }, l))));
    if (filter !== 'all' && !c[filter]) filter = 'all';
    chips.replaceChildren(...[['all', 'All', results.length], ...STATUSES.map((s) => [s, STATUS_LABEL[s], c[s]])].filter(([k, , n]) => k === 'all' || n).map(([k, l, n]) =>
      h('button', { type: 'button', class: `em-chip${filter === k ? ' active' : ''}`, role: 'radio', 'aria-checked': String(filter === k), 'data-filter': k, onclick: () => { filter = k; run(); } }, l, h('b', {}, fmt(n)))));
    fixAllBtn.hidden = !c.typo;
    fixAllBtn.lastChild.textContent = `Apply all suggested fixes (${c.typo})`;
    renderTable();
  }
  function renderTable() {
    const rows = results.filter((r) => filter === 'all' || r.status === filter);
    const shown = rows.slice(0, SHOW);
    tableBox.replaceChildren(...kids(rows.length ? h('div', { class: 'em-table-wrap' }, h('table', { class: 'em-table' },
      h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Address'), h('th', {}, 'Status'), h('th', {}, 'Details'))),
      h('tbody', {}, shown.map((r) => h('tr', { 'data-status': r.status, 'data-n': r.n },
        h('td', { class: 'num' }, r.n), h('td', { class: 'mono' }, r.email || r.input, r.name ? h('div', { class: 'em-muted', style: { fontFamily: 'var(--font)' } }, r.name) : null),
        h('td', {}, h('span', { class: `em-st ${r.status}` }, STATUS_LABEL[r.status])),
        h('td', { class: 'wrap' }, r.reason, r.suggestion ? h('div', { class: 'em-row', style: { marginTop: '4px' } }, h('span', {}, 'Suggested: ', h('b', { class: 'em-mono' }, r.suggestion)),
          button('Fix', () => { fixes.set(r.input, r.suggestion); run(); }, { variant: 'secondary', class: 'btn btn-secondary btn-sm', 'data-action': 'fix' })) : null)))))) : null,
    rows.length > SHOW ? h('div', { class: 'em-muted' }, `Showing the first ${fmt(SHOW)} of ${fmt(rows.length)}. Downloads include everything.`) : null));
  }
  const later = debounce(run, 250);

  root.append(h('div', { class: 'em' },
    card(h('div', { class: 'dv-head' }, h('h3', {}, 'Your list'),
      h('span', {}, button('Open file', () => fileIn.click(), { variant: 'ghost', iconName: 'FolderOpen' }), fileIn),
      button('Sample', () => { fileRows = null; colBox.hidden = true; fixes.clear(); ta.value = SAMPLE; run(); }, { variant: 'ghost', iconName: 'Sparkles' }),
      button('Clear', () => { fileRows = null; colBox.hidden = true; fixes.clear(); ta.value = ''; fileInfo.textContent = ''; run(); }, { variant: 'ghost', iconName: 'Eraser' })),
    ta, fileInfo, colBox,
    h('div', { class: 'dv-opts' },
      checkbox('Lowercase the part before the @', o.lowerLocal, (v) => { o.lowerLocal = v; run(); }),
      checkbox('Treat Gmail dots and +tags as the same address', o.gmail, (v) => { o.gmail = v; run(); })),
    h('div', { class: 'dv-opts' }, h('span', { class: 'em-sub' }, 'Clean list includes:'),
      checkbox('Role accounts (info@, sales@...)', o.includeRole, (v) => { o.includeRole = v; run(); }),
      checkbox('Disposable addresses', o.includeDisposable, (v) => { o.includeDisposable = v; run(); })),
    note('Duplicates are compared ignoring upper and lower case. Domains are always lowercased. This tool checks the format and known patterns only: whether a mailbox really exists cannot be checked without contacting mail servers, which this tool never does.')),
    resultsCard));
  // Drag a file straight onto the text box.
  ta.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); ta.classList.add('drag'); } });
  ta.addEventListener('dragleave', () => ta.classList.remove('drag'));
  ta.addEventListener('drop', (e) => { ta.classList.remove('drag'); const f = e.dataTransfer?.files[0]; if (f) { e.preventDefault(); openFile(f); } });
  run();
}
