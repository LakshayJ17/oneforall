import './_docs.css';
import { simpleTool, h, field, select, segmented, checkbox, baseName } from '../../ui.js';
import { getXLSX, readWorkbook, sheetDims, sheetToRows, SHEET_ACCEPT } from './_docs-sheet.js';
import { PAGE_SIZES, winAnsi, newCharStats } from './_docs-htmlpdf.js';

const NUMERIC = /^[-+]?[$€£¥]?\s?[-+]?\d[\d,]*(\.\d+)?\s?%?$/;

export async function mount(root) {
  const XLSX = await getXLSX();
  const tool = simpleTool(root, {
    accept: SHEET_ACCEPT,
    dropLabel: 'Choose a spreadsheet',
    dropHint: 'XLSX, XLS, XLSM, XLSB, ODS, Numbers or CSV',
    defaults: { page: 'a4', orient: 'auto', fit: 'shrink', header: true, titles: true, theme: 'grid', selected: null },
    async onFiles(state) {
      state.wb = null;
      state.wb = await readWorkbook(state.files[0]);
      const nonEmpty = state.wb.SheetNames.filter((n) => sheetDims(XLSX, state.wb.Sheets[n]).rows > 0);
      state.opts.selected = new Set(nonEmpty);
    },
    options(state) {
      const o = state.opts;
      const wb = state.wb;
      if (!wb) return null;
      return h('div', {},
        field('Sheets', h('div', { class: 'dx-sheets' }, wb.SheetNames.map((n) => {
          const d = sheetDims(XLSX, wb.Sheets[n]);
          return h('div', { class: 'dx-sheet-row' },
            checkbox(n, o.selected.has(n), (v) => { if (v) o.selected.add(n); else o.selected.delete(n); }),
            h('span', { class: 'dx-dim' }, d.rows ? `${d.rows} × ${d.cols}` : 'empty'));
        }))),
        h('div', { class: 'grid2' },
          field('Page size', select(Object.entries(PAGE_SIZES).map(([k, v]) => [k, v.label]), o.page, (v) => { o.page = v; })),
          field('Orientation', select([['auto', 'Automatic'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], o.orient, (v) => { o.orient = v; }))),
        field('Wide tables', segmented([['shrink', 'Shrink to fit width'], ['split', 'Split across pages']], o.fit, (v) => { o.fit = v; })),
        field('Style', segmented([['grid', 'Grid'], ['striped', 'Striped'], ['plain', 'Plain']], o.theme, (v) => { o.theme = v; })),
        checkbox('First row is a header (repeated on every page)', o.header, (v) => { o.header = v; }),
        checkbox('Print sheet name above each table', o.titles, (v) => { o.titles = v; }));
    },
    actionLabel: 'Convert to PDF',
    async run(state, status) {
      const o = state.opts;
      const wb = state.wb;
      if (!wb) throw new Error('This file could not be read as a spreadsheet. Choose another file.');
      const names = wb.SheetNames.filter((n) => o.selected.has(n));
      if (!names.length) throw new Error('Select at least one non-empty sheet.');
      const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      const size = PAGE_SIZES[o.page];
      const stats = newCharStats();
      let doc = null;
      let pagesBefore = 0;
      for (let si = 0; si < names.length; si++) {
        const n = names[si];
        status.busy(`Laying out "${n}"...`, si / names.length);
        await new Promise((r) => setTimeout(r, 0));
        const rows = sheetToRows(XLSX, wb.Sheets[n]).map((r) => r.map((c) => winAnsi(c, stats)));
        if (!rows.length) continue;
        const cols = Math.max(...rows.map((r) => r.length));
        const landscape = o.orient === 'landscape' || (o.orient === 'auto' && cols > 6);
        const pw = landscape ? size.h : size.w;
        if (!doc) doc = new jsPDF({ unit: 'pt', format: [size.w, size.h], orientation: landscape ? 'landscape' : 'portrait', compress: true });
        else doc.addPage([size.w, size.h], landscape ? 'landscape' : 'portrait');
        const margin = 36;
        const avail = pw - margin * 2;

        // Natural column widths at 9pt, to decide the font size when shrinking.
        let fontSize = 9;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const sample = rows.length > 1500 ? rows.slice(0, 1500) : rows;
        const natural = Array.from({ length: cols }, (_, c) => {
          let w = 0;
          for (const r of sample) { const s = r[c] || ''; if (s) w = Math.max(w, doc.getTextWidth(s.length > 60 ? s.slice(0, 60) : s)); }
          return Math.min(w, 220) + 8;
        });
        const total = natural.reduce((a, b) => a + b, 0);
        if (o.fit === 'shrink' && total > avail) fontSize = Math.max(5, Math.floor((9 * avail / total) * 10) / 10);

        let startY = margin;
        if (o.titles) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13);
          doc.setTextColor(20, 20, 30);
          doc.text(winAnsi(n, stats), margin, margin + 10);
          startY = margin + 22;
        }
        const head = o.header && rows.length > 1 ? [rows[0]] : undefined;
        const body = head ? rows.slice(1) : rows;
        autoTable(doc, {
          head,
          body,
          startY,
          margin: { top: margin, right: margin, bottom: margin + 10, left: margin },
          theme: o.theme,
          tableWidth: o.fit === 'split' ? 'wrap' : 'auto',
          horizontalPageBreak: o.fit === 'split',
          horizontalPageBreakRepeat: o.fit === 'split' ? 0 : null,
          showHead: 'everyPage',
          rowPageBreak: 'avoid',
          styles: { font: 'helvetica', fontSize, cellPadding: Math.max(2, fontSize * 0.35), overflow: 'linebreak', valign: 'top', lineColor: [200, 200, 210], lineWidth: o.theme === 'plain' ? 0 : 0.5, textColor: [20, 20, 30] },
          headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: o.theme === 'striped' ? { fillColor: [244, 244, 250] } : undefined,
          didParseCell(data) {
            if (data.section === 'body' && NUMERIC.test(String(data.cell.raw || '').trim())) data.cell.styles.halign = 'right';
          },
        });
        // Page footer: sheet name + page number within this export.
        const pages = doc.getNumberOfPages();
        for (let p = pagesBefore + 1; p <= pages; p++) {
          doc.setPage(p);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(130, 130, 145);
          const pgW = doc.internal.pageSize.getWidth();
          const pgH = doc.internal.pageSize.getHeight();
          doc.text(winAnsi(n, stats), margin, pgH - 18);
          doc.text(`Page ${p}`, pgW - margin, pgH - 18, { align: 'right' });
        }
        pagesBefore = pages;
      }
      if (!doc) throw new Error('The selected sheets are empty.');
      if (stats.unsupported) {
        const msg = `${stats.unsupported} character(s) such as "${[...stats.samples].join(' ')}" can't be drawn with standard PDF fonts and were replaced with "?".`;
        setTimeout(() => tool.status.info(msg), 0);
      }
      const blob = doc.output('blob');
      return [{ name: `${baseName(state.files[0].name)}.pdf`, blob: new Blob([blob], { type: 'application/pdf' }), note: `${doc.getNumberOfPages()} pages` }];
    },
  });
}
