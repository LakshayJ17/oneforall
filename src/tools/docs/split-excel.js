import './_docs.css';
import './_docs2.css';
import { h, field, segmented, checkbox, select, numberInput, simpleTool, uniqueNamer } from '../../ui.js';
import { getXLSX, readWorkbook, safeSheetName, SHEET_ACCEPT, sheetDims } from './_docs-sheet.js';

const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet', csv: 'text/csv;charset=utf-8' };
const safeFile = (s) => String(s).replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'part';

export async function mount(root) {
  const XLSX = await getXLSX();
  let wb = null;
  simpleTool(root, {
    accept: SHEET_ACCEPT,
    multiple: false,
    dropLabel: 'Drop an Excel, ODS or CSV file to split',
    dropHint: 'Split by sheet, every N rows (header repeated), or by the values of a column.',
    defaults: { mode: 'sheets', sheet: 0, rows: 1000, header: true, column: 0, format: 'xlsx' },
    describe: () => (wb ? `${wb.SheetNames.length} sheet${wb.SheetNames.length > 1 ? 's' : ''}` : ''),
    onFiles: async (state) => {
      wb = null;
      wb = await readWorkbook(state.files[0]);
      state.opts.sheet = 0;
      state.opts.column = 0;
    },
    options: (state) => {
      const o = state.opts;
      if (!wb) return null;
      const sheetBox = field('Sheet', select(wb.SheetNames.map((n, i) => [i, n]), o.sheet, (v) => { o.sheet = +v; o.column = 0; colBox.replaceChildren(colField()); }));
      const headerRow = () => {
        const ws = wb.Sheets[wb.SheetNames[o.sheet]];
        if (!ws) return [];
        return (XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' })[0] || []).map((v, i) => [i, `${XLSX.utils.encode_col(i)}: ${String(v).slice(0, 40) || '(empty)'}`]);
      };
      const colField = () => field('Split by the values in column', select(headerRow(), o.column, (v) => { o.column = +v; }));
      const colBox = h('div', {}, colField());
      const rowsBox = h('div', { class: 'stack' }, field('Rows per file', numberInput(o.rows, { min: 1, max: 1048575, onChange: (v) => { o.rows = Math.max(1, Math.floor(+v || 1)); } })));
      const byColBox = colBox;
      const headerChk = checkbox('First row is a header (repeat it in every file)', o.header, (v) => { o.header = v; });
      const show = () => {
        sheetBox.hidden = o.mode === 'sheets';
        rowsBox.hidden = o.mode !== 'rows';
        byColBox.hidden = o.mode !== 'column';
        headerChk.hidden = o.mode === 'sheets';
      };
      const box = h('div', { class: 'stack' },
        field('Split', segmented([['sheets', 'One file per sheet'], ['rows', 'Every N rows'], ['column', 'By column value']], o.mode, (v) => { o.mode = v; show(); })),
        sheetBox, rowsBox, byColBox, headerChk,
        field('Save each part as', segmented([['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV'], ['ods', 'ODS']], o.format, (v) => { o.format = v; })),
        h('p', { class: 'muted small' }, `Sheets: ${wb.SheetNames.join(', ')}`));
      show();
      return box;
    },
    actionLabel: 'Split',
    run: async (state, status) => {
      const o = state.opts;
      const file = state.files[0];
      const base = safeFile(file.name.replace(/\.[^.]+$/, ''));
      const uniq = uniqueNamer();
      const items = [];
      const write = (ws, sheetName, label) => {
        let blob;
        if (o.format === 'csv') blob = new Blob(['﻿' + XLSX.utils.sheet_to_csv(ws, { blankrows: false })], { type: MIME.csv });
        else {
          const out = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(out, ws, safeSheetName(sheetName, new Set()));
          blob = new Blob([XLSX.write(out, { bookType: o.format, type: 'array', compression: true, cellDates: true })], { type: MIME[o.format] });
        }
        items.push({ name: uniq(`${base} - ${safeFile(label)}.${o.format}`), blob, note: '' });
        return items[items.length - 1];
      };
      if (o.mode === 'sheets') {
        let n = 0;
        for (const sn of wb.SheetNames) {
          status.progress(++n / wb.SheetNames.length, `Writing ${sn}...`);
          const ws = wb.Sheets[sn];
          if (!ws || sheetDims(XLSX, ws).rows === 0) continue;
          const it = write(ws, sn, sn);
          it.note = `${sheetDims(XLSX, ws).rows} rows`;
        }
        if (!items.length) throw new Error('All sheets are empty.');
        return { items, zipName: `${base}-sheets.zip` };
      }
      const sn = wb.SheetNames[o.sheet] || wb.SheetNames[0];
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: null, blankrows: false });
      if (!aoa.length) throw new Error(`Sheet "${sn}" is empty.`);
      const header = o.header ? aoa[0] : null;
      const body = o.header ? aoa.slice(1) : aoa;
      if (!body.length) throw new Error(`Sheet "${sn}" has no data rows below the header.`);
      const mk = (rows) => XLSX.utils.aoa_to_sheet(header ? [header, ...rows] : rows, { cellDates: true, dateNF: 'yyyy-mm-dd' });
      if (o.mode === 'rows') {
        const n = Math.max(1, o.rows | 0);
        const parts = Math.ceil(body.length / n);
        if (parts > 2000) throw new Error(`That would create ${parts.toLocaleString()} files. Use a larger number of rows per file.`);
        const pad = String(parts).length;
        for (let i = 0; i < parts; i++) {
          if (i % 20 === 0) { status.progress(i / parts, `Writing part ${i + 1} of ${parts}...`); await new Promise((r) => setTimeout(r)); }
          const chunk = body.slice(i * n, (i + 1) * n);
          const it = write(mk(chunk), sn, `part ${String(i + 1).padStart(pad, '0')}`);
          it.note = `rows ${(i * n + 1).toLocaleString()}-${(i * n + chunk.length).toLocaleString()}`;
        }
        return { items, zipName: `${base}-split.zip`, title: `${parts} file${parts > 1 ? 's' : ''} ready` };
      }
      // By column value
      const groups = new Map();
      for (const r of body) {
        let key = r[o.column];
        if (key instanceof Date) key = key.toISOString().slice(0, 10);
        key = key == null || String(key).trim() === '' ? '(blank)' : String(key).trim();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
      }
      if (groups.size > 2000) throw new Error(`Column has ${groups.size.toLocaleString()} different values: too many files. Pick another column.`);
      let i = 0;
      for (const [key, rows] of groups) {
        if (i++ % 20 === 0) { status.progress(i / groups.size, `Writing ${key}...`); await new Promise((r) => setTimeout(r)); }
        const it = write(mk(rows), key, key);
        it.note = `${rows.length.toLocaleString()} row${rows.length > 1 ? 's' : ''}`;
      }
      return { items, zipName: `${base}-by-value.zip`, title: `${groups.size} file${groups.size > 1 ? 's' : ''} ready` };
    },
  });
}
