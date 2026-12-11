import { h } from '../../ui.js';
import './_activity-sheets.css';

export function lines(text) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function sheetGrid(items, columns) {
  const rows = [];
  for (let i = 0; i < items.length; i += columns) {
    rows.push(h('tr', {}, items.slice(i, i + columns).map((item) => h('td', {}, item))));
  }
  return h('table', { class: 'activity-sheet' }, h('tbody', {}, rows));
}

export async function printSheets(title, sheets) {
  const { printHtml } = await import('../docs/_docs-htmlpdf.js');
  const css = '<style>@page{margin:16mm} .ofa-doc .activity-sheet{width:100%;table-layout:fixed} .ofa-doc .activity-sheet td{height:5em;text-align:center;vertical-align:middle;overflow-wrap:anywhere} .ofa-sheet + .ofa-sheet{break-before:page}</style>';
  printHtml(css + sheets.map((sheet) => h('section', { class: 'ofa-sheet' }, sheet.cloneNode(true)).outerHTML).join(''), { title });
}
