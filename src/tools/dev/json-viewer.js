import { h, input, button, field, select, formatBytes, segmented } from '../../ui.js';
import { codeInput, card, muted, errorBox, copyButton, kids, debounce } from './_dev2-common.js';
import { copyText } from './_dev-common.js';

const SAMPLE = JSON.stringify({ store: { name: 'Corner Books', open: true, rating: 4.7, tags: ['books', 'café'], address: null,
  book: [{ category: 'reference', author: 'Nigel Rees', title: 'Sayings of the Century', price: 8.95 }, { category: 'fiction', author: 'Evelyn Waugh', title: 'Sword of Honour', price: 12.99 },
    { category: 'fiction', author: 'Herman Melville', title: 'Moby Dick', isbn: '0-553-21311-3', price: 8.99 }, { category: 'fiction', author: 'J. R. R. Tolkien', title: 'The Lord of the Rings', isbn: '0-395-19395-8', price: 22.99 }],
  bicycle: { color: 'red', price: 19.95 } } }, null, 2);

const ROW = 22;
const MAXH = 8e6; // browsers cap element height (~33M px); beyond this the scroll range is scaled
const idKey = (k) => (typeof k === 'number' ? `[${k}]` : /^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`);

export async function mount(root) {
  const worker = new Worker(new URL('./_dev2-json-worker.mjs', import.meta.url), { type: 'module' });
  let seq = 0; let T = null; let open = null; let visible = []; let hits = []; let hitIdx = -1; let selected = -1; let rootValue;
  const err = errorBox();
  const statsEl = muted('');
  const inp = codeInput({ label: 'JSON', accept: '.json,.ndjson,.jsonl,.geojson,.txt,application/json', sample: SAMPLE, rows: 'dv-ta-sm', placeholder: 'Paste JSON, or open a file (large files are fine)...', onInput: (v) => parse({ text: v }) });
  // Big files: read in the worker straight from the File object (never into the textarea).
  const bigInput = h('input', { type: 'file', accept: '.json,.ndjson,.jsonl,.geojson,application/json', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { inp.ta.value = f.size < 2e6 ? '' : ''; parse({ file: f, name: f.name }); } } });
  const openBig = button('Open large file', () => bigInput.click(), { variant: 'secondary', iconName: 'FolderOpen' });

  const virt = h('div', { class: 'd2-virt', tabindex: 0, role: 'tree', 'aria-label': 'JSON tree' });
  const inner = h('div', { class: 'd2-virt-inner' });
  virt.append(inner);
  const pathEl = h('div', { class: 'dv-mono d2-grow', 'aria-live': 'polite' });
  const searchIn = input({ placeholder: 'Search keys and values...', 'aria-label': 'Search', style: { maxWidth: '280px' } });
  const hitInfo = h('span', { class: 'dv-muted' });
  const qIn = input({ placeholder: '$.store.book[?(@.price < 10)].title', 'aria-label': 'JSONPath query', style: { fontFamily: 'var(--mono)' } });
  const qOut = h('pre', { class: 'dv-out' });
  const qErr = errorBox();

  function parse(src) {
    const mine = ++seq;
    err.clear(); statsEl.textContent = src.file ? `Reading ${src.name} (${formatBytes(src.file.size)})...` : '';
    if (!src.file && !src.text.trim()) { T = null; render(); return; }
    worker.onmessage = (e) => {
      if (e.data.id !== mine) return;
      if (!e.data.ok) { T = null; render(); err.show(e.data.error); statsEl.textContent = ''; return; }
      T = e.data; rootValue = T.root;
      open = new Uint8Array(T.keys.length);
      for (let i = 0; i < T.keys.length; i++) if (T.depths[i] < 2 && (T.kinds[i] >= 4)) open[i] = 1;
      const s = T.stats;
      statsEl.textContent = `${formatBytes(T.size)} · ${s.nodes.toLocaleString()} values · ${s.objects.toLocaleString()} objects · ${s.arrays.toLocaleString()} arrays · ${s.keys.toLocaleString()} keys · depth ${s.maxDepth} · parsed in ${Math.round(T.parseMs)} ms${rootValue === undefined ? ' · JSONPath disabled for files over 30 MB' : ''}`;
      hits = []; hitIdx = -1; selected = -1;
      rebuild(); runQuery();
    };
    worker.postMessage({ id: mine, text: src.text, file: src.file });
  }

  function rebuild() {
    visible = [];
    if (!T) { render(); return; }
    const n = T.keys.length;
    for (let i = 0; i < n;) { visible.push(i); i = (T.kinds[i] >= 4 && !open[i]) ? T.ends[i] : i + 1; }
    inner.style.height = `${Math.min(visible.length * ROW, MAXH)}px`;
    render();
  }
  function pathOf(i) { const parts = []; while (i > 0) { parts.push(idKey(T.keys[i])); i = T.parents[i]; } return `$${parts.reverse().join('')}`; }
  function valueText(i) {
    if (rootValue === undefined) return T.kinds[i] < 4 ? (T.kinds[i] === 3 ? JSON.stringify(T.vals[i]) : T.vals[i]) : '';
    let v = rootValue; const parts = []; let j = i; while (j > 0) { parts.push(T.keys[j]); j = T.parents[j]; }
    for (const k of parts.reverse()) v = v[k];
    return JSON.stringify(v, null, 2);
  }
  const hitSet = () => new Set(hits);
  // Map scroll position <-> first visible row; linear over [0, last page] when the height is capped.
  const viewRows = () => Math.max(1, Math.floor((virt.clientHeight || 560) / ROW));
  const span = () => Math.max(1, visible.length - viewRows());
  const maxScroll = () => Math.max(1, Math.min(visible.length * ROW, MAXH) - (virt.clientHeight || 560));
  const firstRow = () => (visible.length * ROW <= MAXH ? Math.floor(virt.scrollTop / ROW) : Math.min(span(), Math.round((virt.scrollTop / maxScroll()) * span())));
  const topForRow = (r) => (visible.length * ROW <= MAXH ? Math.max(0, r) * ROW : (Math.max(0, r) / span()) * maxScroll());
  function render() {
    if (!T) { inner.replaceChildren(); inner.style.height = '0px'; return; }
    const top = virt.scrollTop; const hgt = virt.clientHeight || 560;
    const scaled = visible.length * ROW > MAXH; const f = firstRow();
    const a = scaled ? f : Math.max(0, f - 5); const b = Math.min(visible.length, scaled ? f + Math.ceil(hgt / ROW) + 1 : Math.ceil((top + hgt) / ROW) + 5);
    const hs = hitSet();
    const rows = [];
    for (let r = a; r < b; r++) {
      const i = visible[r]; const k = T.keys[i]; const kind = T.kinds[i];
      const pad = '  '.repeat(T.depths[i]);
      const tw = kind >= 4 ? h('span', { class: 'd2-tw', 'data-tog': i }, open[i] ? '▾' : '▸') : h('span', { class: 'd2-tw' }, ' ');
      const keyEl = k === null ? null : h('span', { class: 'd2-k' }, typeof k === 'number' ? `${k}` : JSON.stringify(k));
      let val;
      if (kind === 4) val = h('span', { class: 'd2-z' }, open[i] ? `[${T.counts[i]}]` : `[ ... ${T.counts[i]} items ]`);
      else if (kind === 5) val = h('span', { class: 'd2-z' }, open[i] ? `{${T.counts[i]}}` : `{ ... ${T.counts[i]} keys }`);
      else val = h('span', { class: ['d2-z', 'd2-b', 'd2-n', 'd2-s'][kind] }, kind === 3 ? JSON.stringify(T.vals[i]) : T.vals[i]);
      rows.push(h('div', { class: `d2-virt-row${i === selected ? ' sel' : ''}${hs.has(i) ? ' hit' : ''}`, style: { top: `${scaled ? top + (r - a) * ROW : r * ROW}px` }, 'data-i': i, role: 'treeitem', 'aria-expanded': kind >= 4 ? String(!!open[i]) : null },
        pad, tw, ...kids(keyEl, keyEl ? h('span', { class: 'd2-z' }, ': ') : null), val));
    }
    inner.replaceChildren(...rows);
  }
  virt.addEventListener('scroll', () => requestAnimationFrame(render));
  virt.addEventListener('click', (e) => {
    const tog = e.target.closest('[data-tog]');
    const row = e.target.closest('[data-i]');
    if (tog) { const i = Number(tog.dataset.tog); open[i] = open[i] ? 0 : 1; rebuild(); return; }
    if (row) { selected = Number(row.dataset.i); pathEl.textContent = pathOf(selected); render(); }
  });
  virt.addEventListener('dblclick', (e) => { const row = e.target.closest('[data-i]'); if (row) { const i = Number(row.dataset.i); if (T.kinds[i] >= 4) { open[i] = open[i] ? 0 : 1; rebuild(); } } });
  virt.addEventListener('keydown', (e) => {
    if (!T || !visible.length) return;
    let r = visible.indexOf(selected);
    if (e.key === 'ArrowDown') r = Math.min(visible.length - 1, r + 1);
    else if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && selected >= 0 && T.kinds[selected] >= 4) { open[selected] = e.key === 'ArrowRight' ? 1 : 0; rebuild(); e.preventDefault(); return; } else return;
    e.preventDefault(); selected = visible[Math.max(0, r)]; pathEl.textContent = pathOf(selected);
    const vr = visible.indexOf(selected); const f = firstRow(); if (vr < f || vr > f + viewRows() - 1) virt.scrollTop = topForRow(vr - Math.floor(viewRows() / 2));
    render();
  });
  function expandTo(depth) { if (!T) return; for (let i = 0; i < T.keys.length; i++) if (T.kinds[i] >= 4) open[i] = T.depths[i] < depth ? 1 : 0; rebuild(); }
  function reveal(i) { let p = T.parents[i]; while (p >= 0) { open[p] = 1; p = T.parents[p]; } rebuild(); selected = i; pathEl.textContent = pathOf(i); virt.scrollTop = topForRow(visible.indexOf(i) - Math.floor(viewRows() / 2)); render(); }
  function search() {
    const q = searchIn.value.trim().toLowerCase();
    hits = []; hitIdx = -1;
    if (T && q) for (let i = 0; i < T.keys.length && hits.length < 100000; i++) { const k = T.keys[i]; if ((typeof k === 'string' && k.toLowerCase().includes(q)) || (T.kinds[i] < 4 && T.vals[i].toLowerCase().includes(q))) hits.push(i); }
    hitInfo.textContent = q ? `${hits.length.toLocaleString()} match${hits.length === 1 ? '' : 'es'}` : '';
    if (hits.length) { hitIdx = 0; reveal(hits[0]); } else render();
  }
  searchIn.addEventListener('input', debounce(search, 200));
  const step = (d) => { if (!hits.length) return; hitIdx = (hitIdx + d + hits.length) % hits.length; hitInfo.textContent = `${hitIdx + 1} / ${hits.length.toLocaleString()}`; reveal(hits[hitIdx]); };

  let JP;
  async function runQuery() {
    const q = qIn.value.trim(); qErr.clear();
    if (!q || !T) { qOut.textContent = ''; return; }
    if (rootValue === undefined) { qOut.textContent = ''; qErr.show('JSONPath queries work on files under 30 MB. For this file, use Search above: it scans every key and value.'); return; }
    try {
      JP ||= (await import('jsonpath-plus')).JSONPath;
      const res = JP({ path: q, json: rootValue, wrap: true, eval: 'safe' });
      qOut.textContent = `${res.length} result${res.length === 1 ? '' : 's'}\n${JSON.stringify(res, null, 2)}`;
    } catch (e) { qOut.textContent = ''; qErr.show(`Query error: ${e.message}`); }
  }
  qIn.addEventListener('input', debounce(runQuery, 250));

  root.append(h('div', { class: 'd2-stack' },
    card(inp.el, h('div', { class: 'd2-row' }, openBig, bigInput, muted('Large files (100 MB+) are parsed in the background and shown as a scrollable tree.')), err.el, statsEl),
    card(h('div', { class: 'd2-row' }, searchIn, button('Previous', () => step(-1), { variant: 'ghost', iconName: 'ChevronUp' }), button('Next', () => step(1), { variant: 'ghost', iconName: 'ChevronDown' }), hitInfo, h('span', { class: 'd2-grow' }),
      field('Expand', select([['1', 'Level 1'], ['2', 'Level 2'], ['3', 'Level 3'], ['5', 'Level 5'], ['999', 'All']], '2', (v) => expandTo(Number(v))))),
    virt,
    h('div', { class: 'd2-row' }, pathEl, copyButton(() => pathEl.textContent, { label: 'Copy path', variant: 'ghost', class: 'btn btn-ghost btn-sm' }),
      button('Copy value', async (e) => { if (selected < 0) return; const b = e.currentTarget; await copyText(valueText(selected)); b.lastChild.textContent = 'Copied!'; setTimeout(() => { b.lastChild.textContent = 'Copy value'; }, 1300); }, { variant: 'ghost', iconName: 'Copy' }))),
    card(h('h3', {}, 'JSONPath query'), qIn, h('div', { class: 'd2-chips' }, ['$..author', '$.store.book[*].title', '$..book[?(@.price < 10)]', '$..book[-1:]', '$..*'].map((x) => h('button', { type: 'button', class: 'd2-chip', onclick: () => { qIn.value = x; runQuery(); } }, h('code', {}, x)))), qErr.el, qOut)));
  inp.set(SAMPLE);
  void segmented;
  return () => worker.terminate();
}
