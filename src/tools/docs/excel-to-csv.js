import './_docs.css';
import { simpleTool, h, field, select, segmented, checkbox, baseName } from '../../ui.js';
import { getXLSX, readWorkbook, sheetDims, sheetToRows, previewTable, SHEET_ACCEPT } from './_docs-sheet.js';

const DELIMS = [[',', 'Comma ( , )'], [';', 'Semicolon ( ; )'], ['\t', 'Tab'], ['|', 'Pipe ( | )']];

export async function mount(root) {
  const XLSX = await getXLSX();
  simpleTool(root, {
    accept: SHEET_ACCEPT,
    dropLabel: 'Choose a spreadsheet',
    dropHint: 'XLSX, XLS, XLSM, XLSB, ODS, Numbers or CSV',
    defaults: { format: 'csv', delim: ',', bom: false, json: 'objects', selected: null, preview: null },
    async onFiles(state) {
      state.wb = null;
      state.wb = await readWorkbook(state.files[0]);
      const names = state.wb.SheetNames;
      if (!names.length) throw new Error('This workbook has no sheets.');
      const nonEmpty = names.filter((n) => sheetDims(XLSX, state.wb.Sheets[n]).rows > 0);
      state.opts.selected = new Set(nonEmpty.length ? nonEmpty : names);
      state.opts.preview = (nonEmpty[0] || names[0]);
    },
    options(state) {
      const o = state.opts;
      const wb = state.wb;
      if (!wb) return null;
      const previewBox = h('div');
      const drawPreview = () => {
        const ws = wb.Sheets[o.preview];
        previewBox.replaceChildren(previewTable(sheetToRows(XLSX, ws), { maxRows: 30 }));
      };
      const fmtBox = h('div', { class: 'stack' });
      const drawFmt = () => {
        fmtBox.replaceChildren(o.format === 'csv'
          ? h('div', { class: 'stack' },
            field('Delimiter', select(DELIMS, o.delim, (v) => { o.delim = v; })),
            checkbox('Add UTF-8 BOM (helps Excel open accented characters correctly)', o.bom, (v) => { o.bom = v; }))
          : field('JSON shape', select([['objects', 'Array of objects (first row = keys)'], ['arrays', 'Array of rows (arrays)']], o.json, (v) => { o.json = v; })));
      };
      drawFmt();
      drawPreview();
      return h('div', {},
        field('Sheets to export', h('div', { class: 'dx-sheets' }, wb.SheetNames.map((n) => {
          const d = sheetDims(XLSX, wb.Sheets[n]);
          return h('div', { class: 'dx-sheet-row' },
            checkbox(n, o.selected.has(n), (v) => { if (v) o.selected.add(n); else o.selected.delete(n); }),
            h('span', { class: 'dx-dim' }, d.rows ? `${d.rows} × ${d.cols}` : 'empty'));
        }))),
        field('Output format', segmented([['csv', 'CSV'], ['json', 'JSON']], o.format, (v) => { o.format = v; drawFmt(); })),
        fmtBox,
        h('hr', { class: 'sep' }),
        field('Preview', h('div', { class: 'stack' },
          wb.SheetNames.length > 1 ? select(wb.SheetNames, o.preview, (v) => { o.preview = v; drawPreview(); }) : null,
          previewBox)));
    },
    actionLabel: 'Export',
    async run(state, status) {
      const o = state.opts;
      const wb = state.wb;
      if (!wb) throw new Error('This file could not be read as a spreadsheet. Choose another file.');
      const names = wb.SheetNames.filter((n) => o.selected.has(n));
      if (!names.length) throw new Error('Select at least one sheet.');
      const base = baseName(state.files[0].name);
      const items = [];
      for (const n of names) {
        status.busy(`Exporting "${n}"...`);
        const ws = wb.Sheets[n];
        const safe = n.replace(/[\\/:*?"<>|]+/g, '_');
        const fname = names.length > 1 || wb.SheetNames.length > 1 ? `${base} - ${safe}` : base;
        if (o.format === 'csv') {
          const csv = ws['!ref'] ? XLSX.utils.sheet_to_csv(ws, { FS: o.delim, RS: '\r\n', blankrows: true, strip: false }) : '';
          const text = csv.replace(/(?:\r\n)+$/, '') + '\r\n';
          const ext = o.delim === '\t' ? 'tsv' : 'csv';
          items.push({ name: `${fname}.${ext}`, blob: new Blob([o.bom ? '﻿' : '', text], { type: `${ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv'};charset=utf-8` }), note: `${sheetDims(XLSX, ws).rows} rows` });
        } else {
          const data = o.json === 'objects'
            ? XLSX.utils.sheet_to_json(ws, { defval: null, raw: true, blankrows: false })
            : XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true, blankrows: false });
          items.push({ name: `${fname}.json`, blob: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), note: `${data.length} ${o.json === 'objects' ? 'records' : 'rows'}` });
        }
      }
      return { items, zipName: `${base}-sheets.zip` };
    },
  });
}
