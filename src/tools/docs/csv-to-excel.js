import './_docs.css';
import { simpleTool, h, field, select, checkbox, segmented, baseName, extOf } from '../../ui.js';
import { getXLSX, decodeText, detectDelimiter, parseCsv, autoValue, safeSheetName } from './_docs-sheet.js';

const DELIMS = [['auto', 'Detect automatically'], [',', 'Comma ( , )'], [';', 'Semicolon ( ; )'], ['\t', 'Tab'], ['|', 'Pipe ( | )']];

/** Flatten nested objects into dotted keys; arrays/objects that remain become JSON text. */
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) flatten(v, key, out);
    else if (Array.isArray(v)) out[key] = v.every((x) => x == null || typeof x !== 'object') ? v.join(', ') : JSON.stringify(v);
    else out[key] = v;
  }
  return out;
}

/** Turn parsed JSON into rows for a sheet: returns { kind: 'objects', data } or { kind: 'aoa', data }. */
function jsonToTable(json, name) {
  let data = json;
  if (data && !Array.isArray(data) && typeof data === 'object') {
    // { "items": [...] } → use the first array of objects/rows found at the top level.
    const arr = Object.values(data).find((v) => Array.isArray(v) && v.length && typeof v[0] === 'object');
    data = arr || [data];
  }
  if (!Array.isArray(data)) throw new Error(`"${name}" must contain a JSON array or object.`);
  if (!data.length) return { kind: 'aoa', data: [] };
  if (data.every((r) => Array.isArray(r))) return { kind: 'aoa', data: data.map((r) => r.map((v) => (v && typeof v === 'object' ? JSON.stringify(v) : v))) };
  return { kind: 'objects', data: data.map((r) => (r && typeof r === 'object' ? flatten(r) : { value: r })) };
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.csv,.tsv,.txt,.json,text/csv,text/tab-separated-values,application/json,text/plain',
    multiple: true,
    dropLabel: 'Choose CSV or JSON files',
    dropHint: 'Each file becomes its own sheet in one workbook. Drag to set the sheet order.',
    defaults: { delim: 'auto', numbers: true, format: 'xlsx', name: '' },
    options(state) {
      const o = state.opts;
      const hasCsv = state.files.some((f) => !/\.json$/i.test(f.name));
      return h('div', {},
        hasCsv ? field('CSV delimiter', select(DELIMS, o.delim, (v) => { o.delim = v; })) : null,
        hasCsv ? checkbox('Convert numbers (keeps values like 007 as text)', o.numbers, (v) => { o.numbers = v; }) : null,
        field('Output', segmented([['xlsx', 'Excel (.xlsx)'], ['ods', 'OpenDocument (.ods)']], o.format, (v) => { o.format = v; })),
        h('p', { class: 'note' }, 'Nested JSON objects become columns like "address.city". Sheet names come from the file names (shortened to Excel\'s 31-character limit).'));
    },
    actionLabel: 'Create workbook',
    async run(state, status) {
      const XLSX = await getXLSX();
      const o = state.opts;
      const wb = XLSX.utils.book_new();
      const used = new Set();
      const notes = [];
      for (let i = 0; i < state.files.length; i++) {
        const f = state.files[i];
        status.busy(`Reading ${f.name}...`, i / state.files.length);
        const text = decodeText(new Uint8Array(await f.arrayBuffer()));
        let ws;
        if (extOf(f.name) === 'json' || (!/\.(csv|tsv|txt)$/i.test(f.name) && /^\s*[[{]/.test(text))) {
          let json;
          try { json = JSON.parse(text); } catch (e) { throw new Error(`"${f.name}" is not valid JSON: ${e.message}`); }
          const t = jsonToTable(json, f.name);
          ws = t.kind === 'objects' ? XLSX.utils.json_to_sheet(t.data) : XLSX.utils.aoa_to_sheet(t.data);
          notes.push(`${t.data.length} rows`);
        } else {
          const d = o.delim === 'auto' ? (extOf(f.name) === 'tsv' ? '\t' : detectDelimiter(text)) : o.delim;
          const rows = parseCsv(text, d).filter((r, idx, all) => !(idx === all.length - 1 && r.length === 1 && r[0] === ''));
          ws = XLSX.utils.aoa_to_sheet(o.numbers ? rows.map((r) => r.map(autoValue)) : rows);
          notes.push(`${rows.length} rows`);
        }
        // Reasonable column widths from content.
        const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : null;
        if (range) {
          const widths = [];
          for (let c = range.s.c; c <= Math.min(range.e.c, 200); c++) {
            let w = 6;
            for (let r = range.s.r; r <= Math.min(range.e.r, 500); r++) {
              const cell = ws[XLSX.utils.encode_cell({ r, c })];
              if (cell && cell.v != null) w = Math.max(w, Math.min(60, String(cell.v).length + 2));
            }
            widths.push({ wch: w });
          }
          ws['!cols'] = widths;
        }
        XLSX.utils.book_append_sheet(wb, ws, safeSheetName(baseName(f.name), used));
      }
      status.busy('Writing workbook...', 1);
      const ext = o.format;
      const out = XLSX.write(wb, { bookType: ext, type: 'array', compression: true });
      const name = state.files.length === 1 ? baseName(state.files[0].name) : 'workbook';
      const mime = ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.oasis.opendocument.spreadsheet';
      return [{ name: `${name}.${ext}`, blob: new Blob([out], { type: mime }), note: `${wb.SheetNames.length} sheet${wb.SheetNames.length > 1 ? 's' : ''}` }];
    },
  });
}
