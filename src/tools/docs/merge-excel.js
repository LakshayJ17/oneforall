import './_docs.css';
import './_docs2.css';
import { h, field, segmented, checkbox, select, simpleTool } from '../../ui.js';
import { getXLSX, readWorkbook, safeSheetName, SHEET_ACCEPT, sheetDims } from './_docs-sheet.js';

const cellEmpty = (v) => v == null || (typeof v === 'string' && v.trim() === '');
const normHeader = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet' };

export async function mount(root) {
  const books = new WeakMap(); // File → workbook (cached between runs)
  const load = async (f) => { if (!books.has(f)) books.set(f, await readWorkbook(f)); return books.get(f); };

  simpleTool(root, {
    accept: SHEET_ACCEPT,
    multiple: true,
    minFiles: 1,
    dropLabel: 'Drop Excel, ODS or CSV files to merge',
    dropHint: 'XLSX, XLS, XLSB, ODS, CSV, TSV, Numbers. Merge into one workbook or stack all rows into one sheet.',
    defaults: { mode: 'sheets', which: 'all', header: true, source: true, align: true, format: 'xlsx', skipEmpty: true },
    describe: (f) => { const wb = books.get(f); return wb ? `${wb.SheetNames.length} sheet${wb.SheetNames.length > 1 ? 's' : ''}` : ''; },
    onFiles: async (state) => { for (const f of state.files) await load(f); },
    options: (state) => {
      const o = state.opts;
      const alignRow = h('div', {}, checkbox('Match columns by header name (columns may be in any order)', o.align, (v) => { o.align = v; }));
      alignRow.hidden = !o.header;
      const appendBox = h('div', { class: 'stack' },
        checkbox('First row of each sheet is a header (keep it once)', o.header, (v) => { o.header = v; alignRow.hidden = !v; }),
        alignRow,
        checkbox('Add a "Source" column with the file (and sheet) name', o.source, (v) => { o.source = v; }),
        field('Save as', segmented([['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV'], ['ods', 'ODS']], o.format, (v) => { o.format = v; })));
      const sheetsBox = h('div', { class: 'stack' },
        h('p', { class: 'note' }, 'Every sheet is copied as-is (values, formulas, merged cells, column widths) into one workbook. Sheet names are made unique and shortened to Excel\'s 31-character limit.'),
        field('Save as', segmented([['xlsx', 'Excel (.xlsx)'], ['ods', 'ODS']], o.format === 'csv' ? 'xlsx' : o.format, (v) => { o.format = v; })));
      const show = () => { appendBox.hidden = o.mode !== 'append'; sheetsBox.hidden = o.mode !== 'sheets'; };
      const total = state.files.reduce((a, f) => a + (books.has(f) ? books.get(f).SheetNames.length : 0), 0);
      const box = h('div', { class: 'stack' },
        field('How to merge', segmented([['sheets', 'Each sheet as its own sheet'], ['append', 'All rows into one sheet']], o.mode, (v) => { o.mode = v; show(); })),
        field('Sheets to include', select([['all', 'All sheets of every file'], ['first', 'Only the first sheet of each file']], o.which, (v) => { o.which = v; })),
        checkbox('Skip empty sheets', o.skipEmpty, (v) => { o.skipEmpty = v; }),
        sheetsBox, appendBox,
        h('p', { class: 'muted small' }, `${state.files.length} file${state.files.length > 1 ? 's' : ''}, ${total} sheet${total === 1 ? '' : 's'} in total.`));
      show();
      return box;
    },
    actionLabel: 'Merge',
    run: async (state, status) => {
      const XLSX = await getXLSX();
      const o = state.opts;
      const out = XLSX.utils.book_new();
      const used = new Set();
      const sources = [];
      for (const f of state.files) {
        const wb = await load(f);
        const names = o.which === 'first' ? wb.SheetNames.slice(0, 1) : wb.SheetNames;
        const picked = names.filter((sn) => wb.Sheets[sn] && !(o.skipEmpty && sheetDims(XLSX, wb.Sheets[sn]).rows === 0));
        for (const sn of picked) sources.push({ file: f, fileBase: f.name.replace(/\.[^.]+$/, ''), sheet: sn, ws: wb.Sheets[sn], multi: picked.length > 1 });
      }
      if (!sources.length) throw new Error('No sheets with data were found in these files.');
      const ext = o.mode === 'sheets' && o.format === 'csv' ? 'xlsx' : o.format;
      let note;
      if (o.mode === 'sheets') {
        for (const s of sources) {
          const name = state.files.length === 1 ? s.sheet : s.multi ? `${s.fileBase} - ${s.sheet}` : s.fileBase;
          XLSX.utils.book_append_sheet(out, s.ws, safeSheetName(name, used));
        }
        note = `${sources.length} sheet${sources.length > 1 ? 's' : ''}`;
      } else {
        const header = [];
        const headerIdx = new Map(); // normalized name → output column
        const rows = [];
        let k = 0;
        for (const s of sources) {
          status.progress(++k / sources.length, `Reading ${s.fileBase}...`);
          const aoa = XLSX.utils.sheet_to_json(s.ws, { header: 1, raw: true, defval: null, blankrows: false });
          if (!aoa.length) continue;
          let colFor = (ci) => ci;
          let body = aoa;
          if (o.header) {
            const hdr = (aoa[0] || []).map((v) => (v == null ? '' : String(v).trim()));
            body = aoa.slice(1);
            if (o.align) {
              const local = [];
              colFor = (ci) => {
                if (local[ci] != null) return local[ci];
                const name = hdr[ci] || '';
                const key = normHeader(name) || `#col${ci + 1}`;
                if (!headerIdx.has(key)) { headerIdx.set(key, header.length); header.push(name || `Column ${header.length + 1}`); }
                local[ci] = headerIdx.get(key);
                return local[ci];
              };
              hdr.forEach((_, ci) => colFor(ci));
            } else hdr.forEach((name, ci) => { if (header[ci] == null) header[ci] = name || `Column ${ci + 1}`; });
          }
          const src = s.multi ? `${s.file.name} › ${s.sheet}` : s.file.name;
          for (const r of body) {
            if (!r || r.every(cellEmpty)) continue;
            const row = [];
            r.forEach((v, ci) => { row[colFor(ci)] = v; });
            rows.push({ row, src });
          }
        }
        if (!rows.length) throw new Error('These sheets have no data rows to merge.');
        const width = Math.max(header.length, ...rows.map((r) => r.row.length));
        const aoaOut = [];
        if (o.header) aoaOut.push([...(o.source ? ['Source'] : []), ...Array.from({ length: width }, (_, i) => header[i] ?? `Column ${i + 1}`)]);
        for (const r of rows) {
          const full = Array.from({ length: width }, (_, i) => (r.row[i] === undefined ? null : r.row[i]));
          aoaOut.push(o.source ? [r.src, ...full] : full);
        }
        const ws = XLSX.utils.aoa_to_sheet(aoaOut, { cellDates: true, dateNF: 'yyyy-mm-dd' });
        if (o.header && aoaOut.length > 1) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoaOut.length - 1, c: aoaOut[0].length - 1 } }) };
        XLSX.utils.book_append_sheet(out, ws, 'Merged');
        note = `${rows.length.toLocaleString()} rows from ${sources.length} sheet${sources.length > 1 ? 's' : ''}`;
      }
      let blob;
      if (ext === 'csv') {
        const csv = XLSX.utils.sheet_to_csv(out.Sheets[out.SheetNames[0]], { blankrows: false });
        blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
      } else {
        blob = new Blob([XLSX.write(out, { bookType: ext, type: 'array', compression: true, cellDates: true })], { type: MIME[ext] });
      }
      return [{ name: `merged.${ext}`, blob, note }];
    },
  });
}
