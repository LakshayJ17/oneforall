import { h, select, field, input, checkbox, button, presetStore } from '../../ui.js';
import { head, textarea, copyButton, downloadButton, loadTextFile, debounce, kids } from './_dev-common.js';
import { FORMATS, EXT, detectFormat, parseData, stringifyData } from './_dev-data.js';

const MIME = { json: 'application/json', yaml: 'application/yaml', xml: 'application/xml', toml: 'application/toml', csv: 'text/csv' };
const SAMPLE = `{
  "name": "OneForAll",
  "version": 2,
  "private": true,
  "tags": ["pdf", "image", "video"],
  "author": { "name": "Ada", "email": "ada@example.com" },
  "released": "2026-12-07"
}`;

export async function mount(root) {
  const st = { from: 'auto', to: 'yaml', indent: 2, attrPrefix: '@_', root: 'root', delimiter: 'auto', header: true, inferTypes: true, sortKeys: false, fileName: 'data', ...(presetStore.current || {}) };
  const inTa = textarea({ class: 'textarea dv-ta', placeholder: 'Paste JSON, YAML, XML, TOML or CSV...', 'aria-label': 'Input data' });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Converted output' });
  const msg = h('div', {});
  const detected = h('span', { class: 'dv-badge info', hidden: true });

  const fromSel = select([['auto', 'Auto-detect'], ...FORMATS], st.from, (v) => { st.from = v; run(); });
  const toSel = select(FORMATS, st.to, (v) => { st.to = v; renderOpts(); run(); });
  const optsBox = h('div', { class: 'dv-opts' });

  function renderOpts() {
    const items = [field('Indent', select([[2, '2 spaces'], [4, '4 spaces'], ['tab', 'Tab'], [0, 'Compact']], st.indent, (v) => { st.indent = v === 'tab' ? 'tab' : +v; run(); }))];
    items.push(field('XML attribute prefix', input({ value: st.attrPrefix, style: { width: '110px' }, oninput: (e) => { st.attrPrefix = e.target.value; run(); } })));
    if (st.to === 'xml') items.push(field('XML root element', input({ value: st.root, style: { width: '140px' }, oninput: (e) => { st.root = e.target.value || 'root'; run(); } })));
    items.push(field('CSV delimiter', select([['auto', 'Auto / comma'], [',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab'], ['|', 'Pipe']], st.delimiter, (v) => { st.delimiter = v; run(); })));
    items.push(h('div', { class: 'stack', style: { gap: '6px' } },
      checkbox('CSV has header row', st.header, (v) => { st.header = v; run(); }),
      checkbox('Detect numbers & booleans', st.inferTypes, (v) => { st.inferTypes = v; run(); }),
      st.to === 'yaml' ? checkbox('Sort keys', st.sortKeys, (v) => { st.sortKeys = v; run(); }) : null));
    optsBox.replaceChildren(...kids(items));
  }

  function run() {
    const text = inTa.value;
    if (!text.trim()) { outTa.value = ''; msg.replaceChildren(); detected.hidden = true; return; }
    const from = st.from === 'auto' ? detectFormat(text) : st.from;
    detected.hidden = st.from !== 'auto' || !from;
    detected.textContent = from ? `Detected: ${from.toUpperCase()}` : '';
    try {
      const value = parseData(from, text, st);
      const { text: out, warnings } = stringifyData(st.to, value, st);
      outTa.value = out;
      msg.replaceChildren(...kids(
        h('div', { class: 'dv-ok' }, `✓ Converted ${from.toUpperCase()} → ${st.to.toUpperCase()}`),
        warnings.map((w) => h('div', { class: 'note warn', style: { marginTop: '6px' } }, w))));
    } catch (e) {
      outTa.value = '';
      const loc = e.line ? ` (line ${e.line}${e.col ? `, column ${e.col}` : ''})` : '';
      msg.replaceChildren(h('div', { class: 'dv-err' }, `✗ ${e.message}${loc}`));
      if (e.line) highlightLine(e.line);
    }
  }

  function highlightLine(line) {
    const lines = inTa.value.split('\n');
    let pos = 0;
    for (let i = 0; i < line - 1 && i < lines.length; i++) pos += lines[i].length + 1;
    const end = pos + (lines[line - 1] || '').length;
    // Only move the selection when the textarea isn't being typed into.
    if (document.activeElement !== inTa) { try { inTa.setSelectionRange(pos, end); } catch { /* ignore */ } }
  }

  const runD = debounce(run, 200);
  inTa.addEventListener('input', runD);

  const swap = button('Swap', () => {
    if (!outTa.value) return;
    const from = st.from === 'auto' ? detectFormat(inTa.value) : st.from;
    inTa.value = outTa.value;
    st.from = st.to;
    st.to = from && from !== st.to ? from : 'json';
    fromSel.value = st.from; toSel.value = st.to;
    renderOpts(); run();
  }, { variant: 'secondary', iconName: 'ArrowLeftRight' });

  renderOpts();
  root.append(h('div', { class: 'stack' },
    h('div', { class: 'dv-card' },
      h('div', { class: 'dv-opts' }, field('From', fromSel), field('To', toSel), swap, detected),
      optsBox),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' },
        head('Input',
          loadTextFile('.json,.yaml,.yml,.xml,.toml,.csv,.tsv,.txt,application/json,text/*', (t, f) => {
            inTa.value = t; st.fileName = f.name.replace(/\.[^.]+$/, '') || 'data';
            const d = detectFormat(t, f.name);
            if (d) { st.from = d; fromSel.value = d; }
            run();
          }, 'Open file'),
          button('Sample', () => { inTa.value = SAMPLE; st.from = 'auto'; fromSel.value = 'auto'; run(); }, { variant: 'ghost', iconName: 'Sparkles' }),
          button('Clear', () => { inTa.value = ''; run(); }, { variant: 'ghost', iconName: 'X' })),
        inTa, msg),
      h('div', { class: 'dv-col' },
        head('Output', copyButton(() => outTa.value), downloadButton(() => outTa.value, () => `${st.fileName}.${EXT[st.to]}`, MIME[st.to])),
        outTa))));
}
