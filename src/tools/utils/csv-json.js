import { h, download, segmented, select, field, baseName } from '../../ui.js';
import { textarea, copyButton, toolbar, debounce } from './_utils-common.js';
import { parseCSV, detectDelimiter, rowsToJSON, jsonToCSV } from './_utils-csv.js';
import { parseJSON } from './json-formatter.js';

const DELIMS = [['auto', 'Auto-detect'], [',', 'Comma ,'], [';', 'Semicolon ;'], ['\t', 'Tab'], ['|', 'Pipe |']];
const delimName = (d) => ({ ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' }[d] || JSON.stringify(d));

export async function mount(root) {
  const st = { mode: 'csv2json', delim: 'auto', header: true, infer: true, pretty: true, outDelim: ',', name: 'data' };
  const input = textarea({ class: 'textarea ut-textarea-tall', 'aria-label': 'Input' });
  const output = textarea({ class: 'textarea ut-textarea-tall', readonly: true, 'aria-label': 'Output' });
  const msg = h('div', {});
  const preview = h('div', {});
  const optsBox = h('div', { class: 'row' });
  const fileInput = h('input', { type: 'file', hidden: true, accept: '.csv,.tsv,.txt,.json,text/*,application/json', onchange: async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    st.name = baseName(f.name);
    const isJson = /\.json$/i.test(f.name) || f.type === 'application/json';
    if (isJson !== (st.mode === 'json2csv')) setMode(isJson ? 'json2csv' : 'csv2json');
    input.value = await f.text();
    convert();
  } });
  const modeCtl = segmented([['csv2json', 'CSV → JSON'], ['json2csv', 'JSON → CSV']], st.mode, (m) => setMode(m, true));

  function setMode(m, swap) {
    st.mode = m;
    modeCtl.querySelectorAll('.seg').forEach((b, i) => { const on = (i === 0) === (m === 'csv2json'); b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
    if (swap && output.value) input.value = output.value;
    renderOpts();
    convert();
  }

  function renderOpts() {
    input.placeholder = st.mode === 'csv2json' ? 'Paste CSV here, or open a .csv file...\n\nname,age,city\n"Smith, Jane",34,"New\nYork"' : 'Paste JSON here, or open a .json file...\n\n[{"name": "Jane", "address": {"city": "Paris"}}]';
    if (st.mode === 'csv2json') {
      optsBox.replaceChildren(
        field('Delimiter', select(DELIMS, st.delim, (v) => { st.delim = v; convert(); })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.header, onchange: (e) => { st.header = e.target.checked; convert(); } }), 'First row is header'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.infer, onchange: (e) => { st.infer = e.target.checked; convert(); } }), 'Detect numbers, booleans & nulls'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.pretty, onchange: (e) => { st.pretty = e.target.checked; convert(); } }), 'Pretty print'));
    } else {
      optsBox.replaceChildren(
        field('Delimiter', select(DELIMS.slice(1), st.outDelim, (v) => { st.outDelim = v; convert(); })),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.header, onchange: (e) => { st.header = e.target.checked; convert(); } }), 'Include header row'),
        h('span', { class: 'muted small' }, 'Nested objects become dot.separated columns; arrays are kept as JSON text.'));
    }
  }

  function table(rows) {
    const max = 50;
    const cols = Math.min(30, Math.max(0, ...rows.slice(0, max).map((r) => r.length)));
    if (!rows.length || !cols) return null;
    return h('div', { class: 'stack' },
      h('div', { class: 'field-label' }, `Preview (${Math.min(max, rows.length)} of ${rows.length} rows)`),
      h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
        rows.slice(0, max).map((r, ri) => h('tr', {}, Array.from({ length: cols }, (_, ci) => h(ri === 0 && st.header ? 'th' : 'td', {}, (r[ci] ?? '').slice(0, 200))))))));
  }

  function convert() {
    const text = input.value;
    preview.replaceChildren();
    if (!text.trim()) { output.value = ''; msg.replaceChildren(); return; }
    try {
      if (st.mode === 'csv2json') {
        const d = st.delim === 'auto' ? detectDelimiter(text) : st.delim;
        const rows = parseCSV(text, d);
        const json = rowsToJSON(rows, { header: st.header, infer: st.infer });
        output.value = JSON.stringify(json, null, st.pretty ? 2 : undefined);
        msg.replaceChildren(h('div', { class: 'ut-ok' }, `✓ ${json.length} record${json.length === 1 ? '' : 's'} · delimiter: ${delimName(d)}`));
        const t = table(rows.filter((r) => r.some((c) => c.trim() !== '')));
        if (t) preview.replaceChildren(t);
      } else {
        const { value } = parseJSON(text.replace(/^﻿/, ''));
        const csv = jsonToCSV(value, { delimiter: st.outDelim, header: st.header });
        output.value = csv;
        const rows = parseCSV(csv, st.outDelim);
        msg.replaceChildren(h('div', { class: 'ut-ok' }, `✓ ${st.header ? Math.max(0, rows.length - 1) : rows.length} row${rows.length === 2 ? '' : 's'}`));
        const t = table(rows);
        if (t) preview.replaceChildren(t);
      }
    } catch (e) {
      output.value = '';
      msg.replaceChildren(h('div', { class: 'ut-err' }, '✗ ', st.mode === 'json2csv' ? `Invalid JSON: ${e.message}` : e.message));
    }
  }

  input.addEventListener('input', debounce(convert, 250));
  renderOpts();

  root.append(h('div', { class: 'stack' },
    h('div', { class: 'card stack' },
      toolbar(modeCtl,
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => fileInput.click() }, 'Open file'), fileInput,
        h('span', { class: 'ut-spacer' }),
        copyButton(() => output.value, { label: 'Copy result' }),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => {
          if (!output.value) return;
          if (st.mode === 'csv2json') download(new Blob([output.value], { type: 'application/json' }), `${st.name}.json`);
          // BOM so Excel opens UTF-8 CSV correctly.
          else download(new Blob(['﻿' + output.value], { type: 'text/csv;charset=utf-8' }), `${st.name}.csv`);
        } }, 'Download')),
      optsBox,
      msg,
      h('div', { class: 'ut-split' },
        h('div', { class: 'ut-col' }, h('div', { class: 'field-label' }, 'Input'), input),
        h('div', { class: 'ut-col' }, h('div', { class: 'field-label' }, 'Output'), output))),
    preview));
}
