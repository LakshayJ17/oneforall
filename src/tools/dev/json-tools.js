import { h, field, select, input, checkbox, segmented, button } from '../../ui.js';
import { card, muted, codeInput, head, textarea, copyButton, downloadButton, debounce, kids, utf8Size, formatBytes } from './_dev2-common.js';
import { parseJSON, diffJSON, pathString, normalizedText, lineDiff, unifiedText, flattenText, unflatten, sortText, reformat } from './_json-tools.mjs';
import './_devgen.css';

const A = `{
  "name": "OneForAll",
  "version": "1.4.0",
  "private": true,
  "tags": ["pdf", "image", "video"],
  "author": { "name": "Ada", "email": "ada@example.com" },
  "features": [
    { "id": 1, "enabled": true },
    { "id": 2, "enabled": false }
  ]
}`;
const B = `{
  "version": "1.5.0",
  "name": "OneForAll",
  "tags": ["pdf", "image", "audio", "video"],
  "author": { "email": "ada@example.org", "name": "Ada" },
  "features": [
    { "id": 1, "enabled": true },
    { "id": 2, "enabled": true }
  ],
  "license": "MIT"
}`;
const NESTED = `{
  "user": {
    "id": 42,
    "name": "Priya Patel",
    "roles": ["admin", "editor"],
    "address": { "city": "Pune", "postcode": "411001" }
  },
  "settings": { "theme": "dark", "notifications": { "email": true, "sms": false } },
  "tags": []
}`;
const FLAT = `{
  "user.id": 42,
  "user.name": "Priya Patel",
  "user.roles[0]": "admin",
  "user.roles[1]": "editor",
  "user.address.city": "Pune",
  "settings.theme": "dark"
}`;

const short = (v) => { const s = v === undefined ? '' : JSON.stringify(v); return s.length > 300 ? `${s.slice(0, 300)}...` : s; };
const indentOpts = [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']];

export async function mount(root) {
  const st = { tab: 'diff', ignoreArrayOrder: false, view: 'list', flatMode: 'flatten', sep: '.', arrays: 'brackets', indent: '2', order: 'asc', sortArrays: false, caseInsensitive: false, fmt: 'pretty' };
  let lastDiff = null; // { changes, unified }

  // ---------- error display with line, column and a caret snippet ----------
  const errBox = () => {
    const el = h('div', { class: 'stack', role: 'alert', hidden: true, style: { gap: '6px' } });
    return { el, show: (e) => { el.replaceChildren(...kids(h('div', { class: 'dv-err' }, e.message), e.snippet ? h('pre', { class: 'dg-snippet' }, e.snippet) : null)); el.hidden = false; }, clear: () => { el.hidden = true; el.replaceChildren(); } };
  };

  // ---------- Diff ----------
  const errA = errBox(); const errB = errBox();
  const inA = codeInput({ label: 'Original', accept: '.json,.txt,application/json', sample: A, rows: 'dv-ta-sm', placeholder: 'Paste the original JSON...', onInput: () => runDiff() });
  const inB = codeInput({ label: 'Changed', accept: '.json,.txt,application/json', sample: B, rows: 'dv-ta-sm', placeholder: 'Paste the changed JSON...', onInput: () => runDiff() });
  for (const x of [inA, inB]) x.ta.style.minHeight = '220px';
  const sumEl = h('div', { class: 'dg-sum' });
  const diffOut = h('div', {});
  const viewSeg = segmented([['list', 'Changes'], ['unified', 'Unified'], ['sbs', 'Side by side']], st.view, (v) => { st.view = v; renderDiff(); });

  function runDiff() {
    errA.clear(); errB.clear(); lastDiff = null;
    let a; let b; let bad = false;
    try { a = parseJSON(inA.get(), 'Original'); } catch (e) { if (!e.empty) errA.show(e); bad = true; }
    try { b = parseJSON(inB.get(), 'Changed'); } catch (e) { if (!e.empty) errB.show(e); bad = true; }
    if (bad) { sumEl.replaceChildren(); diffOut.replaceChildren(); return; }
    const changes = diffJSON(a, b, { ignoreArrayOrder: st.ignoreArrayOrder });
    const ta = normalizedText(a, { sortArrays: st.ignoreArrayOrder }); const tb = normalizedText(b, { sortArrays: st.ignoreArrayOrder });
    let ops = null;
    try { ops = lineDiff(ta, tb); } catch { ops = null; }
    lastDiff = { changes, ops, unified: ops ? unifiedText(ops, 3, ['original.json', 'changed.json']) : '' };
    const count = (op) => changes.filter((c) => c.op === op).length;
    sumEl.replaceChildren(...(changes.length
      ? [h('span', { class: 'dv-badge ok' }, `${count('added')} added`), h('span', { class: 'dv-badge bad' }, `${count('removed')} removed`), h('span', { class: 'dv-badge warn' }, `${count('changed')} changed`)]
      : [h('span', { class: 'dv-badge ok' }, st.ignoreArrayOrder ? 'Same content (ignoring key and array order)' : 'Same content (key order ignored)')]));
    renderDiff();
  }

  function renderDiff() {
    if (!lastDiff) { diffOut.replaceChildren(); return; }
    const { changes, ops } = lastDiff;
    if (!changes.length) { diffOut.replaceChildren(); return; }
    if (st.view === 'list') {
      diffOut.replaceChildren(h('div', { class: 'dg-wrap' }, h('table', { class: 'dv-table dg-changes' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Path'), h('th', {}, 'Change'), h('th', {}, 'Before'), h('th', {}, 'After'))),
        h('tbody', {}, changes.map((c) => h('tr', {},
          h('td', { class: 'dg-path' }, pathString(c.path)),
          h('td', {}, h('span', { class: `dv-badge ${c.op === 'added' ? 'ok' : c.op === 'removed' ? 'bad' : 'warn'}` }, c.op)),
          h('td', { class: 'dg-old' }, c.op === 'added' ? '' : short(c.old)),
          h('td', { class: 'dg-new' }, c.op === 'removed' ? '' : short(c.new))))))));
      return;
    }
    if (!ops) { diffOut.replaceChildren(muted('These documents are too different for a line view. The Changes list above is complete.')); return; }
    if (st.view === 'unified') {
      const lines = lastDiff.unified.replace(/\n$/, '').split('\n');
      diffOut.replaceChildren(h('div', { class: 'dg-wrap' }, h('div', { class: 'dg-lines' }, lines.map((l) => h('div', { class: `dg-line${l.startsWith('@@') ? ' hunk' : l.startsWith('+') && !l.startsWith('+++') ? ' add' : l.startsWith('-') && !l.startsWith('---') ? ' del' : ''}` }, l)))));
      return;
    }
    const cells = [];
    const cell = (cls, n, text) => h('div', { class: cls }, h('span', { class: 'ln' }, n ?? ''), text ?? '');
    for (let k = 0; k < ops.length;) {
      if (ops[k].t === 'eq') { cells.push(cell('', ops[k].a, ops[k].text), cell('', ops[k].b, ops[k].text)); k++; continue; }
      const dels = []; const adds = [];
      while (k < ops.length && ops[k].t !== 'eq') { (ops[k].t === 'del' ? dels : adds).push(ops[k]); k++; }
      for (let i = 0; i < Math.max(dels.length, adds.length); i++) {
        cells.push(dels[i] ? cell('del', dels[i].a, dels[i].text) : cell('gap'), adds[i] ? cell('add', adds[i].b, adds[i].text) : cell('gap'));
      }
    }
    diffOut.replaceChildren(h('div', { class: 'dg-wrap' }, h('div', { class: 'dg-sbs' }, cells)));
  }

  const diffCopy = () => {
    if (!lastDiff) return '';
    if (st.view === 'list') return JSON.stringify(lastDiff.changes.map((c) => ({ op: c.op, path: pathString(c.path), ...(c.op !== 'added' ? { old: c.old } : {}), ...(c.op !== 'removed' ? { new: c.new } : {}) })), null, 2);
    return lastDiff.unified;
  };

  const diffPane = h('div', { class: 'd2-stack' },
    card(h('div', { class: 'd2-row' },
      checkbox('Ignore array order', st.ignoreArrayOrder, (v) => { st.ignoreArrayOrder = v; runDiff(); }),
      h('span', { class: 'd2-grow' }),
      button('Swap', () => { const t = inA.get(); inA.set(inB.get(), true); inB.set(t, true); runDiff(); }, { variant: 'ghost', iconName: 'ArrowLeftRight' })),
    muted('Key order never counts as a change. Array items are matched by content, so an inserted item shows as one addition.')),
    h('div', { class: 'dv-split' }, h('div', { class: 'dv-col' }, inA.el, errA.el), h('div', { class: 'dv-col' }, inB.el, errB.el)),
    card(h('div', { class: 'd2-row' }, h('h3', { style: { flex: '1 0 auto' } }, 'Differences'), viewSeg),
      h('div', { class: 'd2-row' }, sumEl, h('span', { class: 'd2-grow' }),
        copyButton(diffCopy, { label: 'Copy', class: 'btn btn-secondary btn-sm' }),
        downloadButton(() => (lastDiff ? lastDiff.unified : ''), 'json-diff.diff', 'text/x-diff', 'Download .diff')),
      diffOut));

  // ---------- Flatten / Sort / Format (one shared input) ----------
  const err = errBox();
  const info = muted('');
  const inp = codeInput({ label: 'JSON', accept: '.json,.txt,application/json', sample: () => (st.tab === 'flatten' && st.flatMode === 'unflatten' ? FLAT : NESTED), placeholder: 'Paste JSON...', onInput: () => runTool() });
  const outTa = textarea({ class: 'textarea dv-ta', readonly: true, 'aria-label': 'Result' });
  const outName = () => ({ flatten: st.flatMode === 'flatten' ? 'flat.json' : 'nested.json', sort: 'sorted.json', format: st.fmt === 'minify' ? 'data.min.json' : 'data.json' }[st.tab]);
  const optsEl = h('div', { class: 'd2-fields' });
  const indentSel = () => field('Indent', select(indentOpts, st.indent, (v) => { st.indent = v; runTool(); }));
  const ind = () => (st.indent === 'tab' ? 'tab' : +st.indent);

  function renderOpts() {
    if (st.tab === 'flatten') {
      optsEl.replaceChildren(
        field('Direction', segmented([['flatten', 'Flatten'], ['unflatten', 'Unflatten']], st.flatMode, (v) => { st.flatMode = v; if (!inp.get().trim() || inp.get() === NESTED || inp.get() === FLAT) inp.set(v === 'flatten' ? NESTED : FLAT, true); runTool(); })),
        field('Separator', input({ value: st.sep, maxlength: 5, oninput: (e) => { st.sep = e.target.value; runToolD(); } })),
        field('Array items', select([['brackets', 'Brackets: a.b[0]'], ['sep', 'Separator: a.b.0']], st.arrays, (v) => { st.arrays = v; runTool(); })),
        indentSel());
    } else if (st.tab === 'sort') {
      optsEl.replaceChildren(
        field('Order', segmented([['asc', 'A to Z'], ['desc', 'Z to A']], st.order, (v) => { st.order = v; runTool(); })),
        indentSel(),
        h('div', { class: 'stack', style: { gap: '6px' } },
          checkbox('Sort arrays of plain values', st.sortArrays, (v) => { st.sortArrays = v; runTool(); }),
          checkbox('Ignore case', st.caseInsensitive, (v) => { st.caseInsensitive = v; runTool(); })));
    } else {
      optsEl.replaceChildren(
        field('Action', segmented([['pretty', 'Pretty print'], ['minify', 'Minify']], st.fmt, (v) => { st.fmt = v; renderOpts(); runTool(); })),
        st.fmt === 'pretty' ? indentSel() : h('span'));
    }
  }

  function runTool() {
    err.clear(); info.textContent = '';
    const text = inp.get();
    if (!text.trim()) { outTa.value = ''; return; }
    let v;
    try { v = parseJSON(text); } catch (e) { outTa.value = ''; err.show(e); return; }
    try {
      let out;
      if (st.tab === 'flatten') {
        if (st.flatMode === 'flatten') out = flattenText(v, { sep: st.sep || '.', arrays: st.arrays }, ind());
        else out = JSON.stringify(unflatten(v, { sep: st.sep || '.', arrays: st.arrays }), null, st.indent === 'tab' ? '\t' : +st.indent);
      } else if (st.tab === 'sort') out = sortText(v, { order: st.order, sortArrays: st.sortArrays, caseInsensitive: st.caseInsensitive }, ind());
      else out = reformat(text, st.fmt === 'minify' ? 0 : ind());
      outTa.value = out;
      info.textContent = `${formatBytes(utf8Size(text))} in, ${formatBytes(utf8Size(out))} out, ${out.split('\n').length.toLocaleString()} line${out.includes('\n') ? 's' : ''}`;
    } catch (e) { outTa.value = ''; err.show(e); }
  }
  const runToolD = debounce(runTool, 200);

  const toolPane = h('div', { class: 'd2-stack' },
    card(optsEl),
    h('div', { class: 'dv-split' },
      h('div', { class: 'dv-col' }, inp.el, err.el),
      h('div', { class: 'dv-col' },
        head('Result', copyButton(() => outTa.value, { class: 'btn btn-secondary btn-sm' }), downloadButton(() => outTa.value, outName, 'application/json'),
          button('Use as input', () => { if (outTa.value) { if (st.tab === 'flatten') { st.flatMode = st.flatMode === 'flatten' ? 'unflatten' : 'flatten'; renderOpts(); } inp.set(outTa.value); } }, { variant: 'ghost', iconName: 'ArrowLeft' })),
        outTa, info)));

  const body = h('div', {});
  function showTab(t) {
    st.tab = t;
    if (t === 'diff') { body.replaceChildren(diffPane); return; }
    renderOpts(); body.replaceChildren(toolPane);
    if (!inp.get().trim()) inp.set(t === 'flatten' && st.flatMode === 'unflatten' ? FLAT : NESTED, true);
    runTool();
  }

  root.append(h('div', { class: 'd2-stack' },
    h('div', { class: 'dg-tabs' }, segmented([['diff', 'Diff'], ['flatten', 'Flatten / Unflatten'], ['sort', 'Sort keys'], ['format', 'Format / Minify']], st.tab, showTab)),
    body));
  inA.set(A, true); inB.set(B, true);
  inp.set(NESTED, true);
  showTab('diff');
  runDiff();
}
