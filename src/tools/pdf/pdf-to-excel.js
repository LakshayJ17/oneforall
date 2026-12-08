import './_pdf4.css';
import { simpleTool, h, field, segmented, checkbox, input, parseRanges, baseName } from '../../ui.js';
import { openPdfjs, getPdfjs, pageCount } from '../../lib/pdf.js';
import { group } from './_pdf1-place.js';
import { pageSegments, columnBands, toRows, parseNumber } from './_pdf4-table.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function previewEl(sheets) {
  const box = h('div', { class: 'p4-preview' });
  const tableBox = h('div');
  const show = (i) => {
    const { name, rows } = sheets[i];
    const cols = Math.max(1, ...rows.map((r) => r.length));
    const colName = (c) => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
    const shown = rows.slice(0, 200);
    tableBox.replaceChildren(...[
      h('div', { class: 'p4-table-wrap' }, h('table', { class: 'p4-table' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), Array.from({ length: cols }, (_, c) => h('th', {}, colName(c))))),
        h('tbody', {}, shown.map((r, ri) => h('tr', {}, h('th', {}, ri + 1), Array.from({ length: cols }, (_, c) => {
          const v = r[c] ?? '';
          const num = typeof v === 'object' && v && v.t === 'n';
          return h('td', { class: num ? 'p4-num' : null, title: num ? `${v.v}` : String(v) }, num ? v.w ?? String(v.v) : String(v));
        })))))),
      rows.length > shown.length ? h('p', { class: 'field-hint' }, `Showing the first ${shown.length} of ${rows.length} rows.`) : null,
      h('p', { class: 'field-hint' }, `${name}: ${rows.length} rows × ${cols} columns. Blue cells were stored as numbers.`)].filter(Boolean));
    tabs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('btn-primary', k === i));
  };
  const tabs = h('div', { class: 'p4-tabs' }, sheets.length > 1 ? sheets.slice(0, 40).map((s, i) => h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onclick: () => show(i) }, s.name)) : null);
  box.append(h('h4', {}, 'Preview'), tabs, tableBox);
  show(0);
  return box;
}

export async function mount(root) {
  simpleTool(root, {
    accept: '.pdf,application/pdf',
    dropLabel: 'Choose a PDF file',
    dropHint: 'Works with PDFs that contain real text (not scans). For scans, run OCR PDF first.',
    describe: async (f) => { const n = await pageCount(f); return n ? `${n} page${n > 1 ? 's' : ''}` : ''; },
    defaults: { layout: 'combined', tablesOnly: true, numbers: true, dedupeHeader: true, format: 'xlsx', pages: '' },
    actionLabel: 'Convert to Excel',
    options(state) {
      const o = state.opts;
      const hdr = checkbox('Skip the header row when it repeats on later pages', o.dedupeHeader, (v) => { o.dedupeHeader = v; });
      hdr.hidden = o.layout !== 'combined';
      return h('div', {},
        group('Sheets', segmented([['combined', 'One sheet (tables across pages)'], ['perPage', 'One sheet per page']], o.layout, (v) => { o.layout = v; hdr.hidden = v !== 'combined'; })),
        hdr,
        checkbox('Tables only (skip titles, paragraphs, headers and footers)', o.tablesOnly, (v) => { o.tablesOnly = v; }),
        checkbox('Store numbers, percentages and amounts as numbers', o.numbers, (v) => { o.numbers = v; }),
        group('Format', segmented([['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV']], o.format, (v) => { o.format = v; })),
        field('Pages', input({ value: o.pages, placeholder: 'All pages', oninput: (e) => { o.pages = e.target.value; } }), 'Leave empty for all pages, or e.g. 2-4.'));
    },
    async run(state, status) {
      const o = state.opts;
      const f = state.files[0];
      status.busy('Loading spreadsheet engine...');
      const XLSX = await import('xlsx');
      const { Util } = await getPdfjs();
      const doc = await openPdfjs(f);
      let pagesData;
      try {
        const idx = o.pages.trim() ? parseRanges(o.pages, doc.numPages) : [...Array(doc.numPages).keys()];
        pagesData = [];
        for (let k = 0; k < idx.length; k++) {
          status.progress(k / idx.length, `Reading page ${idx[k] + 1} (${k + 1} of ${idx.length})...`);
          const page = await doc.getPage(idx[k] + 1);
          const seg = await pageSegments(page, Util);
          page.cleanup();
          pagesData.push({ no: idx[k] + 1, ...seg });
        }
      } finally { doc.destroy(); }
      if (!pagesData.some((p) => p.lines.length)) throw new Error('No text found in this PDF. If it is a scan, run OCR PDF first, then convert.');

      status.busy('Detecting tables...');
      const sheets = [];
      if (o.layout === 'perPage') {
        for (const p of pagesData) {
          const rows = toRows(p.lines, columnBands(p.lines, p.width), { tablesOnly: o.tablesOnly });
          if (rows.length) sheets.push({ name: `Page ${p.no}`, rows });
        }
      } else {
        const sameWidth = pagesData.every((p) => Math.abs(p.width - pagesData[0].width) < pagesData[0].width * 0.02);
        const shared = sameWidth ? columnBands(pagesData.flatMap((p) => p.lines), pagesData[0].width) : null;
        const all = [];
        let header = null;
        for (const p of pagesData) {
          const rows = toRows(p.lines, shared || columnBands(p.lines, p.width), { tablesOnly: o.tablesOnly });
          rows.forEach((r, i) => {
            const key = r.join('\u0001');
            if (!header && r.some(Boolean)) header = key;
            else if (o.dedupeHeader && i === 0 && all.length && key === header) return;
            all.push(r);
          });
        }
        if (all.length) sheets.push({ name: 'Table', rows: all });
      }
      if (!sheets.length) throw new Error(o.tablesOnly ? 'No tables were found. Untick "Tables only" to export all the text as rows.' : 'No text rows found.');

      const wb = XLSX.utils.book_new();
      for (const s of sheets) {
        const aoa = s.rows.map((r) => r.map((cell) => {
          if (!cell) return null;
          if (o.numbers) {
            const n = parseNumber(cell);
            if (n) return { t: 'n', v: n.v, z: n.z, w: cell };
          }
          return { t: 's', v: cell };
        }));
        s.rows = aoa.map((r) => r.map((c) => (c == null ? '' : c.t === 'n' ? c : c.v)));
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const cols = Math.max(0, ...aoa.map((r) => r.length));
        ws['!cols'] = Array.from({ length: cols }, (_, c) => ({ wch: Math.min(60, Math.max(6, ...aoa.map((r) => (r[c] ? String(r[c].w ?? r[c].v).length + 1 : 0)))) }));
        XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
      }
      const base = baseName(f.name);
      let items;
      if (o.format === 'csv') {
        items = wb.SheetNames.map((n) => ({ name: wb.SheetNames.length > 1 ? `${base}-${n.replace(/\s+/g, '-').toLowerCase()}.csv` : `${base}.csv`, blob: new Blob(['﻿' + XLSX.utils.sheet_to_csv(wb.Sheets[n])], { type: 'text/csv' }) }));
      } else {
        const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
        items = [{ name: `${base}.xlsx`, blob: new Blob([out], { type: XLSX_MIME }), note: `${sheets.length} sheet${sheets.length > 1 ? 's' : ''} · ${sheets.reduce((s, x) => s + x.rows.length, 0)} rows` }];
      }
      // Show a preview under the results once they're on screen.
      setTimeout(() => { const r = root.querySelector('.results'); if (r) r.append(previewEl(sheets)); }, 0);
      return { items, zipName: `${base}-csv.zip` };
    },
  });
}
